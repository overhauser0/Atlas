import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const {
  getAllRoutinesMock,
  createRoutineMock,
  insertBatchLocalPiecesMock,
  upsertNotionPieceCacheMock,
  insertPiecePageMock,
  broadcastMock,
} = vi.hoisted(() => ({
  getAllRoutinesMock: vi.fn(),
  createRoutineMock: vi.fn(),
  insertBatchLocalPiecesMock: vi.fn(),
  upsertNotionPieceCacheMock: vi.fn(),
  insertPiecePageMock: vi.fn(),
  broadcastMock: vi.fn(),
}));

vi.mock('../repositories/routine.repository', () => ({
  getAllRoutines: getAllRoutinesMock,
  createRoutine: createRoutineMock,
  updateRoutine: vi.fn(),
  deleteRoutine: vi.fn(),
}));

vi.mock('../repositories/piece.repository', () => ({
  insertBatchLocalPieces: insertBatchLocalPiecesMock,
  upsertNotionPieceCache: upsertNotionPieceCacheMock,
}));

vi.mock('../repositories/notion.repository', () => ({
  insertPiecePage: insertPiecePageMock,
}));

vi.mock('../utils/websocket', () => ({
  broadcast: broadcastMock,
}));

import {
  createRoutine,
  generateRoutineTasks,
} from '../services/routine.service';
import { expandRoutineDateTemplate } from '../utils/routineTemplate';

describe('routine.service generateRoutineTasks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    insertBatchLocalPiecesMock.mockImplementation(async (items: unknown[]) =>
      items,
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses JST calendar dates, clamps month-end day 31 to Feb 28, and skips non-existent 5th weekdays', async () => {
    vi.useFakeTimers();
    // 2026-01-26 00:30 JST (4th Monday of Jan 2026; still Jan 25 in UTC)
    vi.setSystemTime(new Date('2026-01-26T00:30:00+09:00'));

    getAllRoutinesMock.mockResolvedValue([
      {
        id: 1,
        title: 'Weekly Mon',
        frequency: 'weekly',
        day_of_week: 1,
        note: '',
        url: '',
        parent_id: 'parent-1',
        is_active: true,
      },
      {
        id: 2,
        title: 'Weekly Sun',
        frequency: 'weekly',
        day_of_week: 0,
        note: '',
        url: '',
        parent_id: null,
        is_active: true,
      },
      {
        id: 3,
        title: 'Monthly 31st',
        frequency: 'monthly',
        type: 'date',
        day: 31,
        note: '',
        url: '',
        parent_id: null,
        is_active: true,
      },
      {
        id: 4,
        title: 'Monthly 2nd Wed',
        frequency: 'monthly',
        type: 'nthWeekday',
        week: 2,
        day_of_week: 3,
        note: '',
        url: '',
        parent_id: null,
        is_active: true,
      },
      {
        id: 5,
        title: 'Monthly 5th Mon (none in Feb 2026)',
        frequency: 'monthly',
        type: 'nthWeekday',
        week: 5,
        day_of_week: 1,
        note: '',
        url: '',
        parent_id: null,
        is_active: true,
      },
    ]);

    const result = await generateRoutineTasks();

    expect(result.base_monday).toBe('2026-01-26');
    expect(result.is_fourth_monday).toBe(true);
    expect(result.generated_count).toBe(4);
    expect(result.generated_tasks).toEqual([
      expect.objectContaining({
        title: 'Weekly Mon',
        start_date: '2026-01-26',
        parent_id: 'parent-1',
      }),
      expect.objectContaining({
        title: 'Weekly Sun',
        start_date: '2026-02-01',
      }),
      expect.objectContaining({
        title: 'Monthly 31st',
        start_date: '2026-02-28',
      }),
      expect.objectContaining({
        title: 'Monthly 2nd Wed',
        start_date: '2026-02-11',
      }),
    ]);
    expect(broadcastMock).toHaveBeenCalledWith(
      JSON.stringify({ type: 'REFRESH_PIECES' }),
    );
  });

  it('clamps month-end day 31 to Feb 29 in a leap year and skips monthly tasks when not 4th Monday', async () => {
    vi.useFakeTimers();
    // 2028-01-24 09:00 JST (4th Monday of Jan 2028, leap year!)
    vi.setSystemTime(new Date('2028-01-24T09:00:00+09:00'));

    getAllRoutinesMock.mockResolvedValue([
      {
        id: 1,
        title: 'Monthly 31st',
        frequency: 'monthly',
        type: 'date',
        day: 31,
        note: '',
        url: '',
        parent_id: null,
        is_active: true,
      },
    ]);

    const leapResult = await generateRoutineTasks();
    expect(leapResult.generated_tasks[0].start_date).toBe('2028-02-29');

    // Non-4th Monday: 2026-01-12
    vi.setSystemTime(new Date('2026-01-12T09:00:00+09:00'));
    const nonFourthResult = await generateRoutineTasks();
    expect(nonFourthResult.is_fourth_monday).toBe(false);
    expect(nonFourthResult.generated_count).toBe(0);
  });

  it('defaults source to LOCAL on createRoutine and accepts NOTION', async () => {
    createRoutineMock.mockImplementation(async (data: unknown) => data);

    const localRoutine = await createRoutine({
      title: 'Default local',
      frequency: 'weekly',
      day_of_week: 1,
    });
    expect(localRoutine.source).toBe('LOCAL');

    const notionRoutine = await createRoutine({
      title: 'Notion routine',
      frequency: 'weekly',
      day_of_week: 2,
      source: 'NOTION',
    });
    expect(notionRoutine.source).toBe('NOTION');
  });

  it('routes LOCAL routines to local batch insert and NOTION routines to Notion page + cache upsert', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-12T09:00:00+09:00'));

    getAllRoutinesMock.mockResolvedValue([
      {
        id: 1,
        title: 'Local Weekly',
        frequency: 'weekly',
        day_of_week: 1,
        note: 'local note',
        url: '',
        parent_id: null,
        source: 'LOCAL',
        is_active: true,
      },
      {
        id: 2,
        title: 'Notion Weekly',
        frequency: 'weekly',
        day_of_week: 3,
        note: 'notion note',
        url: 'https://example.com',
        parent_id: 'parent-99',
        source: 'NOTION',
        is_active: true,
      },
    ]);

    insertBatchLocalPiecesMock.mockResolvedValue([
      { id: 'local-1', title: 'Local Weekly', source: 'LOCAL' },
    ]);
    insertPiecePageMock.mockResolvedValue({ id: 'notion-page-1' });
    upsertNotionPieceCacheMock.mockImplementation(async (piece: unknown) => ({
      ...(piece as Record<string, unknown>),
      source: 'NOTION',
    }));

    const result = await generateRoutineTasks();

    expect(insertBatchLocalPiecesMock).toHaveBeenCalledTimes(1);
    expect(insertBatchLocalPiecesMock).toHaveBeenCalledWith([
      expect.objectContaining({
        title: 'Local Weekly',
        start_date: '2026-01-12',
        note: 'local note',
      }),
    ]);

    expect(insertPiecePageMock).toHaveBeenCalledTimes(1);
    expect(insertPiecePageMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Notion Weekly',
        start_date: '2026-01-14',
        note: 'notion note',
        url: 'https://example.com',
        parent_id: 'parent-99',
      }),
    );
    expect(upsertNotionPieceCacheMock).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'notion-page-1',
        title: 'Notion Weekly',
      }),
      expect.any(Date),
    );

    expect(result.generated_count).toBe(2);
    expect(broadcastMock).toHaveBeenCalledTimes(1);
    expect(broadcastMock).toHaveBeenCalledWith(
      JSON.stringify({ type: 'REFRESH_PIECES' }),
    );
  });

  it('expands date template placeholders in title, note, and url based on each task dueDate', async () => {
    vi.useFakeTimers();
    // 2026-11-23 (4th Monday of Nov 2026) -> monthly target is Dec 2026
    vi.setSystemTime(new Date('2026-11-23T09:00:00+09:00'));

    getAllRoutinesMock.mockResolvedValue([
      {
        id: 1,
        title: '週次レポート { yymmdd }',
        frequency: 'weekly',
        day_of_week: 5, // 2026-11-27
        note: '{yyyy}年{m}月{d}日分 { unknown }',
        url: 'https://example.com/weekly/{yyyymm}/{dd}',
        parent_id: null,
        source: 'LOCAL',
        is_active: true,
      },
      {
        id: 2,
        title: '月次締め { yymm }',
        frequency: 'monthly',
        type: 'date',
        day: 7, // 2026-12-07
        note: '{ yyyy-mm-dd } ({ MMDD })',
        url: '',
        parent_id: null,
        source: 'LOCAL',
        is_active: true,
      },
    ]);

    const result = await generateRoutineTasks();

    expect(result.generated_tasks).toEqual([
      expect.objectContaining({
        title: '週次レポート 261127',
        start_date: '2026-11-27',
        note: '2026年11月27日分 { unknown }',
        url: 'https://example.com/weekly/202611/27',
      }),
      expect.objectContaining({
        title: '月次締め 2612',
        start_date: '2026-12-07',
        note: '2026-12-07 (1207)',
        url: null,
      }),
    ]);

    expect(
      expandRoutineDateTemplate(
        '{yy}/{mm}/{dd} {yymm} {yyyymm} {yyyy/mm/dd} W{ww} 第{w}週',
        new Date(Date.UTC(2026, 0, 5)),
      ),
    ).toBe('26/01/05 2601 202601 2026/01/05 W02 第2週');

    expect(
      expandRoutineDateTemplate(
        '{ WW } / { W }',
        new Date(Date.UTC(2026, 11, 28)),
      ),
    ).toBe('53 / 53');
  });
});
