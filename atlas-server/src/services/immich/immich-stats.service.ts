// atlas-server/src/services/immich/immich-stats.service.ts

import { getDateFullString } from '@atlas/shared/date';
import * as immichRepository from '../../repositories/immich.repository';
import {
  forEachMyImmichAssetPage,
  getMyImmichUser,
  immichFetch,
} from './immich.client';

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

const formatTop10 = (obj: Record<string, number>) =>
  Object.entries(obj)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, count]) => ({ name, count }));

/** Immichから統計を取得し、キャッシュを更新する。 */
export async function syncImmichStatsCache() {
  try {
    const me = await getMyImmichUser();
    const myUserId = me.id;

    const statsRes = await immichFetch('/server/statistics');
    if (!statsRes.ok) throw new Error('Failed to fetch Immich statistics');
    const rawStats = (await statsRes.json()) as ImmichStatsResponse;

    const myUserStats: ImmichUserUsage = rawStats.usageByUser?.find(
      (u) => u.userId === myUserId,
    ) || {
      photos: rawStats.photos || 0,
      videos: rawStats.videos || 0,
      usage: rawStats.usage || 0,
    };

    const makeCounts: Record<string, number> = {};
    const modelCounts: Record<string, number> = {};
    const lensCounts: Record<string, number> = {};
    const focalLengthCounts: Record<string, number> = {};
    const stateCounts: Record<string, number> = {};
    const dailyCounts: Record<string, number> = {};

    await forEachMyImmichAssetPage(myUserId, { maxPages: 50 }, (items) => {
      for (const asset of items) {
        if (asset.ownerId && asset.ownerId !== myUserId) continue;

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

        if (exif.make) {
          const makeName = exif.make.trim();
          makeCounts[makeName] = (makeCounts[makeName] || 0) + 1;
        }
        if (exif.model) {
          const modelName = exif.model.trim();
          modelCounts[modelName] = (modelCounts[modelName] || 0) + 1;
        }
        if (exif.lensModel) {
          lensCounts[exif.lensModel] = (lensCounts[exif.lensModel] || 0) + 1;
        }
        if (exif.focalLength) {
          const fl = `${Math.round(Number(exif.focalLength))}mm`;
          focalLengthCounts[fl] = (focalLengthCounts[fl] || 0) + 1;
        }
        if (exif.state) {
          const stateName = exif.state.trim();
          stateCounts[stateName] = (stateCounts[stateName] || 0) + 1;
        }
      }
    });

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
