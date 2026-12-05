import { describe, it, expect } from 'vitest';
import type { DiaryItem, LifeItem } from '../../types';
import {
  buildOnThisDayEntries,
  extractOnThisDayPhotoCounts,
  extractOnThisDayPieces,
  hasDiaryRecord,
} from '../onThisDay';

const makeEvent = (overrides: Partial<LifeItem> = {}): LifeItem => ({
  id: 'ev-1',
  title: 'Sample Event',
  status: 'Done',
  start_date: '2025-12-05',
  start_time: null,
  end_date: null,
  end_time: null,
  area: 'Life',
  type: 'Event',
  topics: ['Travel'],
  flags: [],
  note: '',
  url: '',
  fkw: [],
  prefs: [],
  imageUrl: '',
  iconType: 'Plane',
  source: 'NOTION',
  ...overrides,
});

const makeDiary = (overrides: Partial<DiaryItem> = {}): DiaryItem => ({
  date: '2025-12-05',
  rate: 5,
  content: '思い出の日',
  flag: false,
  piece_ids: [],
  ...overrides,
});

describe('onThisDay utilities', () => {
  describe('hasDiaryRecord', () => {
    it('detects empty vs meaningful diaries', () => {
      expect(
        hasDiaryRecord(makeDiary({ rate: null, content: '   ', flag: false })),
      ).toBe(false);
      expect(
        hasDiaryRecord(makeDiary({ rate: 4, content: '', flag: false })),
      ).toBe(true);
      expect(
        hasDiaryRecord(makeDiary({ rate: null, content: '', flag: true })),
      ).toBe(true);
    });
  });

  describe('extractOnThisDayPieces', () => {
    it('matches single-day and multi-day pieces across past years while excluding target year', () => {
      const events: LifeItem[] = [
        makeEvent({ id: 'this-year', start_date: '2026-12-05' }),
        makeEvent({ id: 'last-year', start_date: '2025-12-05' }),
        makeEvent({
          id: 'multi-day-trip',
          start_date: '2024-12-03',
          end_date: '2024-12-07',
        }),
        makeEvent({ id: 'different-day', start_date: '2024-12-08' }),
        makeEvent({ id: 'no-date', start_date: null }),
      ];

      const map = extractOnThisDayPieces(events, '2026-12-05');
      expect(Array.from(map.keys()).sort()).toEqual([2024, 2025]);
      expect(map.get(2025)?.map((e) => e.id)).toEqual(['last-year']);
      expect(map.get(2024)?.map((e) => e.id)).toEqual(['multi-day-trip']);
    });

    it('handles leap day (Feb 29) without matching non-leap years', () => {
      const events: LifeItem[] = [
        makeEvent({
          id: 'leap-span',
          start_date: '2024-02-28',
          end_date: '2025-03-02',
        }),
      ];

      const map = extractOnThisDayPieces(events, '2028-02-29');
      expect(Array.from(map.keys())).toEqual([2024]);
    });
  });

  describe('extractOnThisDayPhotoCounts', () => {
    it('extracts positive counts for matching MM-DD in past years only', () => {
      const counts = extractOnThisDayPhotoCounts(
        {
          '2026-12-05': 10,
          '2025-12-05': 24,
          '2023-12-05': 0,
          '2022-12-05': 7,
          '2022-12-06': 30,
        },
        '2026-12-05',
      );

      expect(Array.from(counts.entries())).toEqual([
        [2025, 24],
        [2022, 7],
      ]);
    });
  });

  describe('buildOnThisDayEntries', () => {
    it('merges diary, pieces, and photo-only years sorted descending by year', () => {
      const entries = buildOnThisDayEntries({
        targetDate: '2026-12-05',
        diaries: [
          makeDiary({ date: '2025-12-05', rate: 5, content: '最高の一日' }),
          makeDiary({ date: '2024-12-05', rate: null, content: '', flag: false }),
        ],
        events: [
          makeEvent({ id: 'trip-2025', title: '京都旅行', start_date: '2025-12-04', end_date: '2025-12-06' }),
          makeEvent({ id: 'golf-2023', title: 'コンペ', start_date: '2023-12-05' }),
        ],
        dailyCounts: {
          '2025-12-05': 42,
          '2022-12-05': 15, // photo-only year
        },
      });

      expect(entries.map((e) => e.year)).toEqual([2025, 2023, 2022]);
      expect(entries[0]).toMatchObject({
        year: 2025,
        yearsAgo: 1,
        date: '2025-12-05',
        photoCount: 42,
      });
      expect(entries[0].diary?.content).toBe('最高の一日');
      expect(entries[0].pieces.map((p) => p.id)).toEqual(['trip-2025']);

      expect(entries[1]).toMatchObject({
        year: 2023,
        yearsAgo: 3,
        diary: null,
        photoCount: 0,
      });
      expect(entries[1].pieces.map((p) => p.id)).toEqual(['golf-2023']);

      expect(entries[2]).toMatchObject({
        year: 2022,
        yearsAgo: 4,
        date: '2022-12-05',
        diary: null,
        pieces: [],
        photoCount: 15,
      });
    });

    it('returns empty array when no memories exist for the date', () => {
      const entries = buildOnThisDayEntries({
        targetDate: '2026-12-05',
        diaries: [],
        events: [],
        dailyCounts: {},
      });
      expect(entries).toEqual([]);
    });
  });
});
