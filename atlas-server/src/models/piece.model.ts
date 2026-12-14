// src/models/piece.models.ts

import { z } from 'zod';
import { ColumnType, Generated } from 'kysely';
import {
  PIECE_NOTE_MAX_LENGTH,
  PIECE_SOURCES,
  PIECE_STATUSES,
  type PieceSource,
  type PieceStatus,
} from '@atlas/shared/domain';

export { PIECE_NOTE_MAX_LENGTH, PIECE_SOURCES, PIECE_STATUSES };
export type { PieceSource, PieceStatus };

export const PieceStatusSchema = z.enum(PIECE_STATUSES);
export const PieceSourceSchema = z.enum(PIECE_SOURCES);

// ==========================================
// 1. Zod Schemas (APIバリデーション用)
// ==========================================
const pieceDateSchema = z.preprocess(
  (value) => {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      const year = value.getFullYear();
      const month = String(value.getMonth() + 1).padStart(2, '0');
      const day = String(value.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
    return value;
  },
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
);

// 基本となるPieceスキーマ
export const PieceSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1, 'タイトルは必須です'),
  note: z
    .string()
    .max(
      PIECE_NOTE_MAX_LENGTH,
      `メモは${PIECE_NOTE_MAX_LENGTH}文字以内で入力してください`,
    )
    .nullable()
    .optional()
    .transform((v) => v ?? ''),
  body: z.string().optional(),
  status: PieceStatusSchema.or(z.literal(''))
    .nullable()
    .optional()
    .transform((v) => (!v ? 'INBOX' : v)),
  source: PieceSourceSchema.or(z.literal(''))
    .nullable()
    .transform((v) => (!v ? 'LOCAL' : v)),
  start_date: pieceDateSchema,
  start_time: z
    .string()
    .regex(/^\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?$/)
    .nullable()
    .optional(),
  end_date: pieceDateSchema,
  end_time: z
    .string()
    .regex(/^\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?$/)
    .nullable()
    .optional(),
  area: z
    .enum(['Work', 'Life'])
    .or(z.literal(''))
    .nullable()
    .optional()
    .transform((v) => (!v ? 'Work' : v)),
  type: z
    .enum(['Task', 'Note', 'Event', 'Memo'])
    .or(z.literal('')) // 空文字列の許可
    .nullable()
    .optional()
    .transform((v) => (!v ? 'Task' : v)),
  topics: z
    .array(z.string())
    .nullable()
    .optional()
    .transform((v) => v ?? []),
  flags: z
    .array(z.string())
    .nullable()
    .optional()
    .transform((v) => v ?? []),
  fkw: z
    .array(z.string())
    .nullable()
    .optional()
    .transform((v) => v ?? []),
  prefs: z
    .array(z.string())
    .nullable()
    .optional()
    .transform((v) => v ?? []),
  url: z
    .string()
    .url('正しいURL形式で入力してください')
    .nullable()
    .optional()
    .or(z.literal(''))
    .transform((v) => v || null),
  parent_id: z.string().nullable().optional(),
  duration_minutes: z
    .number()
    .int('所要時間は整数（分）で入力してください')
    .min(0, '所要時間は0以上の整数で入力してください')
    .nullable()
    .optional(),
});

// 作成時のスキーマ（IDなどはバックエンドで生成・付与するため基本スキーマを利用）
export const CreatePieceSchema = PieceSchema;

// 更新時のスキーマ（すべてのフィールドをオプショナルにする）
export const UpdatePieceSchema = PieceSchema.partial();

// API PATCHリクエスト用スキーマ（duration_minutes の絶対値更新と増分加算を排他的に許可）
export const UpdatePieceRequestSchema = PieceSchema.omit({ id: true })
  .partial()
  .extend({
    duration_minutes_delta: z
      .number()
      .int('加算時間は整数（分）で入力してください')
      .min(1, '加算時間は1以上の整数で入力してください')
      .optional(),
  })
  .refine(
    (data) =>
      !(
        data.duration_minutes !== undefined &&
        data.duration_minutes_delta !== undefined
      ),
    {
      message:
        'duration_minutes と duration_minutes_delta は同時に指定できません',
      path: ['duration_minutes_delta'],
    },
  );

// DB用のスキーマ
export const DbPieceSchema = PieceSchema.omit({ source: true });

// Notion ブロック取得クエリ用スキーマ
export const GetPieceBlocksQuerySchema = z.object({
  depth: z.coerce.number().int().min(1).max(3).default(1),
});

// Notion 本文への段落ブロック追記用スキーマ
export const AppendPieceParagraphSchema = z.object({
  timestamp: z.string().trim().max(40).optional(),
  content: z.string().trim().min(1, 'content is required'),
});

export const AppendPieceBlocksSchema = z.union([
  z.object({
    paragraphs: z
      .array(AppendPieceParagraphSchema)
      .min(1, 'paragraphs must contain at least one item')
      .max(100, 'paragraphs must contain at most 100 items'),
  }),
  z.object({
    markdown: z
      .string()
      .refine((v) => v.trim().length > 0, 'markdown is required'),
  }),
]);

export const AppendPieceBodySchema = AppendPieceBlocksSchema;

// ==========================================
// 2. TypeScript Types (アプリ内で使い回す基本型)
// ==========================================

export type Piece = z.infer<typeof PieceSchema>;
export type DbPiece = z.infer<typeof DbPieceSchema>;
export type CreatePieceInput = z.infer<typeof CreatePieceSchema>;
export type UpdatePieceInput = z.infer<typeof UpdatePieceSchema>;
export type UpdatePieceRequestInput = z.infer<typeof UpdatePieceRequestSchema>;
export type GetPieceBlocksQuery = z.infer<typeof GetPieceBlocksQuerySchema>;
export type AppendPieceParagraphInput = z.infer<
  typeof AppendPieceParagraphSchema
>;
export type AppendPieceBlocksInput = z.infer<typeof AppendPieceBlocksSchema>;
export type AppendPieceBodyInput = z.infer<typeof AppendPieceBodySchema>;

// ==========================================
// 3. Database Table Interfaces (Kysely用)
// ==========================================

export interface BasePiecesTable {
  title: string;
  note: string;
  status: string;
  area: string;
  type: string;
  topics: string[];
  flags: string[];
  fkw: string[];
  prefs: string[];
  url: string | null;
  start_date: ColumnType<
    string | null,
    string | null | undefined,
    string | null
  >;
  start_time: ColumnType<
    string | null,
    string | null | undefined,
    string | null
  >;
  end_date: ColumnType<string | null, string | null | undefined, string | null>;
  end_time: ColumnType<string | null, string | null | undefined, string | null>;
  parent_id: string | null;
  duration_minutes: ColumnType<
    number | null,
    number | null | undefined,
    number | null
  >;
}

export interface LocalPiecesTable extends BasePiecesTable {
  id: Generated<string>;
  body: ColumnType<string, string | undefined, string>;
  created_at: Generated<Date>;
}

export interface NotionPiecesCacheTable extends BasePiecesTable {
  id: string; // NotionのIDを指定するためGenerated不要
  last_edited_time: Date;
  synced_at: Generated<Date>;
}
