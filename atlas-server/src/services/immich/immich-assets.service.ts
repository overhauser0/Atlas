// atlas-server/src/services/immich/immich-assets.service.ts

import type { ImmichSearchRequest } from '../../models/immich.model';
import {
  extractImmichAssets,
  forEachMyImmichAssetPage,
  getMyImmichUser,
  immichFetch,
  ImmichServiceError,
  type ImmichAsset,
  type ImmichSearchResponse,
} from './immich.client';

interface ImmichSearchMetadataBody {
  withExif: boolean;
  withPeople?: boolean;
  size: number;
  takenAfter?: string;
  takenBefore?: string;
  personIds?: string[];
  albumIds?: string[];
}

interface MissingDateAsset {
  id: string;
  originalFileName?: string;
  fileCreatedAt?: string;
  thumbhash?: string | null;
}

export interface SearchAssetResult {
  id: string;
  thumbhash?: string | null;
  originalFileName?: string;
  localDateTime?: string;
  exif: {
    make?: string | null;
    model?: string | null;
    focalLength?: number | string | null;
    state?: string | null;
    city?: string | null;
  } | null;
  people?: { id: string; name: string }[];
}

/** 撮影日時が欠損しているアセットを取得する。 */
export async function getMissingDateAssets(): Promise<MissingDateAsset[]> {
  const me = await getMyImmichUser();
  const myUserId = me.id;
  const missingAssets: MissingDateAsset[] = [];

  await forEachMyImmichAssetPage(myUserId, { maxPages: 20 }, (items) => {
    for (const asset of items) {
      if (asset.ownerId !== myUserId) continue;

      if (!asset.exifInfo?.dateTimeOriginal) {
        missingAssets.push({
          id: asset.id,
          originalFileName: asset.originalFileName,
          fileCreatedAt: asset.fileCreatedAt,
          thumbhash: asset.thumbhash,
        });
      }
    }
  });

  return missingAssets;
}

/** 複数アセットの撮影日時を一括更新する。 */
export async function updateAssetsDate(
  updates: { id: string; dateTimeOriginal: string }[],
) {
  const results = { success: 0, failed: 0, errors: [] as string[] };
  const concurrency = 10;

  for (let i = 0; i < updates.length; i += concurrency) {
    const chunk = updates.slice(i, i + concurrency);
    await Promise.all(
      chunk.map(async (update) => {
        try {
          const res = await immichFetch(
            `/assets/${encodeURIComponent(update.id)}`,
            {
              method: 'PUT',
              body: { dateTimeOriginal: update.dateTimeOriginal },
            },
          );

          if (res.ok) {
            results.success++;
          } else {
            results.failed++;
            results.errors.push(`Failed to update ${update.id}`);
          }
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err);
          results.failed++;
          results.errors.push(`Error updating ${update.id}: ${message}`);
        }
      }),
    );
  }

  return results;
}

const normalizeTimeSegment = (
  time: string | undefined,
  fallback: 'start' | 'end',
): string => {
  if (!time) return fallback === 'start' ? '00:00:00' : '23:59:59';
  const trimmed = time.trim();
  if (/^\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed}:${fallback === 'start' ? '00' : '59'}`;
  }
  if (/^\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback === 'start' ? '00:00:00' : '23:59:59';
};

/** 検索フィルターから JST 基準の takenAfter / takenBefore を組み立てる。 */
export function buildSearchDateRange(
  filters: Pick<
    ImmichSearchRequest,
    'date' | 'startDate' | 'endDate' | 'startTime' | 'endTime'
  >,
): { takenAfter: string; takenBefore: string } | null {
  const startDateKey = filters.startDate || filters.date;
  if (!startDateKey) return null;

  const endDateKey = filters.startDate
    ? filters.endDate || filters.startDate
    : startDateKey;

  if (endDateKey < startDateKey) {
    throw new ImmichServiceError(
      400,
      'endDate must be on or after startDate.',
    );
  }

  const startClock = filters.startDate
    ? normalizeTimeSegment(filters.startTime, 'start')
    : '00:00:00';
  const endClock = filters.startDate
    ? normalizeTimeSegment(filters.endTime, 'end')
    : '23:59:59';

  const start = new Date(`${startDateKey}T${startClock}+09:00`);
  const end = new Date(`${endDateKey}T${endClock}+09:00`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new ImmichServiceError(400, 'Invalid date or time range.');
  }
  if (end.getTime() < start.getTime()) {
    throw new ImmichServiceError(
      400,
      'End date/time must be on or after start date/time.',
    );
  }

  return {
    takenAfter: start.toISOString(),
    takenBefore: end.toISOString(),
  };
}

const mapImmichAsset = (
  asset: ImmichAsset,
  includePeople: boolean,
): SearchAssetResult => {
  const base: SearchAssetResult = {
    id: asset.id,
    thumbhash: asset.thumbhash,
    originalFileName: asset.originalFileName,
    localDateTime: asset.localDateTime,
    exif: asset.exifInfo
      ? {
          make: asset.exifInfo.make,
          model: asset.exifInfo.model,
          focalLength: asset.exifInfo.focalLength,
          state: asset.exifInfo.state ?? null,
          city: asset.exifInfo.city ?? null,
        }
      : null,
  };

  if (includePeople) {
    const uniquePeople = new Map<string, string>();
    if (Array.isArray(asset.people)) {
      for (const person of asset.people) {
        if (person && typeof person.id === 'string' && person.id) {
          uniquePeople.set(person.id, (person.name ?? '').trim());
        }
      }
    }
    base.people = Array.from(uniquePeople.entries()).map(([id, name]) => ({
      id,
      name,
    }));
  }

  return base;
};

/** 条件に一致する自分のアセット（または指定アルバム内のアセット）を検索する。 */
export async function searchMyAssets(
  filters: ImmichSearchRequest,
): Promise<SearchAssetResult[]> {
  const isAlbumQuery = Boolean(filters.albumId);
  const myUserId = isAlbumQuery ? null : (await getMyImmichUser()).id;

  const reqBody: ImmichSearchMetadataBody = {
    withExif: true,
    size: 1000,
  };

  if (filters.withPeople) {
    reqBody.withPeople = true;
  }

  const dateRange = buildSearchDateRange(filters);
  if (dateRange) {
    reqBody.takenAfter = dateRange.takenAfter;
    reqBody.takenBefore = dateRange.takenBefore;
  }

  if (filters.personId) {
    reqBody.personIds = [filters.personId];
  }

  if (filters.albumId) {
    reqBody.albumIds = [filters.albumId];
  }

  const res = await immichFetch('/search/metadata', {
    method: 'POST',
    body: reqBody,
  });

  if (!res.ok) {
    throw new ImmichServiceError(502, `Immich search failed (${res.status})`);
  }
  const json = (await res.json()) as ImmichSearchResponse;
  let items = extractImmichAssets(json);

  // 旧 Immich バージョンで /search/metadata の albumIds が空を返す場合のみ GET /albums/:id へフォールバック
  if (isAlbumQuery && items.length === 0 && filters.albumId) {
    const albumRes = await immichFetch(
      `/albums/${encodeURIComponent(filters.albumId)}`,
    );
    if (albumRes.ok) {
      const albumJson = (await albumRes.json().catch(() => null)) as {
        assets?: ImmichAsset[];
      } | null;
      if (Array.isArray(albumJson?.assets)) {
        items = albumJson.assets;
      }
    }
  }

  const filtered = isAlbumQuery
    ? items
    : items.filter((asset) => asset.ownerId === myUserId);

  return filtered.map((asset) =>
    mapImmichAsset(asset, Boolean(filters.withPeople)),
  );
}

/** Immichからサムネイルを取得する。 */
export async function getThumbnailProxy(id: string) {
  return immichFetch(
    `/assets/${encodeURIComponent(id)}/thumbnail?size=thumbnail`,
    { acceptJson: false },
  );
}
