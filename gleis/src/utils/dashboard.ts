import type { LocalNote, Task } from '../types';
import {
  addCalendarDays,
  getCalendarDateKey,
  getThisWeekMondayDateKey,
  normalizeTimeForInput,
} from '@atlas/shared/date';
import { STATUS_ORDER } from './task';

export interface DashboardGreeting {
  badge: string;
  headline: string;
  subline: string;
}

export interface UpcomingDayGroup {
  dateKey: string;
  dayLabel: string;
  shortDate: string;
  relativeLabel: string;
  tasks: Task[];
}

export interface DailyCompletionPoint {
  dateKey: string;
  weekday: string;
  shortDate: string;
  count: number;
  isToday: boolean;
  isFuture: boolean;
}

export interface QuickNotePayload {
  title: string;
  content: string;
}

const MAX_QUICK_NOTE_TITLE_LENGTH = 40;

/**
 * クイックノート入力から POST /notes 用のペイロードを組み立てる。
 * タイトル省略時は本文の最初の非空行から Markdown 記号を除去して自動生成する。
 */
export const buildQuickNotePayload = (
  titleInput: string,
  contentInput: string,
): QuickNotePayload | null => {
  const trimmedTitle = titleInput.trim();
  const trimmedContent = contentInput.trim();

  if (!trimmedTitle && !trimmedContent) {
    return null;
  }

  if (trimmedTitle) {
    return {
      title: trimmedTitle,
      content: trimmedContent,
    };
  }

  const firstLine = trimmedContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  const cleaned = (firstLine ?? '')
    .replace(/^(?:[#>*+-]+(?:\s+(?:\[[ xX]\](?:\s+|$))?|$)|\d+\.(?:\s+|$))/, '')
    .replace(/\s+/g, ' ')
    .trim();

  const chars = Array.from(cleaned);
  const derivedTitle =
    chars.length === 0
      ? 'Quick Note'
      : chars.length <= MAX_QUICK_NOTE_TITLE_LENGTH
        ? cleaned
        : `${chars.slice(0, MAX_QUICK_NOTE_TITLE_LENGTH).join('').trimEnd()}…`;

  return {
    title: derivedTitle,
    content: trimmedContent,
  };
};

export interface DashboardData {
  todayKey: string;
  todayActiveTasks: Task[];
  todayTimedTasks: Task[];
  todayCompletedTasks: Task[];
  todayTotalCount: number;
  todayCompletionRate: number;
  goingCount: number;
  primaryFocusTask: Task | null;
  upcomingGroups: UpcomingDayGroup[];
  upcomingCount: number;
  nextMeeting: Task | null;
  unscheduledInboxTasks: Task[];
  last7DaysCompleted: DailyCompletionPoint[];
  last7DaysTotal: number;
  pinnedOrRecentNotes: LocalNote[];
}

const WEEKDAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const getJstHourMinute = (now: Date): { hour: number; minute: number } => {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tokyo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return {
    hour: Number.isNaN(hour) ? 0 : hour % 24,
    minute: Number.isNaN(minute) ? 0 : minute,
  };
};

const parseTimeToMinutes = (time?: string | null): number | null => {
  const normalized = normalizeTimeForInput(time);
  if (!normalized) return null;
  const [h, m] = normalized.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
};

export const formatTaskTimeRange = (
  startTime?: string | null,
  endTime?: string | null,
): string | null => {
  const start = normalizeTimeForInput(startTime);
  const end = normalizeTimeForInput(endTime);
  if (start && end) return `${start} - ${end}`;
  if (start) return start;
  if (end) return `~ ${end}`;
  return null;
};

export const isTaskHappeningNow = (task: Task, now: Date): boolean => {
  const todayKey = getCalendarDateKey(now);
  const taskDateKey = getCalendarDateKey(task.start_date);
  if (!todayKey || taskDateKey !== todayKey) return false;

  const startMins = parseTimeToMinutes(task.start_time);
  if (startMins === null) return false;

  const endMins = parseTimeToMinutes(task.end_time) ?? startMins + 60;
  const { hour, minute } = getJstHourMinute(now);
  const currentMins = hour * 60 + minute;

  return currentMins >= startMins && currentMins <= endMins;
};

export const getDashboardGreeting = (now: Date): DashboardGreeting => {
  const { hour } = getJstHourMinute(now);

  if (hour >= 5 && hour < 12) {
    return {
      badge: 'MORNING BRIEF',
      headline: '今日のフォーカスを定めよう',
      subline: '重要なタスクからリズムよく立ち上げる時間帯です',
    };
  }
  if (hour >= 12 && hour < 18) {
    return {
      badge: 'AFTERNOON FLOW',
      headline: '集中を維持して前へ進めよう',
      subline: '進行中タスクと予定の区切りを意識して進めましょう',
    };
  }
  return {
    badge: 'EVENING WRAP',
    headline: '今日をきれいに締めくくろう',
    subline: '残タスクの整理と明日の準備を軽く整えておきましょう',
  };
};

const sortTodayTasks = (tasks: Task[], now: Date): Task[] => {
  return [...tasks].sort((a, b) => {
    const aNow = isTaskHappeningNow(a, now) ? 0 : 1;
    const bNow = isTaskHappeningNow(b, now) ? 0 : 1;
    if (aNow !== bNow) return aNow - bNow;

    const aTime = parseTimeToMinutes(a.start_time);
    const bTime = parseTimeToMinutes(b.start_time);
    if (aTime !== null && bTime !== null && aTime !== bTime) {
      return aTime - bTime;
    }
    if (aTime !== null && bTime === null) return -1;
    if (aTime === null && bTime !== null) return 1;

    const aPriority = STATUS_ORDER[a.status] ?? 99;
    const bPriority = STATUS_ORDER[b.status] ?? 99;
    if (aPriority !== bPriority) return aPriority - bPriority;

    return (a.title || '').localeCompare(b.title || '', 'ja');
  });
};

export const selectPrimaryFocusTask = (
  todayActiveTasks: Task[],
  now: Date,
): Task | null => {
  if (todayActiveTasks.length === 0) return null;

  const happeningNow = todayActiveTasks.find((task) =>
    isTaskHappeningNow(task, now),
  );
  if (happeningNow) return happeningNow;

  const goingTask = todayActiveTasks.find((task) => task.status === 'Going');
  if (goingTask) return goingTask;

  const { hour, minute } = getJstHourMinute(now);
  const currentMins = hour * 60 + minute;

  const upcomingTimed = todayActiveTasks
    .filter((task) => {
      const start = parseTimeToMinutes(task.start_time);
      return start !== null && start >= currentMins;
    })
    .sort((a, b) => {
      const aStart = parseTimeToMinutes(a.start_time) ?? 9999;
      const bStart = parseTimeToMinutes(b.start_time) ?? 9999;
      return aStart - bStart;
    });

  if (upcomingTimed.length > 0) return upcomingTimed[0];

  return todayActiveTasks[0];
};

const getUtcWeekdayLabel = (dateKey: string): string => {
  const date = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return '';
  return WEEKDAY_EN[date.getUTCDay()];
};

const formatShortDateKey = (dateKey: string): string => {
  const [, month, day] = dateKey.split('-');
  if (!month || !day) return dateKey;
  return `${Number(month)}/${Number(day)}`;
};

export interface BuildDashboardInput {
  tasks: Task[];
  completedTasks: Task[];
  notes: LocalNote[];
  now?: Date;
}

export const buildDashboardData = ({
  tasks,
  completedTasks,
  notes,
  now = new Date(),
}: BuildDashboardInput): DashboardData => {
  const todayKey = getCalendarDateKey(now) ?? new Date().toISOString().slice(0, 10);

  const todayActiveTasks = sortTodayTasks(
    tasks.filter(
      (task) =>
        task.status !== 'Done' &&
        task.status !== 'Canceled' &&
        getCalendarDateKey(task.start_date) === todayKey,
    ),
    now,
  );

  const todayTimedTasks = todayActiveTasks.filter(
    (task) => Boolean(normalizeTimeForInput(task.start_time)),
  );

  const todayCompletedTasks = completedTasks.filter(
    (task) =>
      task.status === 'Done' &&
      getCalendarDateKey(task.start_date) === todayKey,
  );

  const todayTotalCount = todayActiveTasks.length + todayCompletedTasks.length;
  const todayCompletionRate =
    todayTotalCount > 0
      ? Math.round((todayCompletedTasks.length / todayTotalCount) * 100)
      : 0;

  const goingCount = todayActiveTasks.filter(
    (task) => task.status === 'Going',
  ).length;

  const primaryFocusTask = selectPrimaryFocusTask(todayActiveTasks, now);

  // Upcoming 1..7 days grouped by date
  const upcomingEndKey = addCalendarDays(todayKey, 7);
  const upcomingMap = new Map<string, Task[]>();

  tasks.forEach((task) => {
    if (task.status === 'Done' || task.status === 'Canceled') return;
    const key = getCalendarDateKey(task.start_date);
    if (!key || key <= todayKey || key > upcomingEndKey) return;
    const bucket = upcomingMap.get(key) ?? [];
    bucket.push(task);
    upcomingMap.set(key, bucket);
  });

  const upcomingGroups: UpcomingDayGroup[] = [];
  for (let offset = 1; offset <= 7; offset++) {
    const key = addCalendarDays(todayKey, offset);
    const dayTasks = upcomingMap.get(key);
    if (!dayTasks || dayTasks.length === 0) continue;

    const sortedDayTasks = [...dayTasks].sort((a, b) => {
      const aTime = parseTimeToMinutes(a.start_time);
      const bTime = parseTimeToMinutes(b.start_time);
      if (aTime !== null && bTime !== null && aTime !== bTime) {
        return aTime - bTime;
      }
      if (aTime !== null && bTime === null) return -1;
      if (aTime === null && bTime !== null) return 1;
      return (a.title || '').localeCompare(b.title || '', 'ja');
    });

    upcomingGroups.push({
      dateKey: key,
      dayLabel: offset === 1 ? 'Tomorrow' : getUtcWeekdayLabel(key),
      shortDate: formatShortDateKey(key),
      relativeLabel: `+${offset}d`,
      tasks: sortedDayTasks,
    });
  }

  const upcomingCount = upcomingGroups.reduce(
    (acc, group) => acc + group.tasks.length,
    0,
  );

  // Earliest upcoming meeting (today or within next 7 days)
  const { hour, minute } = getJstHourMinute(now);
  const currentMins = hour * 60 + minute;
  const candidateMeetings = [
    ...todayActiveTasks.filter((task) => {
      if (!(task.topics || []).includes('Meeting')) return false;
      const endMins =
        parseTimeToMinutes(task.end_time) ??
        (parseTimeToMinutes(task.start_time) !== null
          ? (parseTimeToMinutes(task.start_time) as number) + 60
          : null);
      return endMins === null || endMins >= currentMins;
    }),
    ...upcomingGroups.flatMap((group) =>
      group.tasks.filter((task) => (task.topics || []).includes('Meeting')),
    ),
  ];

  const nextMeeting = candidateMeetings[0] ?? null;

  // Unscheduled inbox tasks
  const unscheduledInboxTasks = tasks
    .filter(
      (task) =>
        task.status === 'INBOX' && !getCalendarDateKey(task.start_date),
    )
    .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ja'));

  // Current week completion trend (Monday .. Sunday)
  const completedCountByDate = new Map<string, number>();
  completedTasks.forEach((task) => {
    const key = getCalendarDateKey(task.start_date);
    if (!key) return;
    completedCountByDate.set(key, (completedCountByDate.get(key) ?? 0) + 1);
  });

  const weekMondayKey = getThisWeekMondayDateKey(now);
  const last7DaysCompleted: DailyCompletionPoint[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const key = addCalendarDays(weekMondayKey, offset);
    last7DaysCompleted.push({
      dateKey: key,
      weekday: getUtcWeekdayLabel(key),
      shortDate: formatShortDateKey(key),
      count: completedCountByDate.get(key) ?? 0,
      isToday: key === todayKey,
      isFuture: key > todayKey,
    });
  }

  const last7DaysTotal = last7DaysCompleted.reduce(
    (acc, item) => acc + item.count,
    0,
  );

  const pinnedOrRecentNotes = [...notes]
    .sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
      return Date.parse(b.updated_at || '') - Date.parse(a.updated_at || '');
    })
    .slice(0, 8);

  return {
    todayKey,
    todayActiveTasks,
    todayTimedTasks,
    todayCompletedTasks,
    todayTotalCount,
    todayCompletionRate,
    goingCount,
    primaryFocusTask,
    upcomingGroups,
    upcomingCount,
    nextMeeting,
    unscheduledInboxTasks,
    last7DaysCompleted,
    last7DaysTotal,
    pinnedOrRecentNotes,
  };
};
