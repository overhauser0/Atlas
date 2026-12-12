import { describe, expect, it } from 'vitest';
import type { LocalNote, Task } from '../../types';
import {
  buildDashboardData,
  buildQuickNotePayload,
  formatTaskTimeRange,
  getDashboardGreeting,
  isTaskHappeningNow,
  selectPrimaryFocusTask,
} from '../dashboard';

const makeTask = (overrides: Partial<Task> = {}): Task => ({
  id: 'task-1',
  title: 'Sample Task',
  status: 'Waiting',
  note: '',
  start_date: '2026-12-11',
  start_time: null,
  end_date: null,
  end_time: null,
  source: 'LOCAL',
  area: 'Work',
  type: null,
  topics: [],
  url: '',
  fkw: [],
  parent_id: null,
  ...overrides,
});

const makeNote = (overrides: Partial<LocalNote> = {}): LocalNote => ({
  id: 'note-1',
  title: 'Note',
  content: 'Body',
  url: '',
  is_pinned: false,
  created_at: '2026-12-10T00:00:00.000Z',
  updated_at: '2026-12-10T00:00:00.000Z',
  ...overrides,
});

describe('dashboard utilities', () => {
  it('formats time ranges cleanly', () => {
    expect(formatTaskTimeRange('09:30:00', '10:45:00')).toBe('09:30 - 10:45');
    expect(formatTaskTimeRange('14:00', null)).toBe('14:00');
    expect(formatTaskTimeRange(null, '18:00')).toBe('~ 18:00');
    expect(formatTaskTimeRange(null, null)).toBeNull();
  });

  it('returns time-of-day greetings in JST', () => {
    expect(getDashboardGreeting(new Date('2026-12-11T09:00:00+09:00')).badge).toBe(
      'MORNING BRIEF',
    );
    expect(getDashboardGreeting(new Date('2026-12-11T15:00:00+09:00')).badge).toBe(
      'AFTERNOON FLOW',
    );
    expect(getDashboardGreeting(new Date('2026-12-11T21:00:00+09:00')).badge).toBe(
      'EVENING WRAP',
    );
  });

  it('detects whether a timed task is happening now', () => {
    const now = new Date('2026-12-11T10:15:00+09:00');
    const active = makeTask({
      start_date: '2026-12-11',
      start_time: '10:00:00',
      end_time: '11:00:00',
    });
    const later = makeTask({
      start_date: '2026-12-11',
      start_time: '13:00:00',
      end_time: '14:00:00',
    });

    expect(isTaskHappeningNow(active, now)).toBe(true);
    expect(isTaskHappeningNow(later, now)).toBe(false);
  });

  it('prioritizes live timed task, then Going task, then next upcoming timed task for primary focus', () => {
    const now = new Date('2026-12-11T10:15:00+09:00');
    const liveTask = makeTask({
      id: 'live',
      title: 'Design Review',
      status: 'Waiting',
      start_time: '10:00',
      end_time: '11:00',
    });
    const goingTask = makeTask({
      id: 'going',
      title: 'Deep Work',
      status: 'Going',
    });
    const nextTimed = makeTask({
      id: 'next',
      title: 'Sync',
      status: 'Waiting',
      start_time: '14:00',
    });

    expect(selectPrimaryFocusTask([goingTask, liveTask, nextTimed], now)?.id).toBe(
      'live',
    );
    expect(selectPrimaryFocusTask([nextTimed, goingTask], now)?.id).toBe(
      'going',
    );
    expect(selectPrimaryFocusTask([nextTimed], now)?.id).toBe('next');
  });

  it('aggregates today queue, upcoming 7-day groups, next meeting, 7-day completions, and pinned notes', () => {
    const now = new Date('2026-12-11T10:00:00+09:00');

    const tasks: Task[] = [
      makeTask({
        id: 't-today-1',
        title: 'Morning Standup',
        status: 'Waiting',
        start_date: '2026-12-11',
        start_time: '10:30:00',
        end_time: '11:00:00',
        topics: ['Meeting'],
      }),
      makeTask({
        id: 't-today-2',
        title: 'Ship Bento Dashboard',
        status: 'Going',
        start_date: '2026-12-11',
      }),
      makeTask({
        id: 't-tomorrow',
        title: 'Weekly Planning',
        status: 'Waiting',
        start_date: '2026-12-12',
        start_time: '09:00:00',
      }),
      makeTask({
        id: 't-next-week',
        title: 'Far Future',
        status: 'Waiting',
        start_date: '2026-12-25',
      }),
      makeTask({
        id: 't-inbox',
        title: 'Unscheduled Idea',
        status: 'INBOX',
        start_date: null,
      }),
    ];

    const completedTasks: Task[] = [
      makeTask({
        id: 'c-today-1',
        status: 'Done',
        start_date: '2026-12-11',
      }),
      makeTask({
        id: 'c-today-2',
        status: 'Done',
        start_date: '2026-12-11',
      }),
      makeTask({
        id: 'c-prev',
        status: 'Done',
        start_date: '2026-12-09',
      }),
    ];

    const notes: LocalNote[] = [
      makeNote({
        id: 'n-recent',
        title: 'Recent',
        is_pinned: false,
        updated_at: '2026-12-11T09:00:00.000Z',
      }),
      makeNote({
        id: 'n-pinned',
        title: 'Pinned',
        is_pinned: true,
        updated_at: '2026-12-08T09:00:00.000Z',
      }),
    ];

    const data = buildDashboardData({ tasks, completedTasks, notes, now });

    expect(data.todayKey).toBe('2026-12-11');
    expect(data.todayActiveTasks.map((t) => t.id)).toEqual([
      't-today-1',
      't-today-2',
    ]);
    expect(data.todayCompletedTasks).toHaveLength(2);
    expect(data.todayCompletionRate).toBe(50);
    expect(data.goingCount).toBe(1);
    expect(data.primaryFocusTask?.id).toBe('t-today-2');
    expect(data.upcomingGroups).toHaveLength(1);
    expect(data.upcomingGroups[0].dayLabel).toBe('Tomorrow');
    expect(data.upcomingGroups[0].relativeLabel).toBe('+1d');
    expect(data.nextMeeting?.id).toBe('t-today-1');
    expect(data.unscheduledInboxTasks.map((t) => t.id)).toEqual(['t-inbox']);
    expect(data.last7DaysCompleted).toHaveLength(7);
    expect(data.last7DaysCompleted.map((d) => d.weekday)).toEqual([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ]);
    expect(data.last7DaysCompleted[0]).toMatchObject({
      dateKey: '2026-12-07',
      weekday: 'Mon',
      count: 0,
      isToday: false,
      isFuture: false,
    });
    expect(data.last7DaysCompleted[4]).toMatchObject({
      dateKey: '2026-12-11',
      weekday: 'Fri',
      count: 2,
      isToday: true,
      isFuture: false,
    });
    expect(data.last7DaysCompleted[6]).toMatchObject({
      dateKey: '2026-12-13',
      weekday: 'Sun',
      count: 0,
      isToday: false,
      isFuture: true,
    });
    expect(data.last7DaysTotal).toBe(3);
    expect(data.pinnedOrRecentNotes.map((n) => n.id)).toEqual([
      'n-pinned',
      'n-recent',
    ]);
  });

  it('builds quick note payloads from explicit title or first line of content', () => {
    expect(buildQuickNotePayload('   ', '\n  ')).toBeNull();

    expect(buildQuickNotePayload('会議メモ', '  アクション項目  ')).toEqual({
      title: '会議メモ',
      content: 'アクション項目',
    });

    expect(buildQuickNotePayload('タイトルのみ', '')).toEqual({
      title: 'タイトルのみ',
      content: '',
    });

    expect(
      buildQuickNotePayload('', '\n- [ ] 牛乳を買う\n- パンも買う'),
    ).toEqual({
      title: '牛乳を買う',
      content: '- [ ] 牛乳を買う\n- パンも買う',
    });

    expect(buildQuickNotePayload('', '## 振り返りメモ\n詳細')).toEqual({
      title: '振り返りメモ',
      content: '## 振り返りメモ\n詳細',
    });

    const longLine = 'あ'.repeat(45);
    expect(buildQuickNotePayload('', longLine)).toEqual({
      title: `${'あ'.repeat(40)}…`,
      content: longLine,
    });

    expect(buildQuickNotePayload('', '#   ')).toEqual({
      title: 'Quick Note',
      content: '#',
    });
  });
});
