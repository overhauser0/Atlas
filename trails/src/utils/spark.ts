import { getDateFullString } from '@atlas/shared/date';

export const getNowDateAndTime = (now: Date = new Date()) => {
  const date = getDateFullString(now, 'hyphen');
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes(),
  ).padStart(2, '0')}`;
  return { date, time };
};

export const toLocalIsoWithOffset = (
  dateStr: string,
  timeStr: string,
): string => {
  const safeTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '00:00';
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = safeTime.split(':').map(Number);
  const localDate = new Date(y, m - 1, d, hh, mm, 0, 0);
  if (Number.isNaN(localDate.getTime())) {
    return new Date().toISOString();
  }
  const offsetMin = -localDate.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absMin = Math.abs(offsetMin);
  const offH = String(Math.floor(absMin / 60)).padStart(2, '0');
  const offM = String(absMin % 60).padStart(2, '0');
  return `${dateStr}T${safeTime}:00${sign}${offH}:${offM}`;
};
