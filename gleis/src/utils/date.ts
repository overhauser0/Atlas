import {
  getCalendarDateKey,
  getThisWeekMondayDateKey,
} from '@atlas/shared/date';

/** 今週の月曜日（0時0分0秒）を取得する */
export const getThisWeekMonday = (baseDate: Date = new Date()): Date => {
  const d = new Date(baseDate);
  const dayOfWeek = d.getDay();
  const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  d.setDate(d.getDate() - diffToMonday);
  d.setHours(0, 0, 0, 0);
  return d;
};

/** 今週の月曜日以前（または日付未設定）かどうかを判定する（Gleis WeeklyView 向け） */
export const isOverdue = (dueDateStr: string | null): boolean => {
  if (!dueDateStr) return true;
  const taskDate = getCalendarDateKey(dueDateStr);
  const thisMonday = getThisWeekMondayDateKey();
  return taskDate !== null && taskDate < thisMonday;
};

/** 今日より過去の日付かどうかを判定する */
export const isPastDate = (dateStr: string | null): boolean => {
  if (!dateStr) return false;
  const date = getCalendarDateKey(dateStr);
  const today = getCalendarDateKey(new Date());
  return date !== null && today !== null && date < today;
};
