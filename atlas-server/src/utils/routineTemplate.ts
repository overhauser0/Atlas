import { expandDateTemplate } from '@atlas/shared/date';

/**
 * Routine のタイトル・メモ・URL 内の日付プレースホルダ（例: { yymm }, { yyyy }, { mm }, { dd }, { ww }, { w }）を
 * 生成対象日（UTC 年月日として保持された JST 日付）ベースで置換する。
 * 未対応のプレースホルダ（例: { foo }）はそのまま残す。
 */
export const expandRoutineDateTemplate = (
  template: string,
  utcDate: Date,
): string =>
  expandDateTemplate(template, {
    year: utcDate.getUTCFullYear(),
    month: utcDate.getUTCMonth() + 1,
    day: utcDate.getUTCDate(),
  });
