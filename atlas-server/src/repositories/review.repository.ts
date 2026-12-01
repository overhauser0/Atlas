// atlas-server/src/repositories/review.repository.ts

import { db } from '../db/client';
import {
  MonthlyReviewUpdateRow,
  UpdateMonthlyReviewInput,
} from '../models/review.model';

/** 指定した年月の月次レビューを取得する。 */
export const getMonthlyReviewByYearMonth = async (yearMonth: string) => {
  return await db
    .selectFrom('monthly_reviews')
    .selectAll()
    .where('year_month', '=', yearMonth)
    .executeTakeFirst();
};

/** 指定した週キー配列に一致する週次レビューを取得する。 */
export const getWeeklyReviewsByWeekKeys = async (weekKeys: string[]) => {
  if (weekKeys.length === 0) return [];
  return await db
    .selectFrom('weekly_reviews')
    .selectAll()
    .where('week_key', 'in', weekKeys)
    .orderBy('start_date', 'asc')
    .execute();
};

/** 月次レビューを自然キー（year_month）で部分更新または新規作成する。 */
export const upsertMonthlyReview = async (
  yearMonth: string,
  startDate: string,
  updates: UpdateMonthlyReviewInput,
) => {
  const updateSet: MonthlyReviewUpdateRow = {
    updated_at: new Date(),
  };

  if (updates.business !== undefined) updateSet.business = updates.business;
  if (updates.life !== undefined) updateSet.life = updates.life;
  if (updates.summary !== undefined) updateSet.summary = updates.summary;

  return await db
    .insertInto('monthly_reviews')
    .values({
      year_month: yearMonth,
      start_date: startDate,
      business: updates.business ?? '',
      life: updates.life ?? '',
      summary: updates.summary ?? '',
    })
    .onConflict((oc) => oc.column('year_month').doUpdateSet(updateSet))
    .returningAll()
    .executeTakeFirstOrThrow();
};

/** 週次レビューを自然キー（week_key）で更新または新規作成する。 */
export const upsertWeeklyReview = async (
  weekKey: string,
  startDate: string,
  summary: string,
) => {
  return await db
    .insertInto('weekly_reviews')
    .values({
      week_key: weekKey,
      start_date: startDate,
      summary,
    })
    .onConflict((oc) =>
      oc.column('week_key').doUpdateSet({
        start_date: startDate,
        summary,
        updated_at: new Date(),
      }),
    )
    .returningAll()
    .executeTakeFirstOrThrow();
};
