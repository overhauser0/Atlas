import type { Asset } from '../../ui/AssetGrid';
import {
  normalizePref,
  resolvePrefectureFromExifState,
} from '../../../utils/prefecture';
import { normalizeTimeForInput } from '@atlas/shared/date';
import { formatDateRangeChipLabel } from './sparkUtils';

export interface ImmichMatchedPerson {
  id: string;
  family_name: string;
  given_name: string | null;
  immich_person_id: string;
  photoCount: number;
}

export interface ImmichAlbumListItem {
  id: string;
  albumName: string;
  assetCount: number;
  albumThumbnailAssetId: string | null;
  startDate: string | null;
  endDate: string | null;
  updatedAt: string | null;
  shared: boolean;
}

export interface PieceImmichAlbumLink {
  id: string;
  piece_id: string;
  source: 'NOTION' | 'LOCAL';
  immich_album_id: string;
  album_name: string;
  updated_at: string;
}

export interface RankedImmichAlbum extends ImmichAlbumListItem {
  isDateMatch: boolean;
  dateDistanceDays: number | null;
}

const IMMICH_ALBUM_PATH_REGEX = /^\/albums\/([0-9a-fA-F-]{36})\/?$/;
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const ALBUM_DATE_MATCH_WINDOW_DAYS = 3;

const extractJstDateKey = (value?: string | null): string | null => {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (DATE_ONLY_REGEX.test(trimmed)) return trimmed;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) {
    const prefix = trimmed.slice(0, 10);
    return DATE_ONLY_REGEX.test(prefix) ? prefix : null;
  }
  return new Date(ms + JST_OFFSET_MS).toISOString().slice(0, 10);
};

const dateKeyToDayNumber = (dateKey: string | null): number | null => {
  if (!dateKey || !DATE_ONLY_REGEX.test(dateKey)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
};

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

/** アルバムの開始日〜終了日を一覧表示用にフォーマットする。 */
export const formatImmichAlbumDateRange = (
  startDate?: string | null,
  endDate?: string | null,
): string => {
  const startKey = extractJstDateKey(startDate);
  const endKey = extractJstDateKey(endDate);
  if (!startKey && !endKey) return '';
  const from = startKey ?? endKey!;
  const to = endKey ?? startKey!;
  const formatSlash = (key: string) => key.replace(/-/g, '/');
  if (from === to) return formatSlash(from);
  if (from.slice(0, 4) === to.slice(0, 4)) {
    return `${formatSlash(from)}〜${to.slice(5).replace(/-/g, '/')}`;
  }
  return `${formatSlash(from)}〜${formatSlash(to)}`;
};

/**
 * 既存 Immich アルバム一覧を名前検索し、Piece の期間と重なる（または ±3 日以内の）
 * アルバムを優先表示するように並べ替える。
 */
export const rankAndFilterImmichAlbums = (
  albums: ImmichAlbumListItem[],
  query: string,
  pieceStartDate?: string | null,
  pieceEndDate?: string | null,
): RankedImmichAlbum[] => {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const pieceStartDay = dateKeyToDayNumber(extractJstDateKey(pieceStartDate));
  const rawPieceEndDay = dateKeyToDayNumber(extractJstDateKey(pieceEndDate));
  const pieceEndDay =
    pieceStartDay !== null
      ? Math.max(pieceStartDay, rawPieceEndDay ?? pieceStartDay)
      : null;

  const ranked: RankedImmichAlbum[] = [];

  for (const album of albums) {
    if (tokens.length > 0) {
      const normalizedName = album.albumName.toLowerCase();
      if (!tokens.every((token) => normalizedName.includes(token))) {
        continue;
      }
    }

    let dateDistanceDays: number | null = null;
    if (pieceStartDay !== null && pieceEndDay !== null) {
      const albumStartDay = dateKeyToDayNumber(
        extractJstDateKey(album.startDate),
      );
      const rawAlbumEndDay = dateKeyToDayNumber(
        extractJstDateKey(album.endDate),
      );
      const effectiveStart = albumStartDay ?? rawAlbumEndDay;
      const effectiveEnd =
        effectiveStart !== null
          ? Math.max(effectiveStart, rawAlbumEndDay ?? effectiveStart)
          : null;

      if (effectiveStart !== null && effectiveEnd !== null) {
        if (effectiveEnd < pieceStartDay) {
          dateDistanceDays = pieceStartDay - effectiveEnd;
        } else if (effectiveStart > pieceEndDay) {
          dateDistanceDays = effectiveStart - pieceEndDay;
        } else {
          dateDistanceDays = 0;
        }
      }
    }

    const isDateMatch =
      dateDistanceDays !== null &&
      dateDistanceDays <= ALBUM_DATE_MATCH_WINDOW_DAYS;

    ranked.push({
      ...album,
      isDateMatch,
      dateDistanceDays,
    });
  }

  return ranked.sort((a, b) => {
    if (a.isDateMatch !== b.isDateMatch) {
      return a.isDateMatch ? -1 : 1;
    }
    if (
      a.isDateMatch &&
      b.isDateMatch &&
      a.dateDistanceDays !== null &&
      b.dateDistanceDays !== null &&
      a.dateDistanceDays !== b.dateDistanceDays
    ) {
      return a.dateDistanceDays - b.dateDistanceDays;
    }
    const aRecency = a.startDate ?? a.updatedAt ?? '';
    const bRecency = b.startDate ?? b.updatedAt ?? '';
    const recencyDiff = bRecency.localeCompare(aRecency);
    if (recencyDiff !== 0) return recencyDiff;
    return a.albumName.localeCompare(b.albumName, 'ja');
  });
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
