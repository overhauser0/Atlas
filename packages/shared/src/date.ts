const MS_PER_DAY = 86_400_000;
const MS_PER_WEEK = 7 * MS_PER_DAY;

export type DateSeparator = 'slash' | 'hyphen' | 'none';

export interface DateTemplateParts {
  year: number;
  month: number;
  day: number;
}

/** 指定した年月日（1始まりの月・日）から ISO 8601 週番号（1〜53）を算出する。 */
export const getIsoWeekNumber = (
  year: number,
  month: number,
  day: number,
): number => {
  const date = new Date(Date.UTC(year, month - 1, day));
  const isoDay = (date.getUTCDay() + 6) % 7; // Mon=0 ... Sun=6
  const thursdayMs = date.getTime() + (3 - isoDay) * MS_PER_DAY;
  const isoYear = new Date(thursdayMs).getUTCFullYear();
  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4IsoDay = (jan4.getUTCDay() + 6) % 7;
  const week1ThursdayMs = Date.UTC(isoYear, 0, 4 - jan4IsoDay + 3);
  return 1 + Math.round((thursdayMs - week1ThursdayMs) / MS_PER_WEEK);
};

/**
 * テンプレート文字列内の日付プレースホルダ（例: { yymm }, { yyyy }, { mm }, { dd }, { ww }, { w }）を
 * 指定した年月日ベースで展開する。未対応のプレースホルダ（例: { foo }）はそのまま残す。
 */
export const expandDateTemplate = (
  template: string,
  { year, month, day }: DateTemplateParts,
): string => {
  if (!template || !template.includes('{')) return template;

  const yyyy = String(year);
  const yy = yyyy.slice(-2);
  const m = String(month);
  const mm = m.padStart(2, '0');
  const d = String(day);
  const dd = d.padStart(2, '0');
  const w = String(getIsoWeekNumber(year, month, day));
  const ww = w.padStart(2, '0');

  const tokens: Record<string, string> = {
    yyyy,
    yy,
    mm,
    m,
    dd,
    d,
    ww,
    w,
    yymm: `${yy}${mm}`,
    yyyymm: `${yyyy}${mm}`,
    yymmdd: `${yy}${mm}${dd}`,
    yyyymmdd: `${yyyy}${mm}${dd}`,
    mmdd: `${mm}${dd}`,
    'yyyy-mm': `${yyyy}-${mm}`,
    'yyyy-mm-dd': `${yyyy}-${mm}-${dd}`,
    'yyyy/mm': `${yyyy}/${mm}`,
    'yyyy/mm/dd': `${yyyy}/${mm}/${dd}`,
  };

  return template.replace(
    /\{\s*([a-zA-Z/-]+)\s*\}/g,
    (match, rawKey: string) => {
      const replacement = tokens[rawKey.toLowerCase()];
      return replacement !== undefined ? replacement : match;
    },
  );
};

export const getCalendarDateKey = (
  value: Date | string | null | undefined,
): string | null => {
  if (!value) return null;
  if (typeof value === 'string') {
    const dateOnly = value.match(/^(\d{4}-\d{2}-\d{2})(?:$|T)/);
    if (dateOnly && value.length === 10) return dateOnly[1];
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  return year && month && day ? `${year}-${month}-${day}` : null;
};

export const addCalendarDays = (dateKey: string, days: number): string => {
  const date = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return dateKey;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export const getThisWeekMondayDateKey = (
  baseDate: Date = new Date(),
): string => {
  const dateKey = getCalendarDateKey(baseDate);
  if (!dateKey) throw new Error('Invalid date for week calculation');
  const dayOfWeek = new Date(`${dateKey}T00:00:00Z`).getUTCDay();
  const daysSinceMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  return addCalendarDays(dateKey, -daysSinceMonday);
};

/** YYYY-MM-DD 文字列をタイムゾーンズレなくローカルの Date に変換する */
export const toLocalDate = (dateStr: string | null | undefined): Date | null => {
  if (!dateStr) return null;
  const [year, month, day] = dateStr.slice(0, 10).split('-').map(Number);
  if (!year || !month || !day) return null;
  const parsed = new Date(year, month - 1, day);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

/** Date をローカル日付の YYYY-MM-DD キーに変換する */
export const toDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const formatDateJst = (
  date: Date | string | null | undefined,
  options: Intl.DateTimeFormatOptions,
  separator: DateSeparator = 'slash',
): string => {
  if (!date) return '';

  try {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (Number.isNaN(d.getTime())) return '';

    const baseDateString = new Intl.DateTimeFormat('ja-JP', {
      ...options,
      timeZone: 'Asia/Tokyo',
    }).format(d);

    switch (separator) {
      case 'hyphen':
        return baseDateString.replace(/\//g, '-');
      case 'none':
        return baseDateString.replace(/\//g, '');
      case 'slash':
      default:
        return baseDateString;
    }
  } catch {
    return '';
  }
};

export const getDateFullString = (
  date: Date | string | null | undefined,
  separator: DateSeparator = 'slash',
): string =>
  formatDateJst(
    date,
    { year: 'numeric', month: '2-digit', day: '2-digit' },
    separator,
  );

export const getDateShortString = (
  date: Date | string | null | undefined,
  separator: DateSeparator = 'slash',
): string =>
  formatDateJst(date, { month: '2-digit', day: '2-digit' }, separator);

/** `<input type="time">` 向けに `HH:mm` へ正規化する。 */
export const normalizeTimeForInput = (time?: string | null): string => {
  if (!time) return '';
  const match = time.match(/^(\d{2}:\d{2})/);
  return match ? match[1] : '';
};

/** API 送信用に `HH:mm:ss` へ正規化する（空なら null）。 */
export const normalizeTimeForApi = (time?: string | null): string | null => {
  if (!time) return null;
  const trimmed = time.trim();
  if (/^\d{2}:\d{2}$/.test(trimmed)) return `${trimmed}:00`;
  if (/^\d{2}:\d{2}:\d{2}/.test(trimmed)) return trimmed.slice(0, 8);
  return null;
};

export interface PieceScheduleInput {
  start_date?: string | null;
  start_time?: string | null;
  end_date?: string | null;
  end_time?: string | null;
}

/** 開始・終了日時の整合性を検証する。 */
export const getScheduleRangeValidation = (schedule: PieceScheduleInput) => {
  const startDateKey = schedule.start_date?.slice(0, 10) || null;
  const endDateKey = schedule.end_date?.slice(0, 10) || null;
  const startTimeInput = normalizeTimeForInput(schedule.start_time);
  const endTimeInput = normalizeTimeForInput(schedule.end_time);

  const isDateRangeInvalid = Boolean(
    startDateKey && endDateKey && endDateKey < startDateKey,
  );
  const isTimeRangeInvalid = Boolean(
    startDateKey &&
      (!endDateKey || endDateKey === startDateKey) &&
      startTimeInput &&
      endTimeInput &&
      endTimeInput < startTimeInput,
  );

  return {
    isDateRangeInvalid,
    isTimeRangeInvalid,
    isInvalid: isDateRangeInvalid || isTimeRangeInvalid,
  };
};

/** API 送信用に Piece の開始・終了日時を正規化する。 */
export const normalizeScheduleForApi = (schedule: PieceScheduleInput) => {
  const start_date = schedule.start_date?.slice(0, 10) || null;
  const start_time = start_date
    ? normalizeTimeForApi(schedule.start_time)
    : null;
  const end_time = start_date ? normalizeTimeForApi(schedule.end_time) : null;
  const end_date = start_date
    ? schedule.end_date?.slice(0, 10) || (end_time ? start_date : null)
    : null;

  return {
    start_date,
    start_time,
    end_date,
    end_time,
  };
};
