import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getDiariesByMonthDayMock } = vi.hoisted(() => ({
  getDiariesByMonthDayMock: vi.fn(),
}));

vi.mock('../repositories/diary.repository', () => ({
  getDiaries: vi.fn(),
  getDiariesByMonthDay: getDiariesByMonthDayMock,
  getDiaryByDate: vi.fn(),
  upsertDiary: vi.fn(),
  updateDiaryByDate: vi.fn(),
}));

vi.mock('../utils/websocket', () => ({
  broadcast: vi.fn(),
}));

import {
  getOnThisDayDiaries,
  getTodayJstDateKey,
} from '../services/diary.service';

describe('diary.service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('formats JST date key across UTC midnight boundary', () => {
    // 2026-12-04 16:30 UTC -> 2026-12-05 01:30 JST
    expect(getTodayJstDateKey(new Date('2026-12-04T16:30:00Z'))).toBe(
      '2026-12-05',
    );
  });

  it('queries past same-month-day diaries for the specified date', async () => {
    const sample = [
      { id: 'd1', date: '2025-12-05', rate: 5, content: 'Great day', flag: false, piece_ids: [] },
      { id: 'd2', date: '2023-12-05', rate: 4, content: 'Nice trip', flag: true, piece_ids: [] },
    ];
    getDiariesByMonthDayMock.mockResolvedValue(sample);

    const result = await getOnThisDayDiaries('2026-12-05');

    expect(getDiariesByMonthDayMock).toHaveBeenCalledWith(12, 5, 2026);
    expect(result).toEqual({
      date: '2026-12-05',
      diaries: sample,
    });
  });
});
