// atlas-server/src/services/media.service.ts

import crypto from 'node:crypto';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type {
  MediaAssetResponse,
  MediaAssetRow,
  MediaCleanupInput,
} from '../models/media.model';
import * as mediaRepository from '../repositories/media.repository';
import { defaultMediaStorage, type MediaStorage } from '../storage/media.storage';
import { AppError } from '../utils/app-error';
import {
  detectImageType,
  isUuid,
  sanitizeOriginalFilename,
} from '../utils/media-validation';

const DEFAULT_MAX_FILE_SIZE_MB = 10;
const DOWNLOAD_TIMEOUT_MS = 15_000;

export class MediaServiceError extends AppError {
  constructor(status: ContentfulStatusCode, message: string, code?: string) {
    super(status, message, code);
  }
}

export const buildMediaPublicUrl = (id: string): string =>
  `/api/atlas/media/${id}`;

export const getMaxMediaFileSizeBytes = (): number => {
  const raw = Number(process.env.MEDIA_MAX_FILE_SIZE_MB);
  const mb =
    Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_MAX_FILE_SIZE_MB;
  return Math.floor(mb * 1024 * 1024);
};

const toMediaAssetResponse = (row: MediaAssetRow): MediaAssetResponse => ({
  id: row.id,
  url: buildMediaPublicUrl(row.id),
  original_filename: row.original_filename,
  mime_type: row.mime_type,
  size_bytes: row.size_bytes,
  local_piece_id: row.local_piece_id,
  created_at: row.created_at,
});

const buildStoragePath = (id: string, extension: string, now = new Date()): string => {
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${yyyy}/${mm}/${id}.${extension}`;
};

export interface SaveMediaBufferInput {
  buffer: Buffer;
  originalFilename?: string;
  localPieceId?: string | null;
}

/** 検証済みの画像バッファをストレージおよび DB に保存する。 */
export const saveMediaBuffer = async (
  input: SaveMediaBufferInput,
  storage: MediaStorage = defaultMediaStorage,
): Promise<MediaAssetResponse> => {
  const { buffer, originalFilename, localPieceId } = input;

  if (!buffer || buffer.byteLength === 0) {
    throw new MediaServiceError(400, 'Image file is empty', 'EMPTY_FILE');
  }

  const maxBytes = getMaxMediaFileSizeBytes();
  if (buffer.byteLength > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new MediaServiceError(
      413,
      `Image file exceeds maximum size of ${maxMb}MB`,
      'FILE_TOO_LARGE',
    );
  }

  if (localPieceId !== undefined && localPieceId !== null && localPieceId !== '') {
    if (!isUuid(localPieceId)) {
      throw new MediaServiceError(
        400,
        'Invalid localPieceId format',
        'INVALID_PIECE_ID',
      );
    }
  }

  const detected = detectImageType(buffer);
  if (!detected) {
    throw new MediaServiceError(
      415,
      'Unsupported image format. Allowed formats: PNG, JPEG, WebP, GIF',
      'UNSUPPORTED_MEDIA_TYPE',
    );
  }

  const id = crypto.randomUUID();
  const storagePath = buildStoragePath(id, detected.extension);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const sanitizedName = sanitizeOriginalFilename(originalFilename);

  await storage.write(storagePath, buffer);

  try {
    const inserted = await mediaRepository.insertMediaAsset({
      id,
      storage_path: storagePath,
      original_filename: sanitizedName,
      mime_type: detected.mimeType,
      size_bytes: buffer.byteLength,
      sha256,
      local_piece_id: localPieceId ? localPieceId : null,
    });
    return toMediaAssetResponse(inserted);
  } catch (error) {
    try {
      await storage.delete(storagePath);
    } catch (cleanupError) {
      console.warn(
        `[Media] Failed to roll back file ${storagePath} after DB error:`,
        cleanupError,
      );
    }
    throw error;
  }
};

/** multipart/form-data で受け取った File を検証して保存する。 */
export const uploadMediaFile = async (
  file: File,
  options?: { localPieceId?: string | null },
  storage: MediaStorage = defaultMediaStorage,
): Promise<MediaAssetResponse> => {
  const maxBytes = getMaxMediaFileSizeBytes();
  if (file.size <= 0) {
    throw new MediaServiceError(400, 'Image file is empty', 'EMPTY_FILE');
  }
  if (file.size > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new MediaServiceError(
      413,
      `Image file exceeds maximum size of ${maxMb}MB`,
      'FILE_TOO_LARGE',
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  return await saveMediaBuffer(
    {
      buffer,
      originalFilename: file.name,
      localPieceId: options?.localPieceId ?? null,
    },
    storage,
  );
};

/** 外部 URL（Notion の期限付き file URL 等）から画像をダウンロードしてローカル保存する。 */
export const importImageFromUrl = async (
  url: string,
  options?: { originalFilename?: string; localPieceId?: string | null },
  storage: MediaStorage = defaultMediaStorage,
  fetcher: typeof fetch = fetch,
): Promise<MediaAssetResponse> => {
  const maxBytes = getMaxMediaFileSizeBytes();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);

  try {
    const response = await fetcher(url, {
      method: 'GET',
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new MediaServiceError(
        502,
        `Failed to fetch remote image (HTTP ${response.status})`,
        'REMOTE_FETCH_FAILED',
      );
    }

    const contentLengthHeader = response.headers.get('content-length');
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > maxBytes) {
        throw new MediaServiceError(
          413,
          'Remote image exceeds maximum allowed size',
          'FILE_TOO_LARGE',
        );
      }
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let fallbackFilename = options?.originalFilename;
    if (!fallbackFilename) {
      try {
        const pathname = new URL(url).pathname;
        fallbackFilename = decodeURIComponent(pathname.split('/').pop() ?? '');
      } catch {
        fallbackFilename = '';
      }
    }

    return await saveMediaBuffer(
      {
        buffer,
        originalFilename: fallbackFilename,
        localPieceId: options?.localPieceId ?? null,
      },
      storage,
    );
  } finally {
    clearTimeout(timeoutId);
  }
};

/** メディア ID に対応するメタデータとバイナリを取得する。 */
export const getMediaBinary = async (
  id: string,
  storage: MediaStorage = defaultMediaStorage,
): Promise<{ asset: MediaAssetRow; buffer: Buffer }> => {
  if (!isUuid(id)) {
    throw new MediaServiceError(400, 'Invalid media ID', 'INVALID_MEDIA_ID');
  }

  const asset = await mediaRepository.getMediaAssetById(id);
  if (!asset) {
    throw new MediaServiceError(404, 'Media not found', 'MEDIA_NOT_FOUND');
  }

  try {
    const buffer = await storage.read(asset.storage_path);
    return { asset, buffer };
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') {
      throw new MediaServiceError(
        404,
        'Media file not found on storage',
        'MEDIA_FILE_NOT_FOUND',
      );
    }
    throw error;
  }
};

/** メディア ID を指定して DB レコードおよび実体ファイルを削除する。 */
export const deleteMediaById = async (
  id: string,
  storage: MediaStorage = defaultMediaStorage,
): Promise<{ success: true; id: string }> => {
  if (!isUuid(id)) {
    throw new MediaServiceError(400, 'Invalid media ID', 'INVALID_MEDIA_ID');
  }

  const deleted = await mediaRepository.deleteMediaAsset(id);
  if (!deleted) {
    throw new MediaServiceError(404, 'Media not found', 'MEDIA_NOT_FOUND');
  }

  try {
    await storage.delete(deleted.storage_path);
  } catch (error) {
    console.warn(
      `[Media] Failed to delete file ${deleted.storage_path} after DB removal:`,
      error,
    );
  }

  return { success: true, id: deleted.id };
};

/** 複数のメディアを後から local_piece_id へ紐付ける。 */
export const attachMediaAssetsToLocalPiece = async (
  mediaIds: string[],
  localPieceId: string,
): Promise<void> => {
  await mediaRepository.attachMediaAssetsToLocalPiece(mediaIds, localPieceId);
};

/** 未参照（孤児）メディアを検出・削除する。 */
export const cleanupOrphanedMedia = async (
  input: MediaCleanupInput,
  storage: MediaStorage = defaultMediaStorage,
) => {
  const cutoff = new Date(Date.now() - input.olderThanHours * 60 * 60 * 1000);
  const candidates = await mediaRepository.findOrphanedMediaAssets(cutoff);

  if (input.dryRun) {
    return {
      dryRun: true,
      olderThanHours: input.olderThanHours,
      candidates: candidates.map(toMediaAssetResponse),
      deletedCount: 0,
    };
  }

  let deletedCount = 0;
  for (const candidate of candidates) {
    const deleted = await mediaRepository.deleteMediaAsset(candidate.id);
    if (!deleted) continue;
    try {
      await storage.delete(deleted.storage_path);
    } catch (error) {
      console.warn(
        `[Media Cleanup] Failed to remove file ${deleted.storage_path}:`,
        error,
      );
    }
    deletedCount += 1;
  }

  return {
    dryRun: false,
    olderThanHours: input.olderThanHours,
    candidates: candidates.map(toMediaAssetResponse),
    deletedCount,
  };
};
