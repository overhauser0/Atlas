export const DEFAULT_MIN_YEAR = 1970;
export const DEFAULT_FUTURE_YEAR_OFFSET = 10;

export const MONTH_LABELS = [
  '1月',
  '2月',
  '3月',
  '4月',
  '5月',
  '6月',
  '7月',
  '8月',
  '9月',
  '10月',
  '11月',
  '12月',
] as const;

/**
 * 年セレクタ用の選択肢を降順（新しい年が上）で生成する。
 * selectedYear や draftYear が通常範囲外でも必ず含まれるように範囲を拡張する。
 */
export const buildYearOptions = (
  currentYear: number,
  selectedYear: number,
  draftYear: number = selectedYear,
  minYear: number = DEFAULT_MIN_YEAR,
  futureOffset: number = DEFAULT_FUTURE_YEAR_OFFSET,
): number[] => {
  const lower = Math.min(minYear, selectedYear, draftYear);
  const upper = Math.max(currentYear + futureOffset, selectedYear, draftYear);
  const years: number[] = [];
  for (let y = upper; y >= lower; y -= 1) {
    years.push(y);
  }
  return years;
};

/**
 * 年月を月単位でオフセットした新しい (year, month) を返す（month は 0〜11）。
 */
export const shiftYearMonth = (
  year: number,
  month: number,
  offsetMonths: number,
): { year: number; month: number } => {
  const shifted = new Date(year, month + offsetMonths, 1);
  return {
    year: shifted.getFullYear(),
    month: shifted.getMonth(),
  };
};

/**
 * 選択中の日付を新しい年月に移動する（月末日を超える場合は新しい月の末日に丸める）。
 */
export const clampDateToYearMonth = (
  date: Date,
  targetYear: number,
  targetMonth: number,
): Date => {
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return new Date(targetYear, targetMonth, Math.min(date.getDate(), lastDay));
};
