// atlas-server/src/models/review.model.ts

import { z } from 'zod';
import { Generated, Insertable, Selectable, Updateable } from 'kysely';

const MS_PER_DAY = 86_400_000;
const MS_PER_WEEK = 7 * MS_PER_DAY;

const YEAR_MONTH_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;
const WEEK_KEY_REGEX = /^(\d{4})-W(0[1-9]|[1-4]\d|5[0-3])$/;

const formatUtcDate = (date: Date): string => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getIsoWeek1ThursdayUtcMs = (isoYear: number): number => {
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4IsoDay = (jan4.getUTCDay() + 6) % 7; // Mon=0 ... Sun=6
  return Date.UTC(isoYear, 0, 4 - jan4IsoDay + 3);
};

/** 指定した ISO 年に存在する週数（52 または 53）を返す。 */
export const getIsoWeeksInYear = (isoYear: number): number => {
  const dec28 = new Date(Date.UTC(isoYear, 11, 28));
  const dec28IsoDay = (dec28.getUTCDay() + 6) % 7;
  const lastThursdayMs = Date.UTC(isoYear, 11, 28 - dec28IsoDay + 3);
  const week1ThursdayMs = getIsoWeek1ThursdayUtcMs(isoYear);
  return 1 + Math.round((lastThursdayMs - week1ThursdayMs) / MS_PER_WEEK);
};

/** YYYY-Wxx 形式が ISO 週として実在するか検証する。 */
export const isValidIsoWeekKey = (weekKey: string): boolean => {
  const match = WEEK_KEY_REGEX.exec(weekKey);
  if (!match) return false;
  const isoYear = Number(match[1]);
  const week = Number(match[2]);
  return week >= 1 && week <= getIsoWeeksInYear(isoYear);
};

/** YYYY-MM から月初日（YYYY-MM-01）を返す。 */
export const getMonthStartDate = (yearMonth: string): string =>
  `${yearMonth}-01`;

/** ISO 週キー（YYYY-Wxx）から月曜日〜日曜日の日付範囲を返す。 */
export const getIsoWeekRange = (
  weekKey: string,
): { startDate: string; endDate: string } => {
  const match = WEEK_KEY_REGEX.exec(weekKey);
  if (!match || !isValidIsoWeekKey(weekKey)) {
    throw new Error(`Invalid ISO week key: ${weekKey}`);
  }

  const isoYear = Number(match[1]);
  const week = Number(match[2]);
  const week1ThursdayMs = getIsoWeek1ThursdayUtcMs(isoYear);
  const targetThursdayMs = week1ThursdayMs + (week - 1) * MS_PER_WEEK;
  const monday = new Date(targetThursdayMs - 3 * MS_PER_DAY);
  const sunday = new Date(targetThursdayMs + 3 * MS_PER_DAY);

  return {
    startDate: formatUtcDate(monday),
    endDate: formatUtcDate(sunday),
  };
};

export interface IsoWeekDescriptor {
  weekKey: string;
  startDate: string;
  endDate: string;
}

/** 対象月に属する ISO 週（木曜が対象月に含まれる月曜起算の週）を昇順で返す。 */
export const getWeeksInMonth = (yearMonth: string): IsoWeekDescriptor[] => {
  const match = YEAR_MONTH_REGEX.exec(yearMonth);
  if (!match) {
    throw new Error(`Invalid yearMonth: ${yearMonth}`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]); // 1-12
  const monthIndex = month - 1;

  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const firstThursdayOffset = (4 - firstDay.getUTCDay() + 7) % 7;
  let currentThursdayMs = Date.UTC(year, monthIndex, 1 + firstThursdayOffset);

  const week1ThursdayMs = getIsoWeek1ThursdayUtcMs(year);
  const weeks: IsoWeekDescriptor[] = [];

  while (new Date(currentThursdayMs).getUTCMonth() === monthIndex) {
    const weekNumber =
      1 + Math.round((currentThursdayMs - week1ThursdayMs) / MS_PER_WEEK);
    const monday = new Date(currentThursdayMs - 3 * MS_PER_DAY);
    const sunday = new Date(currentThursdayMs + 3 * MS_PER_DAY);

    weeks.push({
      weekKey: `${year}-W${String(weekNumber).padStart(2, '0')}`,
      startDate: formatUtcDate(monday),
      endDate: formatUtcDate(sunday),
    });

    currentThursdayMs += MS_PER_WEEK;
  }

  return weeks;
};

export const ReviewYearMonthSchema = z
  .string()
  .regex(YEAR_MONTH_REGEX, '月は YYYY-MM 形式で指定してください');

export const ReviewWeekKeySchema = z
  .string()
  .regex(WEEK_KEY_REGEX, '週は YYYY-Wxx 形式で指定してください')
  .refine(isValidIsoWeekKey, '有効なISO週を指定してください');

export const UpdateMonthlyReviewSchema = z
  .object({
    business: z.string().optional(),
    life: z.string().optional(),
    summary: z.string().optional(),
  })
  .refine(
    (data) =>
      data.business !== undefined ||
      data.life !== undefined ||
      data.summary !== undefined,
    {
      message: 'business / life / summary のいずれかを指定してください',
    },
  );

export const UpdateWeeklyReviewSchema = z.object({
  summary: z.string(),
});

export type UpdateMonthlyReviewInput = z.infer<
  typeof UpdateMonthlyReviewSchema
>;
export type UpdateWeeklyReviewInput = z.infer<typeof UpdateWeeklyReviewSchema>;

export interface MonthlyReviewsTable {
  id: Generated<string>;
  year_month: string;
  start_date: string;
  business: string;
  life: string;
  summary: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export type MonthlyReviewRow = Selectable<MonthlyReviewsTable>;
export type NewMonthlyReviewRow = Insertable<MonthlyReviewsTable>;
export type MonthlyReviewUpdateRow = Updateable<MonthlyReviewsTable>;

export interface WeeklyReviewsTable {
  id: Generated<string>;
  week_key: string;
  start_date: string;
  summary: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export type WeeklyReviewRow = Selectable<WeeklyReviewsTable>;
export type NewWeeklyReviewRow = Insertable<WeeklyReviewsTable>;
export type WeeklyReviewUpdateRow = Updateable<WeeklyReviewsTable>;

export interface MonthlyReviewResponse {
  id: string | null;
  yearMonth: string;
  startDate: string;
  business: string;
  life: string;
  summary: string;
  updatedAt: string | null;
}

export interface WeeklyReviewResponse {
  id: string | null;
  weekKey: string;
  startDate: string;
  endDate: string;
  summary: string;
  updatedAt: string | null;
}

export interface ReviewsBundleResponse {
  monthly: MonthlyReviewResponse;
  weekly: WeeklyReviewResponse[];
}
