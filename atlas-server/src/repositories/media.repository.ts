// atlas-server/src/repositories/media.repository.ts

import { sql } from 'kysely';
import { db } from '../db/client';
import type { MediaAssetRow, NewMediaAssetRow } from '../models/media.model';

/** メディアメタデータを登録する。 */
export const insertMediaAsset = async (
  data: NewMediaAssetRow,
): Promise<MediaAssetRow> => {
  return await db
    .insertInto('media_assets')
    .values(data)
    .returningAll()
    .executeTakeFirstOrThrow();
};

/** ID からメディアメタデータを取得する。 */
export const getMediaAssetById = async (
  id: string,
): Promise<MediaAssetRow | undefined> => {
  return await db
    .selectFrom('media_assets')
    .selectAll()
    .where('id', '=', id)
    .executeTakeFirst();
};

/** ID 指定でメディアメタデータを削除し、削除されたレコードを返す。 */
export const deleteMediaAsset = async (
  id: string,
): Promise<MediaAssetRow | undefined> => {
  return await db
    .deleteFrom('media_assets')
    .where('id', '=', id)
    .returningAll()
    .executeTakeFirst();
};

/** 指定されたメディア群の local_piece_id を一括更新する。 */
export const attachMediaAssetsToLocalPiece = async (
  mediaIds: string[],
  localPieceId: string,
): Promise<void> => {
  if (mediaIds.length === 0) return;

  await db
    .updateTable('media_assets')
    .set({ local_piece_id: localPieceId })
    .where('id', 'in', mediaIds)
    .execute();
};

/**
 * 指定時刻より前に作成され、どの local_pieces.body からも
 * `/api/atlas/media/<id>` として参照されていない孤児メディアを取得する。
 */
export const findOrphanedMediaAssets = async (
  olderThan: Date,
): Promise<MediaAssetRow[]> => {
  return await db
    .selectFrom('media_assets')
    .selectAll()
    .where('created_at', '<', olderThan)
    .where(
      sql<boolean>`NOT EXISTS (
        SELECT 1
        FROM local_pieces lp
        WHERE lp.body LIKE ('%/api/atlas/media/' || media_assets.id::text || '%')
      )`,
    )
    .orderBy('created_at', 'asc')
    .execute();
};
