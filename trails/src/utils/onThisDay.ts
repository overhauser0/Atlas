import type { DiaryItem, LifeItem } from '../types';

export interface OnThisDayEntry {
  year: number;
  yearsAgo: number;
  date: string; // YYYY-MM-DD
  diary: DiaryItem | null;
  pieces: LifeItem[];
  photoCount: number;
}

const DATE_KEY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

const parseDateKey = (
  value: string,
): { year: number; month: number; day: number; monthDay: string } | null => {
  const match = value.slice(0, 10).match(DATE_KEY_REGEX);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }
  return {
    year,
    month,
    day,
    monthDay: `${match[2]}-${match[3]}`,
  };
};

const isValidCalendarDate = (
  year: number,
  month: number,
  day: number,
): boolean => {
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
};

/** 日記に実質的な記録（本文・rate・flagのいずれか）があるか判定する。 */
export const hasDiaryRecord = (diary: DiaryItem | null | undefined): boolean => {
  if (!diary) return false;
  return (
    Boolean(diary.content?.trim()) ||
    diary.rate !== null ||
    Boolean(diary.flag)
  );
};

/**
 * 過去年の同月日（MM-DD）に開催・進行中だった Piece を年ごとに抽出する。
 * 複数日にまたがる旅行などの中日も含む。
 */
export const extractOnThisDayPieces = (
  events: LifeItem[],
  targetDate: string,
): Map<number, LifeItem[]> => {
  const result = new Map<number, LifeItem[]>();
  const target = parseDateKey(targetDate);
  if (!target) return result;

  for (const item of events) {
    const startKey = item.start_date?.slice(0, 10);
    if (!startKey) continue;
    const start = parseDateKey(startKey);
    if (!start || start.year >= target.year) continue;

    const rawEndKey = item.end_date?.slice(0, 10);
    const parsedEnd = rawEndKey ? parseDateKey(rawEndKey) : null;
    const endKey =
      parsedEnd && rawEndKey && rawEndKey >= startKey ? rawEndKey : startKey;
    const endYear = parsedEnd && rawEndKey && rawEndKey >= startKey
      ? parsedEnd.year
      : start.year;

    const maxCandidateYear = Math.min(endYear, target.year - 1);
    for (let year = start.year; year <= maxCandidateYear; year++) {
      if (!isValidCalendarDate(year, target.month, target.day)) continue;
      const candidateDate = `${String(year).padStart(4, '0')}-${target.monthDay}`;
      if (candidateDate >= startKey && candidateDate <= endKey) {
        const list = result.get(year) ?? [];
        list.push(item);
        result.set(year, list);
      }
    }
  }

  return result;
};

/**
 * immich_cache の dailyCounts から過去年の同月日の撮影枚数を年ごとに抽出する。
 */
export const extractOnThisDayPhotoCounts = (
  dailyCounts: Record<string, number> | null | undefined,
  targetDate: string,
): Map<number, number> => {
  const result = new Map<number, number>();
  if (!dailyCounts) return result;
  const target = parseDateKey(targetDate);
  if (!target) return result;

  for (const [dateKey, count] of Object.entries(dailyCounts)) {
    if (typeof count !== 'number' || count <= 0) continue;
    const parsed = parseDateKey(dateKey);
    if (!parsed) continue;
    if (parsed.year < target.year && parsed.monthDay === target.monthDay) {
      result.set(parsed.year, count);
    }
  }

  return result;
};

/**
 * Diary・Piece・Immich撮影枚数を過去年ごとに統合し、新しい年順で返す。
 * いずれか1つでも存在する年（写真のみの年を含む）をすべて対象とする。
 */
export const buildOnThisDayEntries = (params: {
  targetDate: string;
  diaries: DiaryItem[];
  events: LifeItem[];
  dailyCounts?: Record<string, number> | null;
}): OnThisDayEntry[] => {
  const target = parseDateKey(params.targetDate);
  if (!target) return [];

  const diaryByYear = new Map<number, DiaryItem>();
  for (const diary of params.diaries) {
    if (!hasDiaryRecord(diary)) continue;
    const parsed = parseDateKey(diary.date);
    if (!parsed) continue;
    if (parsed.year < target.year && parsed.monthDay === target.monthDay) {
      diaryByYear.set(parsed.year, {
        ...diary,
        date: diary.date.slice(0, 10),
      });
    }
  }

  const piecesByYear = extractOnThisDayPieces(params.events, params.targetDate);
  const photosByYear = extractOnThisDayPhotoCounts(
    params.dailyCounts,
    params.targetDate,
  );

  const years = new Set<number>([
    ...diaryByYear.keys(),
    ...piecesByYear.keys(),
    ...photosByYear.keys(),
  ]);

  return Array.from(years)
    .sort((a, b) => b - a)
    .map((year) => ({
      year,
      yearsAgo: target.year - year,
      date: `${String(year).padStart(4, '0')}-${target.monthDay}`,
      diary: diaryByYear.get(year) ?? null,
      pieces: piecesByYear.get(year) ?? [],
      photoCount: photosByYear.get(year) ?? 0,
    }));
};
