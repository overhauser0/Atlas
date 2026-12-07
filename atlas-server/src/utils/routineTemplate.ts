/**
 * Routine のタイトル・メモ・URL 内の日付プレースホルダ（例: { yymm }, { yyyy }, { mm }, { dd }）を
 * 生成対象日（UTC 年月日として保持された JST 日付）ベースで置換する。
 * 未対応のプレースホルダ（例: { foo }）はそのまま残す。
 */
export const expandRoutineDateTemplate = (
  template: string,
  utcDate: Date,
): string => {
  if (!template || !template.includes('{')) return template;

  const year = utcDate.getUTCFullYear();
  const month = utcDate.getUTCMonth() + 1;
  const day = utcDate.getUTCDate();

  const yyyy = String(year);
  const yy = yyyy.slice(-2);
  const m = String(month);
  const mm = m.padStart(2, '0');
  const d = String(day);
  const dd = d.padStart(2, '0');

  const tokens: Record<string, string> = {
    yyyy,
    yy,
    mm,
    m,
    dd,
    d,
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
