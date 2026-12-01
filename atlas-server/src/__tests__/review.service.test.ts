import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../repositories/review.repository', () => ({
  getMonthlyReviewByYearMonth: vi.fn(),
  getWeeklyReviewsByWeekKeys: vi.fn(),
  upsertMonthlyReview: vi.fn(),
  upsertWeeklyReview: vi.fn(),
}));

vi.mock('../utils/websocket', () => ({
  broadcast: vi.fn(),
}));

import * as reviewRepo from '../repositories/review.repository';
import { broadcast } from '../utils/websocket';
import {
  getIsoWeekRange,
  getIsoWeeksInYear,
  getWeeksInMonth,
  isValidIsoWeekKey,
  ReviewWeekKeySchema,
  ReviewYearMonthSchema,
  UpdateMonthlyReviewSchema,
  UpdateWeeklyReviewSchema,
} from '../models/review.model';
import {
  getReviewsByMonth,
  upsertMonthlyReview,
  upsertWeeklyReview,
} from '../services/review.service';
import {
  extractNotionPlainText,
  getIsoWeekKeyFromDate,
  normalizeMonthlyKey,
  normalizeWeeklyKey,
} from '../scripts/migrate-reviews-from-notion';

describe('review.model ISO week helpers and schemas', () => {
  it('computes ISO weeks in year accurately (including 53-week years)', () => {
    expect(getIsoWeeksInYear(2025)).toBe(52);
    expect(getIsoWeeksInYear(2026)).toBe(53);
    expect(getIsoWeeksInYear(2027)).toBe(52);
  });

  it('validates ISO week keys accurately', () => {
    expect(isValidIsoWeekKey('2026-W01')).toBe(true);
    expect(isValidIsoWeekKey('2026-W53')).toBe(true);
    expect(isValidIsoWeekKey('2025-W53')).toBe(false);
    expect(isValidIsoWeekKey('2026-W00')).toBe(false);
    expect(isValidIsoWeekKey('2026-W54')).toBe(false);
    expect(isValidIsoWeekKey('2026-CW18')).toBe(false);
  });

  it('computes Monday-to-Sunday date range for ISO week keys including year boundaries', () => {
    expect(getIsoWeekRange('2026-W01')).toEqual({
      startDate: '2025-12-29',
      endDate: '2026-01-04',
    });
    expect(getIsoWeekRange('2026-W53')).toEqual({
      startDate: '2026-12-28',
      endDate: '2027-01-03',
    });
    expect(getIsoWeekRange('2026-W18')).toEqual({
      startDate: '2026-04-27',
      endDate: '2026-05-03',
    });
  });

  it('computes weeks belonging to a month using Thursday rule in UTC', () => {
    // 2026-01: Thursdays are Jan 1, 8, 15, 22, 29 -> W01..W05
    expect(getWeeksInMonth('2026-01')).toEqual([
      { weekKey: '2026-W01', startDate: '2025-12-29', endDate: '2026-01-04' },
      { weekKey: '2026-W02', startDate: '2026-01-05', endDate: '2026-01-11' },
      { weekKey: '2026-W03', startDate: '2026-01-12', endDate: '2026-01-18' },
      { weekKey: '2026-W04', startDate: '2026-01-19', endDate: '2026-01-25' },
      { weekKey: '2026-W05', startDate: '2026-01-26', endDate: '2026-02-01' },
    ]);

    // 2026-12: Thursdays are Dec 3, 10, 17, 24, 31 -> W49..W53
    expect(getWeeksInMonth('2026-12')).toEqual([
      { weekKey: '2026-W49', startDate: '2026-11-30', endDate: '2026-12-06' },
      { weekKey: '2026-W50', startDate: '2026-12-07', endDate: '2026-12-13' },
      { weekKey: '2026-W51', startDate: '2026-12-14', endDate: '2026-12-20' },
      { weekKey: '2026-W52', startDate: '2026-12-21', endDate: '2026-12-27' },
      { weekKey: '2026-W53', startDate: '2026-12-28', endDate: '2027-01-03' },
    ]);

    // 2025-12: Thursdays are Dec 4, 11, 18, 25 -> W49..W52 (Dec 29 belongs to 2026-W01)
    expect(getWeeksInMonth('2025-12').map((w) => w.weekKey)).toEqual([
      '2025-W49',
      '2025-W50',
      '2025-W51',
      '2025-W52',
    ]);
  });

  it('validates Zod schemas for review endpoints', () => {
    expect(ReviewYearMonthSchema.safeParse('2026-05').success).toBe(true);
    expect(ReviewYearMonthSchema.safeParse('202605').success).toBe(false);
    expect(ReviewYearMonthSchema.safeParse('2026-13').success).toBe(false);

    expect(ReviewWeekKeySchema.safeParse('2026-W53').success).toBe(true);
    expect(ReviewWeekKeySchema.safeParse('2025-W53').success).toBe(false);

    expect(UpdateMonthlyReviewSchema.safeParse({}).success).toBe(false);
    expect(
      UpdateMonthlyReviewSchema.safeParse({ business: 'Goal A' }).success,
    ).toBe(true);
    expect(UpdateWeeklyReviewSchema.safeParse({ summary: '' }).success).toBe(
      true,
    );
  });
});

describe('review.service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns empty default objects without writing when rows do not exist', async () => {
    vi.mocked(reviewRepo.getMonthlyReviewByYearMonth).mockResolvedValue(
      undefined,
    );
    vi.mocked(reviewRepo.getWeeklyReviewsByWeekKeys).mockResolvedValue([]);

    const result = await getReviewsByMonth('2026-05');

    expect(reviewRepo.upsertMonthlyReview).not.toHaveBeenCalled();
    expect(reviewRepo.upsertWeeklyReview).not.toHaveBeenCalled();
    expect(result.monthly).toEqual({
      id: null,
      yearMonth: '2026-05',
      startDate: '2026-05-01',
      business: '',
      life: '',
      summary: '',
      updatedAt: null,
    });
    expect(result.weekly).toEqual([
      {
        id: null,
        weekKey: '2026-W19',
        startDate: '2026-05-04',
        endDate: '2026-05-10',
        summary: '',
        updatedAt: null,
      },
      {
        id: null,
        weekKey: '2026-W20',
        startDate: '2026-05-11',
        endDate: '2026-05-17',
        summary: '',
        updatedAt: null,
      },
      {
        id: null,
        weekKey: '2026-W21',
        startDate: '2026-05-18',
        endDate: '2026-05-24',
        summary: '',
        updatedAt: null,
      },
      {
        id: null,
        weekKey: '2026-W22',
        startDate: '2026-05-25',
        endDate: '2026-05-31',
        summary: '',
        updatedAt: null,
      },
    ]);
  });

  it('merges persisted monthly and weekly rows with unpersisted weeks', async () => {
    const updatedAt = new Date('2026-05-12T10:00:00.000Z');
    vi.mocked(reviewRepo.getMonthlyReviewByYearMonth).mockResolvedValue({
      id: 'm-1',
      year_month: '2026-05',
      start_date: '2026-05-01',
      business: 'Ship v2',
      life: 'Run 50km',
      summary: 'Solid month',
      created_at: updatedAt,
      updated_at: updatedAt,
    });
    vi.mocked(reviewRepo.getWeeklyReviewsByWeekKeys).mockResolvedValue([
      {
        id: 'w-20',
        week_key: '2026-W20',
        start_date: '2026-05-11',
        summary: 'Wrapped up migration',
        created_at: updatedAt,
        updated_at: updatedAt,
      },
    ]);

    const result = await getReviewsByMonth('2026-05');

    expect(result.monthly).toEqual({
      id: 'm-1',
      yearMonth: '2026-05',
      startDate: '2026-05-01',
      business: 'Ship v2',
      life: 'Run 50km',
      summary: 'Solid month',
      updatedAt: updatedAt.toISOString(),
    });
    expect(result.weekly[0].id).toBeNull();
    expect(result.weekly[1]).toEqual({
      id: 'w-20',
      weekKey: '2026-W20',
      startDate: '2026-05-11',
      endDate: '2026-05-17',
      summary: 'Wrapped up migration',
      updatedAt: updatedAt.toISOString(),
    });
  });

  it('upserts monthly review and broadcasts REFRESH_REVIEWS', async () => {
    const updatedAt = new Date('2026-05-02T00:00:00.000Z');
    vi.mocked(reviewRepo.upsertMonthlyReview).mockResolvedValue({
      id: 'm-1',
      year_month: '2026-05',
      start_date: '2026-05-01',
      business: 'New goal',
      life: '',
      summary: '',
      created_at: updatedAt,
      updated_at: updatedAt,
    });

    const result = await upsertMonthlyReview('2026-05', {
      business: 'New goal',
    });

    expect(reviewRepo.upsertMonthlyReview).toHaveBeenCalledWith(
      '2026-05',
      '2026-05-01',
      { business: 'New goal' },
    );
    expect(broadcast).toHaveBeenCalledWith(
      JSON.stringify({ type: 'REFRESH_REVIEWS' }),
    );
    expect(result.business).toBe('New goal');
  });

  it('upserts weekly review with canonical ISO Monday startDate and broadcasts REFRESH_REVIEWS', async () => {
    const updatedAt = new Date('2026-01-03T00:00:00.000Z');
    vi.mocked(reviewRepo.upsertWeeklyReview).mockResolvedValue({
      id: 'w-1',
      week_key: '2026-W01',
      start_date: '2025-12-29',
      summary: 'Good start',
      created_at: updatedAt,
      updated_at: updatedAt,
    });

    const result = await upsertWeeklyReview('2026-W01', {
      summary: 'Good start',
    });

    expect(reviewRepo.upsertWeeklyReview).toHaveBeenCalledWith(
      '2026-W01',
      '2025-12-29',
      'Good start',
    );
    expect(broadcast).toHaveBeenCalledWith(
      JSON.stringify({ type: 'REFRESH_REVIEWS' }),
    );
    expect(result).toEqual({
      id: 'w-1',
      weekKey: '2026-W01',
      startDate: '2025-12-29',
      endDate: '2026-01-04',
      summary: 'Good start',
      updatedAt: updatedAt.toISOString(),
    });
  });
});

describe('migrate-reviews-from-notion helpers', () => {
  it('concatenates all Notion rich_text / title chunks without truncation', () => {
    expect(
      extractNotionPlainText({
        rich_text: [
          { plain_text: 'Line 1\n' },
          { plain_text: 'Line 2' },
        ],
      }),
    ).toBe('Line 1\nLine 2');
    expect(
      extractNotionPlainText({
        title: [{ plain_text: '2026' }, { plain_text: '05' }],
      }),
    ).toBe('202605');
  });

  it('normalizes monthly keys from YYYYMM, YYYY-MM, or StartDate fallback', () => {
    expect(normalizeMonthlyKey('202605')).toBe('2026-05');
    expect(normalizeMonthlyKey('2026-05')).toBe('2026-05');
    expect(normalizeMonthlyKey('', '2026-05-01')).toBe('2026-05');
    expect(normalizeMonthlyKey('invalid', null)).toBeNull();
  });

  it('normalizes weekly keys from YYYY-CWxx, YYYY-Wxx, or StartDate fallback', () => {
    expect(normalizeWeeklyKey('2026-CW18')).toBe('2026-W18');
    expect(normalizeWeeklyKey('2026-CW5')).toBe('2026-W05');
    expect(normalizeWeeklyKey('2026-W53')).toBe('2026-W53');
    expect(normalizeWeeklyKey('', '2025-12-29')).toBe('2026-W01');
    expect(normalizeWeeklyKey('2025-CW53', '2025-12-29')).toBe('2026-W01');
    expect(getIsoWeekKeyFromDate('2026-12-31')).toBe('2026-W53');
  });
});
