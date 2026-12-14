// atlas-server/src/__tests__/media.service.test.ts

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const {
  insertMediaAssetMock,
  getMediaAssetByIdMock,
  deleteMediaAssetMock,
  findOrphanedMediaAssetsMock,
  attachMediaAssetsToLocalPieceMock,
} = vi.hoisted(() => ({
  insertMediaAssetMock: vi.fn(),
  getMediaAssetByIdMock: vi.fn(),
  deleteMediaAssetMock: vi.fn(),
  findOrphanedMediaAssetsMock: vi.fn(),
  attachMediaAssetsToLocalPieceMock: vi.fn(),
}));

vi.mock('../repositories/media.repository', () => ({
  insertMediaAsset: insertMediaAssetMock,
  getMediaAssetById: getMediaAssetByIdMock,
  deleteMediaAsset: deleteMediaAssetMock,
  findOrphanedMediaAssets: findOrphanedMediaAssetsMock,
  attachMediaAssetsToLocalPiece: attachMediaAssetsToLocalPieceMock,
}));

import {
  MediaServiceError,
  cleanupOrphanedMedia,
  deleteMediaById,
  getMediaBinary,
  importImageFromUrl,
  saveMediaBuffer,
} from '../services/media.service';
import { LocalFsMediaStorage } from '../storage/media.storage';
import {
  detectImageType,
  sanitizeOriginalFilename,
} from '../utils/media-validation';

const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const GIF_HEADER = Buffer.from('GIF89a\x01\x00\x01\x00', 'binary');
const WEBP_HEADER = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP'),
]);

describe('media-validation', () => {
  it('detects PNG, JPEG, GIF, and WebP by magic bytes', () => {
    expect(detectImageType(PNG_HEADER)).toEqual({
      mimeType: 'image/png',
      extension: 'png',
    });
    expect(detectImageType(JPEG_HEADER)).toEqual({
      mimeType: 'image/jpeg',
      extension: 'jpg',
    });
    expect(detectImageType(GIF_HEADER)).toEqual({
      mimeType: 'image/gif',
      extension: 'gif',
    });
    expect(detectImageType(WEBP_HEADER)).toEqual({
      mimeType: 'image/webp',
      extension: 'webp',
    });
  });

  it('rejects SVG, plain text, and empty buffers', () => {
    expect(detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(detectImageType(Buffer.from('hello world'))).toBeNull();
    expect(detectImageType(Buffer.alloc(0))).toBeNull();
  });

  it('sanitizes original filenames', () => {
    expect(sanitizeOriginalFilename('../../evil/screen\x00shot.png')).toBe(
      'screenshot.png',
    );
    expect(sanitizeOriginalFilename('C:\\Users\\test\\canva.png')).toBe(
      'canva.png',
    );
  });
});

describe('LocalFsMediaStorage', () => {
  let tmpDir: string;
  let storage: LocalFsMediaStorage;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'atlas-media-test-'));
    storage = new LocalFsMediaStorage(tmpDir);
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('writes, reads, and deletes files under baseDir', async () => {
    await storage.write('2026/12/test.png', PNG_HEADER);
    const read = await storage.read('2026/12/test.png');
    expect(read.equals(PNG_HEADER)).toBe(true);

    await storage.delete('2026/12/test.png');
    await expect(storage.read('2026/12/test.png')).rejects.toThrow();
  });

  it('blocks path traversal attempts', () => {
    expect(() => storage.resolveSafePath('../outside.png')).toThrow();
    expect(() => storage.resolveSafePath('/etc/passwd')).toThrow();
    expect(() => storage.resolveSafePath('2026/../../outside.png')).toThrow();
  });
});

describe('media.service', () => {
  let tmpDir: string;
  let storage: LocalFsMediaStorage;

  beforeEach(async () => {
    vi.clearAllMocks();
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'atlas-media-svc-'));
    storage = new LocalFsMediaStorage(tmpDir);
  });

  afterEach(async () => {
    delete process.env.MEDIA_MAX_FILE_SIZE_MB;
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('saves valid PNG buffer to storage and DB', async () => {
    insertMediaAssetMock.mockImplementation(async (data) => ({
      ...data,
      created_at: new Date('2026-12-14T00:00:00Z'),
    }));

    const result = await saveMediaBuffer(
      {
        buffer: PNG_HEADER,
        originalFilename: 'canva-thumb.png',
        localPieceId: '550e8400-e29b-41d4-a716-446655440000',
      },
      storage,
    );

    expect(result.url).toBe(`/api/atlas/media/${result.id}`);
    expect(result.mime_type).toBe('image/png');
    expect(result.size_bytes).toBe(PNG_HEADER.byteLength);
    expect(result.original_filename).toBe('canva-thumb.png');
    expect(insertMediaAssetMock).toHaveBeenCalledTimes(1);

    const insertedArg = insertMediaAssetMock.mock.calls[0][0];
    const stored = await storage.read(insertedArg.storage_path);
    expect(stored.equals(PNG_HEADER)).toBe(true);
  });

  it('rolls back file from storage when DB insert fails', async () => {
    let savedPath = '';
    insertMediaAssetMock.mockImplementation(async (data) => {
      savedPath = data.storage_path;
      throw new Error('DB insert failed');
    });

    await expect(
      saveMediaBuffer({ buffer: PNG_HEADER, originalFilename: 'x.png' }, storage),
    ).rejects.toThrow('DB insert failed');

    await expect(storage.read(savedPath)).rejects.toThrow();
  });

  it('rejects empty, oversized, and unsupported media buffers', async () => {
    await expect(
      saveMediaBuffer({ buffer: Buffer.alloc(0) }, storage),
    ).rejects.toMatchObject({ status: 400, code: 'EMPTY_FILE' });

    process.env.MEDIA_MAX_FILE_SIZE_MB = '0.000005'; // ~5 bytes
    await expect(
      saveMediaBuffer({ buffer: PNG_HEADER }, storage),
    ).rejects.toMatchObject({ status: 413, code: 'FILE_TOO_LARGE' });
    delete process.env.MEDIA_MAX_FILE_SIZE_MB;

    await expect(
      saveMediaBuffer({ buffer: Buffer.from('<svg></svg>') }, storage),
    ).rejects.toMatchObject({ status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' });

    await expect(
      saveMediaBuffer(
        { buffer: PNG_HEADER, localPieceId: 'not-a-uuid' },
        storage,
      ),
    ).rejects.toMatchObject({ status: 400, code: 'INVALID_PIECE_ID' });
  });

  it('imports image from remote URL', async () => {
    insertMediaAssetMock.mockImplementation(async (data) => ({
      ...data,
      created_at: new Date('2026-12-14T00:00:00Z'),
    }));

    const mockFetch = vi.fn().mockResolvedValue(
      new Response(new Uint8Array(PNG_HEADER), {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Content-Length': String(PNG_HEADER.byteLength),
        },
      }),
    );

    const media = await importImageFromUrl(
      'https://prod-files-secure.s3.us-west-2.amazonaws.com/abc/screenshot.png?X-Amz-Signature=xyz',
      {},
      storage,
      mockFetch as unknown as typeof fetch,
    );

    expect(media.mime_type).toBe('image/png');
    expect(media.original_filename).toBe('screenshot.png');
    expect(media.url).toBe(`/api/atlas/media/${media.id}`);
  });

  it('gets binary and rejects invalid IDs or missing assets', async () => {
    const id = '550e8400-e29b-41d4-a716-446655440001';
    await storage.write('2026/12/file.png', PNG_HEADER);
    getMediaAssetByIdMock.mockResolvedValueOnce({
      id,
      storage_path: '2026/12/file.png',
      original_filename: 'file.png',
      mime_type: 'image/png',
      size_bytes: PNG_HEADER.byteLength,
      sha256: 'a'.repeat(64),
      local_piece_id: null,
      created_at: new Date(),
    });

    const res = await getMediaBinary(id, storage);
    expect(res.buffer.equals(PNG_HEADER)).toBe(true);

    await expect(getMediaBinary('bad-id', storage)).rejects.toBeInstanceOf(
      MediaServiceError,
    );
    getMediaAssetByIdMock.mockResolvedValueOnce(undefined);
    await expect(getMediaBinary(id, storage)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('deletes media from DB and disk', async () => {
    const id = '550e8400-e29b-41d4-a716-446655440002';
    await storage.write('2026/12/del.png', PNG_HEADER);
    deleteMediaAssetMock.mockResolvedValueOnce({
      id,
      storage_path: '2026/12/del.png',
    });

    const result = await deleteMediaById(id, storage);
    expect(result).toEqual({ success: true, id });
    await expect(storage.read('2026/12/del.png')).rejects.toThrow();
  });

  it('cleans up orphaned media with dryRun and live delete', async () => {
    const orphan = {
      id: '550e8400-e29b-41d4-a716-446655440003',
      storage_path: '2026/12/orphan.png',
      original_filename: 'orphan.png',
      mime_type: 'image/png',
      size_bytes: PNG_HEADER.byteLength,
      sha256: 'b'.repeat(64),
      local_piece_id: null,
      created_at: new Date('2026-12-01T00:00:00Z'),
    };
    await storage.write(orphan.storage_path, PNG_HEADER);
    findOrphanedMediaAssetsMock.mockResolvedValue([orphan]);

    const dryRes = await cleanupOrphanedMedia(
      { dryRun: true, olderThanHours: 24 },
      storage,
    );
    expect(dryRes.deletedCount).toBe(0);
    expect(dryRes.candidates).toHaveLength(1);
    expect((await storage.read(orphan.storage_path)).equals(PNG_HEADER)).toBe(true);

    deleteMediaAssetMock.mockResolvedValueOnce(orphan);
    const liveRes = await cleanupOrphanedMedia(
      { dryRun: false, olderThanHours: 24 },
      storage,
    );
    expect(liveRes.deletedCount).toBe(1);
    await expect(storage.read(orphan.storage_path)).rejects.toThrow();
  });
});
