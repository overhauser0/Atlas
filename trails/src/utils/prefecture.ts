export interface PrefectureCell {
  name: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
}

export const JP_PREFS: PrefectureCell[] = [
  { name: '北海道', x: 10, y: 0, w: 2, h: 2 },
  { name: '青森', x: 10, y: 2, w: 2 },
  { name: '秋田', x: 10, y: 3 },
  { name: '岩手', x: 11, y: 3 },
  { name: '山形', x: 10, y: 4 },
  { name: '宮城', x: 11, y: 4 },
  { name: '福島', x: 11, y: 5 },
  { name: '茨城', x: 11, y: 6 },
  { name: '栃木', x: 10, y: 6 },
  { name: '群馬', x: 9, y: 6 },
  { name: '埼玉', x: 10, y: 7 },
  { name: '千葉', x: 11, y: 7, h: 2 },
  { name: '東京', x: 10, y: 8 },
  { name: '神奈川', x: 10, y: 9 },
  { name: '新潟', x: 9, y: 5, w: 2, h: 1 },
  { name: '富山', x: 8, y: 5 },
  { name: '石川', x: 7, y: 4 },
  { name: '福井', x: 7, y: 5 },
  { name: '山梨', x: 9, y: 7 },
  { name: '長野', x: 8, y: 6 },
  { name: '岐阜', x: 8, y: 7 },
  { name: '静岡', x: 9, y: 8 },
  { name: '愛知', x: 8, y: 8 },
  { name: '三重', x: 7, y: 8 },
  { name: '滋賀', x: 7, y: 6, h: 2 },
  { name: '京都', x: 6, y: 6 },
  { name: '大阪', x: 6, y: 7 },
  { name: '兵庫', x: 5, y: 6, h: 2 },
  { name: '奈良', x: 6, y: 8 },
  { name: '和歌山', x: 6, y: 9, w: 2 },
  { name: '鳥取', x: 4, y: 6 },
  { name: '島根', x: 3, y: 6 },
  { name: '岡山', x: 4, y: 7 },
  { name: '広島', x: 3, y: 7 },
  { name: '山口', x: 2, y: 6, h: 2 },
  { name: '徳島', x: 4, y: 9 },
  { name: '香川', x: 4, y: 8 },
  { name: '愛媛', x: 3, y: 8 },
  { name: '高知', x: 3, y: 9 },
  { name: '福岡', x: 1, y: 7 },
  { name: '佐賀', x: 0, y: 8 },
  { name: '長崎', x: 0, y: 7 },
  { name: '熊本', x: 0, y: 9 },
  { name: '大分', x: 1, y: 8 },
  { name: '宮崎', x: 1, y: 9 },
  { name: '鹿児島', x: 0, y: 10, w: 2 },
  { name: '沖縄', x: 4, y: 3 },
];

/** 都道府県名の表記ゆれ（都・府・県）を吸収して正規化する */
export const normalizePref = (prefName: string): string => {
  let p = prefName.replace(/(府|県)$/, '');
  if (p === '東京都') p = '東京';
  if (p === '北海') p = '北海道';
  return p;
};

const CANONICAL_PREF_SET = new Set(JP_PREFS.map((cell) => cell.name));

const EN_PREF_MAP: Record<string, string> = {
  hokkaido: '北海道',
  aomori: '青森',
  akita: '秋田',
  iwate: '岩手',
  yamagata: '山形',
  miyagi: '宮城',
  fukushima: '福島',
  ibaraki: '茨城',
  tochigi: '栃木',
  gunma: '群馬',
  saitama: '埼玉',
  chiba: '千葉',
  tokyo: '東京',
  kanagawa: '神奈川',
  niigata: '新潟',
  toyama: '富山',
  ishikawa: '石川',
  fukui: '福井',
  yamanashi: '山梨',
  nagano: '長野',
  gifu: '岐阜',
  shizuoka: '静岡',
  aichi: '愛知',
  mie: '三重',
  shiga: '滋賀',
  kyoto: '京都',
  osaka: '大阪',
  hyogo: '兵庫',
  nara: '奈良',
  wakayama: '和歌山',
  tottori: '鳥取',
  shimane: '島根',
  okayama: '岡山',
  hiroshima: '広島',
  yamaguchi: '山口',
  tokushima: '徳島',
  kagawa: '香川',
  ehime: '愛媛',
  kochi: '高知',
  fukuoka: '福岡',
  saga: '佐賀',
  nagasaki: '長崎',
  kumamoto: '熊本',
  oita: '大分',
  miyazaki: '宮崎',
  kagoshima: '鹿児島',
  okinawa: '沖縄',
};

/**
 * Immich の EXIF state 文字列（日本語・英語表記ゆれ含む）を JP_PREFS の正規名へ解決する。
 * 日本の都道府県に該当しない場合は null を返す。
 */
export const resolvePrefectureFromExifState = (
  state?: string | null,
): string | null => {
  if (!state) return null;
  const trimmed = state.trim();
  if (!trimmed) return null;

  const jpNormalized = normalizePref(trimmed);
  if (CANONICAL_PREF_SET.has(jpNormalized)) {
    return jpNormalized;
  }

  const enKey = trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(prefecture|metropolis|urban prefecture)\b/g, '')
    .replace(/-(ken|fu|to)$/g, '')
    .replace(/[^a-z]/g, '');

  return EN_PREF_MAP[enKey] ?? null;
};

export interface FootprintCandidate {
  topics?: readonly string[] | null;
  status?: string | null;
  prefs?: readonly string[] | null;
}

/**
 * Footprint の集計対象となるアイテムかどうかを判定する。
 * トピックに Travel を含み、かつステータスが Done のアイテムのみ対象とする。
 */
export const isFootprintItem = (
  item: Pick<FootprintCandidate, 'topics' | 'status'>,
): boolean =>
  Boolean(item.topics?.includes('Travel')) && item.status === 'Done';

/**
 * Footprint 対象アイテム（Travel かつ Done）から都道府県ごとの件数を集計する。
 */
export const countFootprintPrefs = <T extends FootprintCandidate>(
  items: readonly T[],
): Record<string, number> => {
  const result: Record<string, number> = {};
  items.forEach((item) => {
    if (!isFootprintItem(item)) return;
    const prefsArray = item.prefs || [];
    if (Array.isArray(prefsArray)) {
      prefsArray.forEach((prefName) => {
        if (!prefName) return;
        const p = normalizePref(prefName);
        result[p] = (result[p] || 0) + 1;
      });
    }
  });
  return result;
};

/**
 * 指定された正規化済み都道府県名に紐づく Footprint 対象アイテムを抽出する。
 */
export const filterFootprintItemsByPref = <T extends FootprintCandidate>(
  items: readonly T[],
  normalizedPref: string,
): T[] =>
  items.filter((item) => {
    if (!isFootprintItem(item)) return false;
    const prefsArray = item.prefs || [];
    if (!Array.isArray(prefsArray)) return false;
    return prefsArray.some(
      (prefName) =>
        Boolean(prefName) && normalizePref(prefName) === normalizedPref,
    );
  });
