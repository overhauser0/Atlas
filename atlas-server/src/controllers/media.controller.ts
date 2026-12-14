// atlas-server/src/controllers/media.controller.ts

import { Context } from 'hono';
import { MediaCleanupSchema } from '../models/media.model';
import * as mediaService from '../services/media.service';

/**
 * 画像ファイルをアップロードする。
 * POST /api/v1/media (multipart/form-data: file, localPieceId?)
 */
export const uploadMedia = async (c: Context) => {
  const body = await c.req.parseBody();
  const file = body['file'];
  const rawLocalPieceId = body['localPieceId'];

  if (!file || !(file instanceof File)) {
    return c.json(
      { success: false, error: 'Valid image file is required', message: 'Valid image file is required' },
      400,
    );
  }

  const localPieceId =
    typeof rawLocalPieceId === 'string' && rawLocalPieceId.trim()
      ? rawLocalPieceId.trim()
      : null;

  const media = await mediaService.uploadMediaFile(file, { localPieceId });
  return c.json({ media }, 201);
};

/**
 * 保存済み画像バイナリを配信する。
 * GET /api/v1/media/:id
 */
export const getMedia = async (c: Context) => {
  const id = c.req.param('id') ?? '';
  const { asset, buffer } = await mediaService.getMediaBinary(id);

  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': asset.mime_type,
      'Content-Length': String(buffer.byteLength),
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
};

/**
 * メディアを削除する。
 * DELETE /api/v1/media/:id
 */
export const deleteMedia = async (c: Context) => {
  const id = c.req.param('id') ?? '';
  const result = await mediaService.deleteMediaById(id);
  return c.json(result, 200);
};

/**
 * 未参照の孤児メディアを検出または削除する。
 * POST /api/v1/media/cleanup
 */
export const cleanupMedia = async (c: Context) => {
  const rawText = await c.req.text();
  const rawBody = rawText.trim() ? JSON.parse(rawText) : {};
  const input = MediaCleanupSchema.parse(rawBody);
  const result = await mediaService.cleanupOrphanedMedia(input);
  return c.json(result, 200);
};
