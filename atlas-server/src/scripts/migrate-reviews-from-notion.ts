// atlas-server/src/scripts/migrate-reviews-from-notion.ts
//
// ワンショット移行スクリプト: Notion の Monthly / Weekly レビュー DB から全件取得し、
// Postgres の monthly_reviews / weekly_reviews テーブルへ冪等 UPSERT する。
//
// 実行例（ホスト側から atlas-server ディレクトリで実行）:
//   DATABASE_URL="postgresql://user:pass@localhost:5674/dbname" \
//   NOTION_API_KEY="secret_..." \
//   NOTION_MONTHLY_DS_ID="..." \
//   NOTION_WEEKLY_DS_ID="..." \
//   npm run migrate:reviews -- --dry-run
//
// 本番反映（テーブル未作成なら --ensure-tables を付与）:
//   npm run migrate:reviews -- --ensure-tables

import 'dotenv/config';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client } from '@notionhq/client';
import { Pool } from 'pg';
import {
  getIsoWeekRange,
  getMonthStartDate,
  isValidIsoWeekKey,
} from '../models/review.model';

interface NotionPlainTextItem {
  plain_text?: string;
}

interface NotionTextPropertyLike {
  title?: NotionPlainTextItem[];
  rich_text?: NotionPlainTextItem[];
}

interface NotionDatePropertyLike {
  date?: { start?: string | null } | null;
}

interface NotionReviewPageLike {
  id: string;
  last_edited_time?: string;
  properties?: {
    Name?: NotionTextPropertyLike;
    StartDate?: NotionDatePropertyLike;
    Business?: NotionTextPropertyLike;
    Life?: NotionTextPropertyLike;
    Summary?: NotionTextPropertyLike;
  };
}

export interface NormalizedMonthlyReview {
  yearMonth: string;
  startDate: string;
  business: string;
  life: string;
  summary: string;
  lastEditedTime: string;
}

export interface NormalizedWeeklyReview {
  weekKey: string;
  startDate: string;
  summary: string;
  lastEditedTime: string;
}

/** Notion の title / rich_text プロパティから全チャンクを結合してプレーンテキストを取り出す。 */
export const extractNotionPlainText = (
  property?: NotionTextPropertyLike | null,
): string => {
  const items = property?.title ?? property?.rich_text ?? [];
  return items.map((item) => item.plain_text ?? '').join('');
};

/** Notion の月キー（YYYYMM / YYYY-MM）または StartDate から YYYY-MM に正規化する。 */
export const normalizeMonthlyKey = (
  rawTitle: string,
  fallbackStartDate?: string | null,
): string | null => {
  const trimmed = rawTitle.trim();
  const compactMatch = /^(\d{4})(0[1-9]|1[0-2])$/.exec(trimmed);
  if (compactMatch) {
    return `${compactMatch[1]}-${compactMatch[2]}`;
  }

  const hyphenMatch = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(trimmed);
  if (hyphenMatch) {
    return `${hyphenMatch[1]}-${hyphenMatch[2]}`;
  }

  if (fallbackStartDate) {
    const dateMatch = /^(\d{4})-(0[1-9]|1[0-2])-\d{2}/.exec(
      fallbackStartDate.trim(),
    );
    if (dateMatch) {
      return `${dateMatch[1]}-${dateMatch[2]}`;
    }
  }

  return null;
};

/** YYYY-MM-DD から ISO 週キー（YYYY-Wxx）を算出する。 */
export const getIsoWeekKeyFromDate = (dateStr: string): string | null => {
  const match = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(
    dateStr.trim().slice(0, 10),
  );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  const isoDay = (date.getUTCDay() + 6) % 7; // Mon=0 ... Sun=6
  const thursday = new Date(date.getTime() + (3 - isoDay) * 86_400_000);
  const isoYear = thursday.getUTCFullYear();
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4IsoDay = (jan4.getUTCDay() + 6) % 7;
  const week1Thursday = new Date(Date.UTC(isoYear, 0, 4 - jan4IsoDay + 3));
  const week =
    1 +
    Math.round(
      (thursday.getTime() - week1Thursday.getTime()) / (7 * 86_400_000),
    );

  return `${isoYear}-W${String(week).padStart(2, '0')}`;
};

/** Notion の週キー（YYYY-CWxx / YYYY-Wxx）または StartDate から YYYY-Wxx に正規化する。 */
export const normalizeWeeklyKey = (
  rawTitle: string,
  fallbackStartDate?: string | null,
): string | null => {
  const trimmed = rawTitle.trim();
  const weekMatch = /^(\d{4})-(?:CW|W)(\d{1,2})$/i.exec(trimmed);
  if (weekMatch) {
    const candidate = `${weekMatch[1]}-W${weekMatch[2].padStart(2, '0')}`;
    if (isValidIsoWeekKey(candidate)) {
      return candidate;
    }
  }

  if (fallbackStartDate) {
    return getIsoWeekKeyFromDate(fallbackStartDate);
  }

  return null;
};

const queryAllNotionPages = async (
  notionClient: Client,
  dataSourceId: string,
): Promise<NotionReviewPageLike[]> => {
  const pages: NotionReviewPageLike[] = [];
  let nextCursor: string | undefined;

  do {
    const response = await notionClient.dataSources.query({
      data_source_id: dataSourceId,
      start_cursor: nextCursor,
      page_size: 100,
    });
    for (const item of response.results) {
      pages.push(item as NotionReviewPageLike);
    }
    nextCursor = response.has_more
      ? (response.next_cursor ?? undefined)
      : undefined;
  } while (nextCursor);

  return pages;
};

const ENSURE_TABLES_SQL = `
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS monthly_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year_month VARCHAR(7) NOT NULL UNIQUE,
  start_date DATE NOT NULL,
  business TEXT NOT NULL DEFAULT '',
  life TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_monthly_reviews_year_month CHECK (
    year_month ~ '^\\d{4}-(0[1-9]|1[0-2])$'
  )
);

CREATE TABLE IF NOT EXISTS weekly_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  week_key VARCHAR(8) NOT NULL UNIQUE,
  start_date DATE NOT NULL UNIQUE,
  summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_weekly_reviews_week_key CHECK (
    week_key ~ '^\\d{4}-W(0[1-9]|[1-4]\\d|5[0-3])$'
  )
);

CREATE INDEX IF NOT EXISTS idx_monthly_reviews_start_date ON monthly_reviews (start_date DESC);
CREATE INDEX IF NOT EXISTS idx_weekly_reviews_start_date ON weekly_reviews (start_date DESC);
`;

const hasMonthlyContent = (item: NormalizedMonthlyReview) =>
  item.business.trim().length > 0 ||
  item.life.trim().length > 0 ||
  item.summary.trim().length > 0;

const hasWeeklyContent = (item: NormalizedWeeklyReview) =>
  item.summary.trim().length > 0;

const shouldReplaceDuplicate = <T extends { lastEditedTime: string }>(
  existing: T,
  incoming: T,
  hasContent: (item: T) => boolean,
): boolean => {
  const existingHas = hasContent(existing);
  const incomingHas = hasContent(incoming);
  if (incomingHas && !existingHas) return true;
  if (!incomingHas && existingHas) return false;
  return incoming.lastEditedTime > existing.lastEditedTime;
};

async function main() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const includeEmpty = args.has('--include-empty');
  const ensureTables = args.has('--ensure-tables');

  const notionApiKey = process.env.NOTION_API_KEY;
  const monthlyDsId = process.env.NOTION_MONTHLY_DS_ID;
  const weeklyDsId = process.env.NOTION_WEEKLY_DS_ID;
  const databaseUrl = process.env.DATABASE_URL;

  const missingVars = [
    !notionApiKey && 'NOTION_API_KEY',
    !monthlyDsId && 'NOTION_MONTHLY_DS_ID',
    !weeklyDsId && 'NOTION_WEEKLY_DS_ID',
    !dryRun && !databaseUrl && 'DATABASE_URL',
  ].filter(Boolean);

  if (missingVars.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missingVars.join(', ')}`,
    );
  }

  console.log(
    `🚀 Starting Notion -> Postgres review migration (dryRun=${dryRun}, includeEmpty=${includeEmpty}, ensureTables=${ensureTables})`,
  );

  const notionClient = new Client({ auth: notionApiKey });

  const [rawMonthlyPages, rawWeeklyPages] = await Promise.all([
    queryAllNotionPages(notionClient, monthlyDsId!),
    queryAllNotionPages(notionClient, weeklyDsId!),
  ]);

  console.log(
    `📥 Fetched ${rawMonthlyPages.length} monthly pages and ${rawWeeklyPages.length} weekly pages from Notion.`,
  );

  const monthlyMap = new Map<string, NormalizedMonthlyReview>();
  let monthlySkippedInvalid = 0;
  let monthlySkippedEmpty = 0;
  let monthlyDuplicates = 0;

  for (const page of rawMonthlyPages) {
    const rawTitle = extractNotionPlainText(page.properties?.Name);
    const rawStartDate = page.properties?.StartDate?.date?.start ?? null;
    const yearMonth = normalizeMonthlyKey(rawTitle, rawStartDate);

    if (!yearMonth) {
      monthlySkippedInvalid++;
      console.warn(
        `⚠️ Skipping invalid monthly page id=${page.id} title="${rawTitle}" startDate="${rawStartDate ?? ''}"`,
      );
      continue;
    }

    const record: NormalizedMonthlyReview = {
      yearMonth,
      startDate: getMonthStartDate(yearMonth),
      business: extractNotionPlainText(page.properties?.Business),
      life: extractNotionPlainText(page.properties?.Life),
      summary: extractNotionPlainText(page.properties?.Summary),
      lastEditedTime: page.last_edited_time ?? '',
    };

    if (!includeEmpty && !hasMonthlyContent(record)) {
      monthlySkippedEmpty++;
      continue;
    }

    const existing = monthlyMap.get(yearMonth);
    if (existing) {
      monthlyDuplicates++;
      console.warn(
        `⚠️ Duplicate monthly key detected for ${yearMonth}; keeping most populated / latest edited record.`,
      );
      if (shouldReplaceDuplicate(existing, record, hasMonthlyContent)) {
        monthlyMap.set(yearMonth, record);
      }
    } else {
      monthlyMap.set(yearMonth, record);
    }
  }

  const weeklyMap = new Map<string, NormalizedWeeklyReview>();
  let weeklySkippedInvalid = 0;
  let weeklySkippedEmpty = 0;
  let weeklyDuplicates = 0;

  for (const page of rawWeeklyPages) {
    const rawTitle = extractNotionPlainText(page.properties?.Name);
    const rawStartDate = page.properties?.StartDate?.date?.start ?? null;
    const weekKey = normalizeWeeklyKey(rawTitle, rawStartDate);

    if (!weekKey) {
      weeklySkippedInvalid++;
      console.warn(
        `⚠️ Skipping invalid weekly page id=${page.id} title="${rawTitle}" startDate="${rawStartDate ?? ''}"`,
      );
      continue;
    }

    const record: NormalizedWeeklyReview = {
      weekKey,
      startDate: getIsoWeekRange(weekKey).startDate,
      summary: extractNotionPlainText(page.properties?.Summary),
      lastEditedTime: page.last_edited_time ?? '',
    };

    if (!includeEmpty && !hasWeeklyContent(record)) {
      weeklySkippedEmpty++;
      continue;
    }

    const existing = weeklyMap.get(weekKey);
    if (existing) {
      weeklyDuplicates++;
      console.warn(
        `⚠️ Duplicate weekly key detected for ${weekKey}; keeping most populated / latest edited record.`,
      );
      if (shouldReplaceDuplicate(existing, record, hasWeeklyContent)) {
        weeklyMap.set(weekKey, record);
      }
    } else {
      weeklyMap.set(weekKey, record);
    }
  }

  const monthlyRecords = Array.from(monthlyMap.values()).sort((a, b) =>
    a.yearMonth.localeCompare(b.yearMonth),
  );
  const weeklyRecords = Array.from(weeklyMap.values()).sort((a, b) =>
    a.startDate.localeCompare(b.startDate),
  );

  console.log('📊 Summary:');
  console.log(
    `  Monthly -> migrate: ${monthlyRecords.length}, skippedEmpty: ${monthlySkippedEmpty}, skippedInvalid: ${monthlySkippedInvalid}, duplicatesMerged: ${monthlyDuplicates}`,
  );
  console.log(
    `  Weekly  -> migrate: ${weeklyRecords.length}, skippedEmpty: ${weeklySkippedEmpty}, skippedInvalid: ${weeklySkippedInvalid}, duplicatesMerged: ${weeklyDuplicates}`,
  );

  if (dryRun) {
    console.log('🔍 Dry run sample (first 5 monthly / first 5 weekly):');
    console.log('  Monthly:', monthlyRecords.slice(0, 5));
    console.log('  Weekly:', weeklyRecords.slice(0, 5));
    console.log('✅ Dry run complete. No changes were written to Postgres.');
    return;
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    if (ensureTables) {
      await client.query(ENSURE_TABLES_SQL);
    }

    for (const item of monthlyRecords) {
      await client.query(
        `
        INSERT INTO monthly_reviews (year_month, start_date, business, life, summary)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (year_month) DO UPDATE SET
          start_date = EXCLUDED.start_date,
          business = EXCLUDED.business,
          life = EXCLUDED.life,
          summary = EXCLUDED.summary,
          updated_at = NOW()
        `,
        [
          item.yearMonth,
          item.startDate,
          item.business,
          item.life,
          item.summary,
        ],
      );
    }

    for (const item of weeklyRecords) {
      await client.query(
        `
        INSERT INTO weekly_reviews (week_key, start_date, summary)
        VALUES ($1, $2, $3)
        ON CONFLICT (week_key) DO UPDATE SET
          start_date = EXCLUDED.start_date,
          summary = EXCLUDED.summary,
          updated_at = NOW()
        `,
        [item.weekKey, item.startDate, item.summary],
      );
    }

    await client.query('COMMIT');
    console.log(
      `✅ Migration succeeded! Upserted ${monthlyRecords.length} monthly reviews and ${weeklyRecords.length} weekly reviews.`,
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  main().catch((err) => {
    console.error('❌ Review migration failed:', err);
    process.exit(1);
  });
}
