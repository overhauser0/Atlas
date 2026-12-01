// atlas-server/src/services/review.service.ts

import {
  getIsoWeekRange,
  getMonthStartDate,
  getWeeksInMonth,
  MonthlyReviewResponse,
  MonthlyReviewRow,
  ReviewsBundleResponse,
  UpdateMonthlyReviewInput,
  UpdateWeeklyReviewInput,
  WeeklyReviewResponse,
  WeeklyReviewRow,
} from '../models/review.model';
import * as reviewRepo from '../repositories/review.repository';
import { broadcast } from '../utils/websocket';

const formatUpdatedAt = (value?: Date | string | null): string | null => {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
};

const toMonthlyResponse = (
  yearMonth: string,
  row?: MonthlyReviewRow | null,
): MonthlyReviewResponse => ({
  id: row?.id ?? null,
  yearMonth,
  startDate: row?.start_date ?? getMonthStartDate(yearMonth),
  business: row?.business ?? '',
  life: row?.life ?? '',
  summary: row?.summary ?? '',
  updatedAt: formatUpdatedAt(row?.updated_at),
});

const toWeeklyResponse = (
  weekKey: string,
  startDate: string,
  endDate: string,
  row?: WeeklyReviewRow | null,
): WeeklyReviewResponse => ({
  id: row?.id ?? null,
  weekKey,
  startDate: row?.start_date ?? startDate,
  endDate,
  summary: row?.summary ?? '',
  updatedAt: formatUpdatedAt(row?.updated_at),
});

/** 指定月の月次レビューと紐づく週次レビューを取得する（未作成レコードは空のデフォルトを返却）。 */
export const getReviewsByMonth = async (
  yearMonth: string,
): Promise<ReviewsBundleResponse> => {
  const targetWeeks = getWeeksInMonth(yearMonth);
  const weekKeys = targetWeeks.map((week) => week.weekKey);

  const [monthlyRow, weeklyRows] = await Promise.all([
    reviewRepo.getMonthlyReviewByYearMonth(yearMonth),
    reviewRepo.getWeeklyReviewsByWeekKeys(weekKeys),
  ]);

  const weeklyRowMap = new Map<string, WeeklyReviewRow>(
    weeklyRows.map((row) => [row.week_key, row]),
  );

  return {
    monthly: toMonthlyResponse(yearMonth, monthlyRow),
    weekly: targetWeeks.map((week) =>
      toWeeklyResponse(
        week.weekKey,
        week.startDate,
        week.endDate,
        weeklyRowMap.get(week.weekKey),
      ),
    ),
  };
};

/** 月次レビューを自然キー（YYYY-MM）で部分更新または新規作成する。 */
export const upsertMonthlyReview = async (
  yearMonth: string,
  updates: UpdateMonthlyReviewInput,
): Promise<MonthlyReviewResponse> => {
  const startDate = getMonthStartDate(yearMonth);
  const row = await reviewRepo.upsertMonthlyReview(
    yearMonth,
    startDate,
    updates,
  );
  broadcast(JSON.stringify({ type: 'REFRESH_REVIEWS' }));
  return toMonthlyResponse(yearMonth, row);
};

/** 週次レビューを自然キー（YYYY-Wxx）で更新または新規作成する。 */
export const upsertWeeklyReview = async (
  weekKey: string,
  updates: UpdateWeeklyReviewInput,
): Promise<WeeklyReviewResponse> => {
  const { startDate, endDate } = getIsoWeekRange(weekKey);
  const row = await reviewRepo.upsertWeeklyReview(
    weekKey,
    startDate,
    updates.summary,
  );
  broadcast(JSON.stringify({ type: 'REFRESH_REVIEWS' }));
  return toWeeklyResponse(weekKey, startDate, endDate, row);
};
