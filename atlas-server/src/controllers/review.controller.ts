// atlas-server/src/controllers/review.controller.ts

import { Context } from 'hono';
import {
  ReviewWeekKeySchema,
  ReviewYearMonthSchema,
  UpdateMonthlyReviewSchema,
  UpdateWeeklyReviewSchema,
} from '../models/review.model';
import * as reviewService from '../services/review.service';

/**
 * GET /api/v1/reviews?month=2026-05
 * 指定された月の Monthly と Weekly レビューを取得する（未作成レコードは生成しない）
 */
export const getReviews = async (c: Context) => {
  const monthValidation = ReviewYearMonthSchema.safeParse(c.req.query('month'));
  if (!monthValidation.success) {
    return c.json(
      {
        message: 'Invalid month format. Use YYYY-MM (e.g., 2026-05)',
        errors: monthValidation.error.format(),
      },
      400,
    );
  }

  const data = await reviewService.getReviewsByMonth(monthValidation.data);
  return c.json(data, 200);
};

/**
 * PATCH /api/v1/reviews/monthly/:yearMonth
 * 指定した年月の Monthly レビューを部分更新または新規作成（UPSERT）する
 */
export const upsertMonthlyReview = async (c: Context) => {
  const yearMonthValidation = ReviewYearMonthSchema.safeParse(
    c.req.param('yearMonth'),
  );
  if (!yearMonthValidation.success) {
    return c.json(
      {
        message: 'Invalid yearMonth format. Use YYYY-MM (e.g., 2026-05)',
        errors: yearMonthValidation.error.format(),
      },
      400,
    );
  }

  const rawData = await c.req.json();
  const bodyValidation = UpdateMonthlyReviewSchema.safeParse(rawData);
  if (!bodyValidation.success) {
    return c.json(
      {
        message: 'Invalid monthly review payload',
        errors: bodyValidation.error.format(),
      },
      400,
    );
  }

  const monthly = await reviewService.upsertMonthlyReview(
    yearMonthValidation.data,
    bodyValidation.data,
  );
  return c.json({ monthly }, 200);
};

/**
 * PATCH /api/v1/reviews/weekly/:weekKey
 * 指定した ISO 週の Weekly レビューを更新または新規作成（UPSERT）する
 */
export const upsertWeeklyReview = async (c: Context) => {
  const weekKeyValidation = ReviewWeekKeySchema.safeParse(
    c.req.param('weekKey'),
  );
  if (!weekKeyValidation.success) {
    return c.json(
      {
        message: 'Invalid weekKey format. Use YYYY-Wxx (e.g., 2026-W18)',
        errors: weekKeyValidation.error.format(),
      },
      400,
    );
  }

  const rawData = await c.req.json();
  const bodyValidation = UpdateWeeklyReviewSchema.safeParse(rawData);
  if (!bodyValidation.success) {
    return c.json(
      {
        message: 'Invalid weekly review payload',
        errors: bodyValidation.error.format(),
      },
      400,
    );
  }

  const weekly = await reviewService.upsertWeeklyReview(
    weekKeyValidation.data,
    bodyValidation.data,
  );
  return c.json({ weekly }, 200);
};
