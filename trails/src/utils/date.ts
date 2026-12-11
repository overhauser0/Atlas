import { toLocalDate } from '@atlas/shared/date';

export const JA_WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const;

/** Date に日数を加算した新しい Date を返す */
export const addDays = (date: Date, count: number): Date => {
  const result = new Date(date);
  result.setDate(result.getDate() + count);
  return result;
};

/** YYYY-MM-DD 文字列から年（数値）を抽出する */
export const getYearFromDate = (
  dateStr: string | null | undefined,
): number | null => {
  if (!dateStr || dateStr.length < 4) return null;
  const parsed = Number(dateStr.slice(0, 4));
  return Number.isInteger(parsed) && parsed > 1900 ? parsed : null;
};

/** YYYY-MM-DD 文字列から月インデックス（0〜11）を抽出する */
export const getMonthIndexFromDate = (
  dateStr: string | null | undefined,
): number | null => {
  if (!dateStr || dateStr.length < 7) return null;
  const parsed = Number(dateStr.slice(5, 7));
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 12
    ? parsed - 1
    : null;
};

/** YYYY-MM-DD を日本語の曜日付き文字列に整形する（例: 2026年11月22日 (日) / 11/22 (日)） */
export const formatJaDateWithWeekday = (
  dateStr: string,
  style: 'long' | 'short' = 'long',
): string => {
  const parsed = toLocalDate(dateStr);
  if (!parsed) return dateStr;
  const weekday = JA_WEEKDAYS[parsed.getDay()];
  if (style === 'short') {
    return `${parsed.getMonth() + 1}/${parsed.getDate()} (${weekday})`;
  }
  return `${parsed.getFullYear()}年${parsed.getMonth() + 1}月${parsed.getDate()}日 (${weekday})`;
};

/** ISO 日時文字列から HH:mm を抽出する */
export const formatTimeFromIso = (isoString?: string | null): string => {
  if (!isoString) return '';
  try {
    return new Date(isoString).toLocaleTimeString('ja-JP', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};
