// atlas-server/src/services/immich/immich-albums.service.ts

import * as immichRepository from '../../repositories/immich.repository';
import type {
  CreateImmichAlbumInput,
  ImmichAlbumListItem,
  ImmichAlbumSummary,
  ImmichAlbumSyncResult,
  LinkPieceImmichAlbumInput,
  PieceImmichAlbumLink,
  PieceSource,
} from '../../models/immich.model';
import { immichFetch, ImmichServiceError } from './immich.client';

/** Immich 上の既存アルバム一覧を取得する。 */
export async function listImmichAlbums(): Promise<ImmichAlbumListItem[]> {
  const res = await immichFetch('/albums');

  if (!res.ok) {
    throw new ImmichServiceError(
      502,
      `Immich albums list failed (${res.status})`,
    );
  }

  const payload: unknown = await res.json();
  if (!Array.isArray(payload)) {
    throw new ImmichServiceError(
      502,
      'Immich albums response has an invalid format',
    );
  }

  return payload
    .flatMap((raw: unknown): ImmichAlbumListItem[] => {
      if (typeof raw !== 'object' || raw === null) return [];
      const item = raw as Record<string, unknown>;
      if (typeof item.id !== 'string' || !item.id) return [];
      return [
        {
          id: item.id,
          albumName:
            typeof item.albumName === 'string' && item.albumName.trim()
              ? item.albumName.trim()
              : '(無題のアルバム)',
          assetCount:
            typeof item.assetCount === 'number' ? item.assetCount : 0,
          albumThumbnailAssetId:
            typeof item.albumThumbnailAssetId === 'string'
              ? item.albumThumbnailAssetId
              : null,
          startDate: typeof item.startDate === 'string' ? item.startDate : null,
          endDate: typeof item.endDate === 'string' ? item.endDate : null,
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : null,
          shared: Boolean(item.shared),
        },
      ];
    })
    .sort((a, b) => {
      const aKey = a.startDate ?? a.updatedAt ?? '';
      const bKey = b.startDate ?? b.updatedAt ?? '';
      return bKey.localeCompare(aKey);
    });
}

/** 指定した Piece に紐づく Immich アルバム情報を取得する。 */
export async function getPieceImmichAlbum(
  pieceId: string,
  source: PieceSource,
): Promise<PieceImmichAlbumLink | null> {
  const trimmedId = pieceId.trim();
  if (!trimmedId) {
    throw new ImmichServiceError(400, 'pieceId is required');
  }
  return await immichRepository.getPieceImmichAlbum(trimmedId, source);
}

/** Piece に Immich アルバムを紐づける（既存レコードがあれば更新）。 */
export async function linkPieceImmichAlbum(
  pieceId: string,
  input: LinkPieceImmichAlbumInput,
): Promise<PieceImmichAlbumLink> {
  const trimmedId = pieceId.trim();
  if (!trimmedId) {
    throw new ImmichServiceError(400, 'pieceId is required');
  }
  try {
    return await immichRepository.upsertPieceImmichAlbum({
      pieceId: trimmedId,
      source: input.source,
      immichAlbumId: input.immich_album_id,
      albumName: input.album_name ?? '',
    });
  } catch (error: unknown) {
    const pgCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (pgCode === '23503') {
      throw new ImmichServiceError(404, 'Target piece not found');
    }
    if (pgCode === '22P02') {
      throw new ImmichServiceError(400, 'Invalid piece ID format');
    }
    throw error;
  }
}

/** Piece から Immich アルバムの紐づけを解除する。 */
export async function unlinkPieceImmichAlbum(
  pieceId: string,
  source: PieceSource,
): Promise<boolean> {
  const trimmedId = pieceId.trim();
  if (!trimmedId) {
    throw new ImmichServiceError(400, 'pieceId is required');
  }
  return await immichRepository.deletePieceImmichAlbum(trimmedId, source);
}

/** 指定したアセット群から Immich アルバムを作成する。 */
export async function createImmichAlbum(
  input: CreateImmichAlbumInput,
): Promise<ImmichAlbumSummary> {
  const uniqueAssetIds = Array.from(new Set(input.assetIds));

  const res = await immichFetch('/albums', {
    method: 'POST',
    body: {
      albumName: input.albumName,
      ...(input.description ? { description: input.description } : {}),
      assetIds: uniqueAssetIds,
    },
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

  const uniqueAssetIds = Array.from(new Set(assetIds));

  const res = await immichFetch(
    `/albums/${encodeURIComponent(trimmedAlbumId)}/assets`,
    {
      method: 'PUT',
      body: { ids: uniqueAssetIds },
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
