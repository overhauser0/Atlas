// atlas-server/src/services/immich.service.ts

import * as immichRepository from '../repositories/immich.repository';
import * as personRepository from '../repositories/person.repository';
import type {
  CreateImmichAlbumInput,
  ImmichAlbumSummary,
  ImmichAlbumSyncResult,
  ImmichMatchedPerson,
  ImmichSearchRequest,
} from '../models/immich.model';

export class ImmichServiceError extends Error {
  constructor(
    public readonly status: 400 | 404 | 502,
    message: string,
  ) {
    super(message);
    this.name = 'ImmichServiceError';
  }
}

const getImmichConfig = () => {
  const apiUrl = process.env.IMMICH_API_URL?.trim().replace(/\/+$/, '');
  const apiKey = process.env.IMMICH_API_KEY?.trim();

  if (!apiUrl) {
    throw new Error('IMMICH_API_URL is not configured');
  }
  if (!apiKey) {
    throw new Error('IMMICH_API_KEY is not configured');
  }

  return { apiUrl, apiKey };
};

/** Atlas側の人物情報をImmichへ反映する。Immichからの取得は行わない。 */
export async function updateImmichPerson(
  personId: string,
  person: { name: string; birthday: string | null },
) {
  const { apiUrl, apiKey } = getImmichConfig();

  const response = await fetch(
    `${apiUrl}/people/${encodeURIComponent(personId)}`,
    {
      method: 'PATCH',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        name: person.name,
        birthDate: person.birthday,
      }),
    },
  );

  if (!response.ok) {
    throw new Error(`Immich person update failed (${response.status})`);
  }

  return { personId, name: person.name, birthday: person.birthday };
}

export async function searchImmichPeopleByName(searchTerm: string) {
  const { apiUrl, apiKey } = getImmichConfig();

  const response = await fetch(`${apiUrl}/people`, {
    headers: { 'x-api-key': apiKey, Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Immich people request failed (${response.status})`);
  }

  const payload: unknown = await response.json();
  const people = Array.isArray(payload)
    ? payload
    : typeof payload === 'object' &&
        payload !== null &&
        'people' in payload &&
        Array.isArray(payload.people)
      ? payload.people
      : null;
  if (!people) {
    throw new Error('Immich people response has an invalid format');
  }

  return people.flatMap((person: unknown) => {
    if (typeof person !== 'object' || person === null || !('name' in person)) {
      throw new Error('Immich person response has an invalid format');
    }

    const id = 'id' in person ? person.id : undefined;
    const name = person.name;
    const birthDate = 'birthDate' in person ? person.birthDate : undefined;
    if (
      typeof id !== 'string' ||
      typeof name !== 'string' ||
      (birthDate != null && typeof birthDate !== 'string')
    ) {
      throw new Error('Immich person response has an invalid format');
    }

    const fullName = name.trim();
    if (fullName !== searchTerm) return [];

    const [family_name, ...givenNameParts] = fullName.split(/\s+/);
    if (!family_name) return [];

    return [{
      family_name,
      given_name: givenNameParts.join(' ') || null,
      birthday: birthDate ?? null,
      immich_person_id: id,
    }];
  });
}

type Separator = 'slash' | 'hyphen' | 'none';

const getDateFullString = (
  date: Date | string | null | undefined,
  separator: Separator = 'slash',
): string => {
  if (!date) return '';

  try {
    const d = typeof date === 'string' ? new Date(date) : date;

    if (isNaN(d.getTime())) {
      return '';
    }

    const baseDateString = new Intl.DateTimeFormat('ja-JP', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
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
  } catch (error) {
    return '';
  }
};

interface ImmichUser {
  id: string;
}

interface ImmichUserUsage {
  userId?: string;
  photos?: number;
  videos?: number;
  usage?: number;
  usagePhotos?: number;
  usageVideos?: number;
}

interface ImmichStatsResponse {
  photos?: number;
  videos?: number;
  usage?: number;
  usageByUser?: ImmichUserUsage[];
}

interface ImmichExifInfo {
  dateTimeOriginal?: string | null;
  make?: string | null;
  model?: string | null;
  lensModel?: string | null;
  focalLength?: number | string | null;
  state?: string | null;
  city?: string | null;
}

interface ImmichAssetPerson {
  id: string;
  name?: string | null;
}

interface ImmichAsset {
  id: string;
  ownerId?: string;
  originalFileName?: string;
  fileCreatedAt?: string;
  localDateTime?: string;
  thumbhash?: string | null;
  exifInfo?: ImmichExifInfo | null;
  people?: ImmichAssetPerson[] | null;
}

type ImmichSearchResponse =
  | ImmichAsset[]
  | {
      assets?: { items?: ImmichAsset[] };
      items?: ImmichAsset[];
    };

interface ImmichSearchMetadataBody {
  withExif: boolean;
  withPeople?: boolean;
  size: number;
  takenAfter?: string;
  takenBefore?: string;
  personIds?: string[];
}

interface MissingDateAsset {
  id: string;
  originalFileName?: string;
  fileCreatedAt?: string;
  thumbhash?: string | null;
}

const extractImmichAssets = (json: ImmichSearchResponse): ImmichAsset[] => {
  if (Array.isArray(json)) return json;
  if (Array.isArray(json?.assets?.items)) return json.assets.items;
  if (Array.isArray(json?.items)) return json.items;
  return [];
};

/** Immich APIから現在ユーザーを取得する。 */
async function getMyUserId(): Promise<ImmichUser> {
  const { apiUrl, apiKey } = getImmichConfig();
  const meRes = await fetch(`${apiUrl}/users/me`, {
    headers: { 'x-api-key': apiKey, Accept: 'application/json' },
  });
  if (!meRes.ok) throw new Error('Failed to fetch user');
  return (await meRes.json()) as ImmichUser;
}

/** Immichから統計を取得し、キャッシュを更新する。 */
export async function syncImmichStatsCache() {
  try {
    const { apiUrl, apiKey } = getImmichConfig();

    // 1. 自分のユーザー情報を取得
    const me = await getMyUserId();
    const myUserId = me.id;

    // 2. 基本統計の取得 (/server/statistics)
    const statsRes = await fetch(`${apiUrl}/server/statistics`, {
      method: 'GET',
      headers: { 'x-api-key': apiKey, Accept: 'application/json' },
    });
    if (!statsRes.ok) throw new Error('Failed to fetch Immich statistics');
    const rawStats = (await statsRes.json()) as ImmichStatsResponse;

    // 自分のユーザーの統計データ（usageByUser から抽出）
    const myUserStats: ImmichUserUsage = rawStats.usageByUser?.find(
      (u) => u.userId === myUserId,
    ) || {
      photos: rawStats.photos || 0,
      videos: rawStats.videos || 0,
      usage: rawStats.usage || 0,
    };

    // 3. 自分自身のアセットだけをページネーション取得 (ownerId を指定)
    const makeCounts: Record<string, number> = {};
    const modelCounts: Record<string, number> = {};
    const lensCounts: Record<string, number> = {};
    const focalLengthCounts: Record<string, number> = {};
    const stateCounts: Record<string, number> = {};
    const dailyCounts: Record<string, number> = {};

    let page = 1;
    const pageSize = 1000;
    const maxPages = 50;

    while (page <= maxPages) {
      const searchRes = await fetch(`${apiUrl}/search/metadata`, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          withExif: true,
          ownerId: myUserId,
          page: page,
          size: pageSize,
        }),
      });

      if (!searchRes.ok) break;

      const json = (await searchRes.json()) as ImmichSearchResponse;
      const items = extractImmichAssets(json);

      if (items.length === 0) break;

      // EXIF & 撮影日解析
      for (const asset of items) {
        if (asset.ownerId && asset.ownerId !== myUserId) continue;

        // --- 撮影日 (草用) ---
        const dateStr =
          asset.exifInfo?.dateTimeOriginal ||
          asset.fileCreatedAt ||
          asset.localDateTime;
        if (dateStr) {
          const formattedDate = getDateFullString(dateStr, 'hyphen');
          dailyCounts[formattedDate] = (dailyCounts[formattedDate] || 0) + 1;
        }

        const exif = asset.exifInfo;
        if (!exif) continue;

        // --- Make (メーカー) ---
        if (exif.make) {
          const makeName = exif.make.trim();
          makeCounts[makeName] = (makeCounts[makeName] || 0) + 1;
        }

        // --- Model (機種名) ---
        if (exif.model) {
          const modelName = exif.model.trim();
          modelCounts[modelName] = (modelCounts[modelName] || 0) + 1;
        }

        // --- Lens ---
        if (exif.lensModel) {
          lensCounts[exif.lensModel] = (lensCounts[exif.lensModel] || 0) + 1;
        }

        // --- Focal Length ---
        if (exif.focalLength) {
          const fl = `${Math.round(Number(exif.focalLength))}mm`;
          focalLengthCounts[fl] = (focalLengthCounts[fl] || 0) + 1;
        }

        // --- State (都道府県・州) ---
        if (exif.state) {
          const stateName = exif.state.trim();
          stateCounts[stateName] = (stateCounts[stateName] || 0) + 1;
        }
      }

      if (items.length < pageSize) break;
      page++;
    }

    const formatTop10 = (obj: Record<string, number>) => {
      return Object.entries(obj)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([name, count]) => ({ name, count }));
    };

    const usedBytes =
      (myUserStats.usagePhotos ?? 0) + (myUserStats.usageVideos ?? 0) ||
      myUserStats.usage ||
      0;

    const formattedData = {
      total: (myUserStats.photos || 0) + (myUserStats.videos || 0),
      images: myUserStats.photos || 0,
      videos: myUserStats.videos || 0,
      storage: {
        usedBytes,
        usedGb: Number((usedBytes / (1024 * 1024 * 1024)).toFixed(1)),
      },
      topMakes: formatTop10(makeCounts),
      topModels: formatTop10(modelCounts),
      topLenses: formatTop10(lensCounts),
      topFocalLengths: formatTop10(focalLengthCounts),
      topStates: formatTop10(stateCounts),
      dailyCounts,
      syncedAt: new Date().toISOString(),
    };

    await immichRepository.upsertImmichCacheToDb('stats', formattedData);
    return formattedData;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('❌ Sync Immich Stats Error:', message);
    throw new Error('Failed to communicate with Immich API');
  }
}

/** キャッシュ済みのImmich統計を取得する。 */
export async function getImmichStatsFromCache(options?: {
  cacheOnly?: boolean;
}) {
  const cached = await immichRepository.getImmichCacheFromDb('stats');

  if (!cached) {
    if (options?.cacheOnly) {
      return null;
    }
    return await syncImmichStatsCache();
  }

  return typeof cached.data === 'string'
    ? JSON.parse(cached.data)
    : cached.data;
}

/** 撮影日時が欠損しているアセットを取得する。 */
export async function getMissingDateAssets(): Promise<MissingDateAsset[]> {
  const { apiUrl, apiKey } = getImmichConfig();
  const me = await getMyUserId();
  const myUserId = me.id;

  let page = 1;
  const pageSize = 1000;
  const maxPages = 20; // 検索範囲
  const missingAssets: MissingDateAsset[] = [];

  while (page <= maxPages) {
    const searchRes = await fetch(`${apiUrl}/search/metadata`, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        withExif: true,
        ownerId: myUserId,
        page: page,
        size: pageSize,
      }),
    });

    if (!searchRes.ok) break;
    const json = (await searchRes.json()) as ImmichSearchResponse;
    const items = extractImmichAssets(json);

    if (items.length === 0) break;

    for (const asset of items) {
      if (asset.ownerId !== myUserId) continue;

      // 日付が欠損しているかどうかの判定（今回は dateTimeOriginal が無いもの）
      if (!asset.exifInfo?.dateTimeOriginal) {
        missingAssets.push({
          id: asset.id,
          originalFileName: asset.originalFileName,
          fileCreatedAt: asset.fileCreatedAt,
          thumbhash: asset.thumbhash, // UI表示用
        });
      }
    }

    if (items.length < pageSize) break;
    page++;
  }

  return missingAssets;
}

/** 複数アセットの撮影日時を一括更新する。 */
export async function updateAssetsDate(
  updates: { id: string; dateTimeOriginal: string }[],
) {
  const { apiUrl, apiKey } = getImmichConfig();
  const results = { success: 0, failed: 0, errors: [] as string[] };

  // Immich の PUT /assets/{id} を各アセットに対して実行
  // ※負荷を考慮し、少数の場合は Promise.all、多数の場合はチャンク処理が推奨
  await Promise.all(
    updates.map(async (update) => {
      try {
        const res = await fetch(`${apiUrl}/assets/${encodeURIComponent(update.id)}`, {
          method: 'PUT',
          headers: {
            'x-api-key': apiKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            dateTimeOriginal: update.dateTimeOriginal,
          }),
        });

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

/** 条件に一致する自分のアセットを検索する。 */
export async function searchMyAssets(
  filters: ImmichSearchRequest,
): Promise<SearchAssetResult[]> {
  const { apiUrl, apiKey } = getImmichConfig();
  const me = await getMyUserId();
  const myUserId = me.id;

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

  const res = await fetch(`${apiUrl}/search/metadata`, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(reqBody),
  });

  if (!res.ok) {
    throw new ImmichServiceError(502, `Immich search failed (${res.status})`);
  }
  const json = (await res.json()) as ImmichSearchResponse;
  const items = extractImmichAssets(json);

  // 自分のアセットのみにフィルタリングして必要なプロパティだけ整形して返す
  return items
    .filter((asset) => asset.ownerId === myUserId)
    .map((asset) => {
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

      if (filters.withPeople) {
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
    });
}

/** 検索結果アセットに含まれる Immich 人物 ID を Atlas の人物データと突合する。 */
export async function matchImmichPeopleToAtlas(
  assets: SearchAssetResult[],
): Promise<ImmichMatchedPerson[]> {
  const countsByImmichPersonId = new Map<string, number>();

  for (const asset of assets) {
    if (!asset.people || asset.people.length === 0) continue;
    const seenInAsset = new Set<string>();
    for (const person of asset.people) {
      if (!person.id || seenInAsset.has(person.id)) continue;
      seenInAsset.add(person.id);
      countsByImmichPersonId.set(
        person.id,
        (countsByImmichPersonId.get(person.id) ?? 0) + 1,
      );
    }
  }

  if (countsByImmichPersonId.size === 0) return [];

  const atlasPeople = await personRepository.getPeople();
  const matched: ImmichMatchedPerson[] = [];

  for (const person of atlasPeople) {
    if (!person.immich_person_id) continue;
    const photoCount = countsByImmichPersonId.get(person.immich_person_id);
    if (!photoCount) continue;
    matched.push({
      id: person.id,
      family_name: person.family_name,
      given_name: person.given_name,
      immich_person_id: person.immich_person_id,
      photoCount,
    });
  }

  return matched.sort(
    (a, b) =>
      b.photoCount - a.photoCount ||
      a.family_name.localeCompare(b.family_name, 'ja'),
  );
}

/** 指定したアセット群から Immich アルバムを作成する。 */
export async function createImmichAlbum(
  input: CreateImmichAlbumInput,
): Promise<ImmichAlbumSummary> {
  const { apiUrl, apiKey } = getImmichConfig();
  const uniqueAssetIds = Array.from(new Set(input.assetIds));

  const res = await fetch(`${apiUrl}/albums`, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      albumName: input.albumName,
      ...(input.description ? { description: input.description } : {}),
      assetIds: uniqueAssetIds,
    }),
  });

  if (!res.ok) {
    throw new ImmichServiceError(
      502,
      `Immich album creation failed (${res.status})`,
    );
  }

  const created = (await res.json()) as {
    id?: string;
    albumName?: string;
    assetCount?: number;
  };
  if (typeof created?.id !== 'string' || !created.id) {
    throw new ImmichServiceError(
      502,
      'Immich album response has an invalid format',
    );
  }

  return {
    id: created.id,
    albumName:
      typeof created.albumName === 'string'
        ? created.albumName
        : input.albumName,
    assetCount:
      typeof created.assetCount === 'number'
        ? created.assetCount
        : uniqueAssetIds.length,
  };
}

/** 既存の Immich アルバムにアセットを追加（同期）する。 */
export async function addAssetsToImmichAlbum(
  albumId: string,
  assetIds: string[],
): Promise<ImmichAlbumSyncResult> {
  const trimmedAlbumId = albumId.trim();
  if (!trimmedAlbumId) {
    throw new ImmichServiceError(400, 'albumId is required');
  }

  const { apiUrl, apiKey } = getImmichConfig();
  const uniqueAssetIds = Array.from(new Set(assetIds));

  const res = await fetch(
    `${apiUrl}/albums/${encodeURIComponent(trimmedAlbumId)}/assets`,
    {
      method: 'PUT',
      headers: {
        'x-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ ids: uniqueAssetIds }),
    },
  );

  if (res.status === 404) {
    throw new ImmichServiceError(404, 'Immich album not found');
  }
  if (!res.ok) {
    throw new ImmichServiceError(
      502,
      `Immich album sync failed (${res.status})`,
    );
  }

  const items = (await res.json().catch(() => [])) as Array<{
    id?: string;
    success?: boolean;
    error?: string;
  }>;

  let added = 0;
  let duplicates = 0;
  let failed = 0;

  if (Array.isArray(items)) {
    for (const item of items) {
      if (item?.success) {
        added++;
      } else if (item?.error === 'duplicate') {
        duplicates++;
      } else {
        failed++;
      }
    }
  }

  return {
    albumId: trimmedAlbumId,
    added,
    duplicates,
    failed,
  };
}

/** Immichからサムネイルを取得する。 */
export async function getThumbnailProxy(id: string) {
  const { apiUrl, apiKey } = getImmichConfig();
  return fetch(
    `${apiUrl}/assets/${encodeURIComponent(id)}/thumbnail?size=thumbnail`,
    {
      method: 'GET',
      headers: { 'x-api-key': apiKey },
    },
  );
}
