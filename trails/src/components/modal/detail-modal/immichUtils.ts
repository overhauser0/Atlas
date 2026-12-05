import type { Asset } from '../../ui/AssetGrid';
import {
  normalizePref,
  resolvePrefectureFromExifState,
} from '../../../utils/prefecture';
import { formatDateRangeChipLabel, normalizeTimeForInput } from './sparkUtils';

export interface ImmichMatchedPerson {
  id: string;
  family_name: string;
  given_name: string | null;
  immich_person_id: string;
  photoCount: number;
}

const IMMICH_ALBUM_PATH_REGEX = /^\/albums\/([0-9a-fA-F-]{36})\/?$/;

/**
 * URL が Immich のアルバムリンクであればアルバム ID を返す。
 * immichBaseUrl が指定されている場合はオリジン一致を検証する。
 */
export const extractImmichAlbumIdFromUrl = (
  url?: string | null,
  immichBaseUrl?: string,
): string | null => {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (immichBaseUrl) {
      const base = new URL(immichBaseUrl.trim());
      if (parsed.origin !== base.origin) return null;
    }
    const match = parsed.pathname.match(IMMICH_ALBUM_PATH_REGEX);
    return match ? match[1] : null;
  } catch {
    return null;
  }
};

/** Immich アルバム作成時のデフォルト名を生成する。 */
export const buildDefaultAlbumName = (
  title?: string | null,
  startDate?: string | null,
  endDate?: string | null,
): string => {
  const trimmedTitle = title?.trim();
  if (trimmedTitle) return trimmedTitle;

  const startKey = startDate?.slice(0, 10);
  const endKey = endDate?.slice(0, 10);
  if (startKey && endKey && endKey > startKey) {
    return `${startKey}〜${endKey}`;
  }
  if (startKey) return startKey;
  return 'Trails Album';
};

/** 写真検索対象の日時範囲チップ文字列を生成する。 */
export const buildImmichRangeLabel = (options: {
  startDate?: string | null;
  endDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
}): string => {
  const dateLabel = formatDateRangeChipLabel(
    options.startDate,
    options.endDate,
  );
  if (!dateLabel) return '';

  const startClock = normalizeTimeForInput(options.startTime);
  const endClock = normalizeTimeForInput(options.endTime);

  if (startClock && endClock) {
    return `${dateLabel} ${startClock}〜${endClock}`;
  }
  if (startClock) {
    return `${dateLabel} ${startClock}〜`;
  }
  return dateLabel;
};

/**
 * 取得したアセットの EXIF state から、まだ Piece に未設定の日本の都道府県を頻度順で返す。
 */
export const extractSuggestedPrefectures = (
  assets: Asset[],
  currentPrefs: string[],
): string[] => {
  const existing = new Set(currentPrefs.map((pref) => normalizePref(pref)));
  const counts = new Map<string, number>();

  for (const asset of assets) {
    const resolved = resolvePrefectureFromExifState(asset.exif?.state);
    if (!resolved || existing.has(resolved)) continue;
    counts.set(resolved, (counts.get(resolved) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'))
    .map(([pref]) => pref);
};

/**
 * 写真から検出された Atlas 人物のうち、まだ Piece に紐づいていない候補のみを返す。
 */
export const filterUnlinkedMatchedPeople = (
  matchedPeople: ImmichMatchedPerson[],
  linkedPeople: { id: string }[],
): ImmichMatchedPerson[] => {
  if (matchedPeople.length === 0) return [];
  const linkedIds = new Set(linkedPeople.map((person) => person.id));
  return matchedPeople.filter((person) => !linkedIds.has(person.id));
};
