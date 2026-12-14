// atlas-server/src/models/media.model.ts

import { z } from 'zod';
import { Generated, Insertable, Selectable } from 'kysely';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MediaCleanupSchema = z.object({
  dryRun: z.boolean().default(true),
  olderThanHours: z
    .number()
    .int()
    .min(0)
    .max(24 * 365)
    .default(24),
});

export type MediaCleanupInput = z.infer<typeof MediaCleanupSchema>;

export interface MediaAssetResponse {
  id: string;
  url: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  local_piece_id: string | null;
  created_at: Date;
}

export interface MediaAssetsTable {
  id: Generated<string>;
  storage_path: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  local_piece_id: string | null;
  created_at: Generated<Date>;
}

export type MediaAssetRow = Selectable<MediaAssetsTable>;
export type NewMediaAssetRow = Insertable<MediaAssetsTable>;
