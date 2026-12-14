// atlas-server/src/repositories/immich.repository.ts

import { db } from '../db/client';
import {
  ImmichStatsData,
  PieceImmichAlbumLink,
  PieceSource,
} from '../models/immich.model';

/** Immichのキャッシュを取得する。 */
export const getImmichCacheFromDb = async (key: string = 'stats') => {
  const result = await db
    .selectFrom('immich_cache')
    .select(['data', 'updated_at'])
    .where('key', '=', key)
    .executeTakeFirst();

  return result || null;
};

/** Immichの統計キャッシュを追加または更新する。 */
export const upsertImmichCacheToDb = async (
  key: string = 'stats',
  data: ImmichStatsData,
) => {
  await db
    .insertInto('immich_cache')
    .values({
      key,
      data: JSON.stringify(data),
      updated_at: new Date(),
    })
    .onConflict((oc) =>
      oc.column('key').doUpdateSet({
        data: JSON.stringify(data),
        updated_at: new Date(),
      }),
    )
    .execute();
};

const toPieceAlbumLink = (
  row: {
    id: string;
    notion_piece_id: string | null;
    local_piece_id: string | null;
    immich_album_id: string;
    album_name: string;
    updated_at: Date;
  },
  source: PieceSource,
): PieceImmichAlbumLink => ({
  id: row.id,
  piece_id: (source === 'NOTION' ? row.notion_piece_id : row.local_piece_id) ?? '',
  source,
  immich_album_id: row.immich_album_id,
  album_name: row.album_name,
  updated_at: row.updated_at,
});

/** 指定した Piece に紐づく Immich アルバムを取得する。 */
export const getPieceImmichAlbum = async (
  pieceId: string,
  source: PieceSource,
): Promise<PieceImmichAlbumLink | null> => {
  const query = db.selectFrom('piece_immich_albums').selectAll();
  const row =
    source === 'NOTION'
      ? await query.where('notion_piece_id', '=', pieceId).executeTakeFirst()
      : await query.where('local_piece_id', '=', pieceId).executeTakeFirst();

  return row ? toPieceAlbumLink(row, source) : null;
};

/** Piece と Immich アルバムの紐づけを作成または更新する。 */
export const upsertPieceImmichAlbum = async (params: {
  pieceId: string;
  source: PieceSource;
  immichAlbumId: string;
  albumName: string;
}): Promise<PieceImmichAlbumLink> => {
  const now = new Date();
  const values =
    params.source === 'NOTION'
      ? {
          notion_piece_id: params.pieceId,
          local_piece_id: null,
          immich_album_id: params.immichAlbumId,
          album_name: params.albumName,
          updated_at: now,
        }
      : {
          notion_piece_id: null,
          local_piece_id: params.pieceId,
          immich_album_id: params.immichAlbumId,
          album_name: params.albumName,
          updated_at: now,
        };

  const conflictColumn =
    params.source === 'NOTION' ? 'notion_piece_id' : 'local_piece_id';

  const row = await db
    .insertInto('piece_immich_albums')
    .values(values)
    .onConflict((oc) =>
      oc.column(conflictColumn).doUpdateSet({
        immich_album_id: params.immichAlbumId,
        album_name: params.albumName,
        updated_at: now,
      }),
    )
    .returningAll()
    .executeTakeFirstOrThrow();

  return toPieceAlbumLink(row, params.source);
};

/** Piece と Immich アルバムの紐づけを解除する。 */
export const deletePieceImmichAlbum = async (
  pieceId: string,
  source: PieceSource,
): Promise<boolean> => {
  const query = db.deleteFrom('piece_immich_albums').returning('id');
  const deleted =
    source === 'NOTION'
      ? await query.where('notion_piece_id', '=', pieceId).executeTakeFirst()
      : await query.where('local_piece_id', '=', pieceId).executeTakeFirst();

  return deleted !== undefined;
};

/** ローカル Piece に紐づく Immich アルバムを Notion Piece へ付け替える。 */
export const migrateLocalPieceAlbumToNotion = async (
  localPieceId: string,
  notionPieceId: string,
) => {
  return await db
    .updateTable('piece_immich_albums')
    .set({
      notion_piece_id: notionPieceId,
      local_piece_id: null,
      updated_at: new Date(),
    })
    .where('local_piece_id', '=', localPieceId)
    .returning('id')
    .execute();
};

/** Notion Piece に紐づく Immich アルバムをローカル Piece へ付け替える。 */
export const migrateNotionPieceAlbumToLocal = async (
  notionPieceId: string,
  localPieceId: string,
) => {
  return await db
    .updateTable('piece_immich_albums')
    .set({
      notion_piece_id: null,
      local_piece_id: localPieceId,
      updated_at: new Date(),
    })
    .where('notion_piece_id', '=', notionPieceId)
    .returning('id')
    .execute();
};
