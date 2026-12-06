// src/models/immich.model.ts

import { z } from 'zod';
import { ColumnType, Generated } from 'kysely';

// ==========================================
// 1. Zod Schemas (APIバリデーション用)
// ==========================================

// ストレージ情報のスキーマ
export const ImmichStorageSchema = z.object({
  usedBytes: z.number(),
  usedGb: z.number(),
});

export const ImmichItemCountSchema = z.object({
  name: z.string(),
  count: z.number(),
});

// Immichの統計データ本体のスキーマ（JSONBとしてDBに保存される中身）
export const ImmichStatsDataSchema = z.object({
  total: z.number(),
  images: z.number(),
  videos: z.number(),
  storage: ImmichStorageSchema,
  topMakes: z.array(ImmichItemCountSchema),
  topModels: z.array(ImmichItemCountSchema),
  topLenses: z.array(ImmichItemCountSchema),
  topFocalLengths: z.array(ImmichItemCountSchema),
  topStates: z.array(ImmichItemCountSchema),
  dailyCounts: z.record(z.string(), z.number()).optional(),
  syncedAt: z.string().optional(),
});

// キャッシュレコードのスキーマ
export const ImmichCacheSchema = z.object({
  id: z.number().optional(),
  key: z.string().min(1),
  data: ImmichStatsDataSchema,
  updated_at: z.date().optional(),
});

// 検索リクエストのスキーマ
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_KEY_REGEX = /^\d{2}:\d{2}(:\d{2})?$/;

export const ImmichSearchRequestSchema = z
  .object({
    date: z.string().regex(DATE_KEY_REGEX, 'Invalid date format').optional(),
    startDate: z
      .string()
      .regex(DATE_KEY_REGEX, 'Invalid startDate format')
      .optional(),
    endDate: z
      .string()
      .regex(DATE_KEY_REGEX, 'Invalid endDate format')
      .optional(),
    startTime: z
      .string()
      .regex(TIME_KEY_REGEX, 'Invalid startTime format')
      .optional(),
    endTime: z
      .string()
      .regex(TIME_KEY_REGEX, 'Invalid endTime format')
      .optional(),
    personId: z.string().min(1).optional(),
    albumId: z.string().trim().min(1).optional(),
    withPeople: z.boolean().optional(),
  })
  .refine(
    (data) => !data.startDate || !data.endDate || data.endDate >= data.startDate,
    {
      message: 'endDate must be on or after startDate',
      path: ['endDate'],
    },
  );

// Immichアルバム作成リクエストのスキーマ
export const CreateImmichAlbumSchema = z.object({
  albumName: z.string().trim().min(1, 'albumName is required').max(200),
  description: z.string().max(1000).optional(),
  assetIds: z
    .array(z.string().trim().min(1))
    .min(1, 'At least one assetId is required'),
});

// Immichアルバムへアセット追加リクエストのスキーマ
export const AddImmichAlbumAssetsSchema = z.object({
  assetIds: z
    .array(z.string().trim().min(1))
    .min(1, 'At least one assetId is required'),
});

// Piece ↔ Immichアルバム紐づけリクエストのスキーマ
export const PieceSourceSchema = z.enum(['NOTION', 'LOCAL']);

export const LinkPieceImmichAlbumSchema = z.object({
  source: PieceSourceSchema,
  immich_album_id: z.string().trim().min(1, 'immich_album_id is required').max(255),
  album_name: z.string().trim().max(300).optional().default(''),
});

// 未割り当て人物一覧クエリのスキーマ
export const ImmichUnnamedPeopleQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  size: z.coerce.number().int().min(1).max(200).default(48),
});

// Immich人物非表示リクエストのスキーマ
export const HideImmichPeopleSchema = z.object({
  personIds: z
    .array(z.string().trim().min(1))
    .min(1, 'At least one personId is required'),
});

// Immich人物マージリクエストのスキーマ
export const MergeImmichPeopleSchema = z.object({
  targetPersonId: z.string().trim().min(1, 'targetPersonId is required'),
  sourcePersonIds: z
    .array(z.string().trim().min(1))
    .min(1, 'At least one sourcePersonId is required'),
});

// ==========================================
// 2. TypeScript Types (アプリ内で使い回す基本型)
// ==========================================

export type ImmichStorage = z.infer<typeof ImmichStorageSchema>;
export type ImmichStatsData = z.infer<typeof ImmichStatsDataSchema>;
export type ImmichCache = z.infer<typeof ImmichCacheSchema>;
export type ImmichSearchRequest = z.infer<typeof ImmichSearchRequestSchema>;
export type CreateImmichAlbumInput = z.infer<typeof CreateImmichAlbumSchema>;
export type AddImmichAlbumAssetsInput = z.infer<
  typeof AddImmichAlbumAssetsSchema
>;
export type PieceSource = z.infer<typeof PieceSourceSchema>;
export type LinkPieceImmichAlbumInput = z.infer<
  typeof LinkPieceImmichAlbumSchema
>;
export type ImmichUnnamedPeopleQuery = z.infer<
  typeof ImmichUnnamedPeopleQuerySchema
>;
export type HideImmichPeopleInput = z.infer<typeof HideImmichPeopleSchema>;
export type MergeImmichPeopleInput = z.infer<typeof MergeImmichPeopleSchema>;

export interface ImmichMatchedPerson {
  id: string;
  family_name: string;
  given_name: string | null;
  immich_person_id: string;
  photoCount: number;
}

export interface ImmichUnnamedPerson {
  id: string;
  thumbnailPath?: string | null;
  isHidden: boolean;
}

export interface ImmichUnnamedPeoplePage {
  people: ImmichUnnamedPerson[];
  page: number;
  size: number;
  hasNextPage: boolean;
}

export interface ImmichSimilarAtlasPerson {
  id: string;
  family_name: string;
  given_name: string | null;
  immich_person_id: string;
  rank: number;
}

export interface ImmichHidePeopleResult {
  hiddenIds: string[];
  failedIds: string[];
}

export interface ImmichMergePeopleResult {
  targetPersonId: string;
  mergedIds: string[];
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
  source: PieceSource;
  immich_album_id: string;
  album_name: string;
  updated_at: Date;
}

export interface ImmichAlbumSummary {
  id: string;
  albumName: string;
  assetCount: number;
}

export interface ImmichAlbumSyncResult {
  albumId: string;
  added: number;
  duplicates: number;
  failed: number;
}

// ==========================================
// 3. Database Table Interfaces (Kysely用)
// ==========================================

export interface ImmichCacheTable {
  id: Generated<number>;
  key: string;
  data: ColumnType<ImmichStatsData | string, string, string>; // PostgreSQLの JSONB カラム用（中身は ImmichStatsData）
  updated_at: Generated<Date>;
}

export interface PieceImmichAlbumsTable {
  id: Generated<string>;
  notion_piece_id: string | null;
  local_piece_id: string | null;
  immich_album_id: string;
  album_name: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}
