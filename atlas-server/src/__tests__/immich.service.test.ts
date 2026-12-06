import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const {
  getPeopleMock,
  getImmichCacheFromDbMock,
  getPieceImmichAlbumMock,
  upsertPieceImmichAlbumMock,
  deletePieceImmichAlbumMock,
} = vi.hoisted(() => ({
  getPeopleMock: vi.fn(),
  getImmichCacheFromDbMock: vi.fn(),
  getPieceImmichAlbumMock: vi.fn(),
  upsertPieceImmichAlbumMock: vi.fn(),
  deletePieceImmichAlbumMock: vi.fn(),
}));

vi.mock('../repositories/person.repository', () => ({
  getPeople: getPeopleMock,
}));

vi.mock('../repositories/immich.repository', () => ({
  getImmichCacheFromDb: getImmichCacheFromDbMock,
  upsertImmichCacheToDb: vi.fn(),
  getPieceImmichAlbum: getPieceImmichAlbumMock,
  upsertPieceImmichAlbum: upsertPieceImmichAlbumMock,
  deletePieceImmichAlbum: deletePieceImmichAlbumMock,
}));

import {
  addAssetsToImmichAlbum,
  buildSearchDateRange,
  createImmichAlbum,
  getImmichStatsFromCache,
  getPieceImmichAlbum,
  getSimilarAtlasPeople,
  getUnnamedImmichPeople,
  hideImmichPeople,
  ImmichServiceError,
  linkPieceImmichAlbum,
  listImmichAlbums,
  matchImmichPeopleToAtlas,
  mergeImmichPeople,
  searchMyAssets,
  unlinkPieceImmichAlbum,
} from '../services/immich.service';

describe('immich.service', () => {
  const originalUrl = process.env.IMMICH_API_URL;
  const originalKey = process.env.IMMICH_API_KEY;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.IMMICH_API_URL = 'https://immich.example.com/api';
    process.env.IMMICH_API_KEY = 'test-immich-key';
  });

  afterEach(() => {
    process.env.IMMICH_API_URL = originalUrl;
    process.env.IMMICH_API_KEY = originalKey;
    globalThis.fetch = originalFetch;
  });

  describe('buildSearchDateRange', () => {
    it('builds JST full-day range for legacy single date', () => {
      const range = buildSearchDateRange({ date: '2026-05-01' });
      expect(range).toEqual({
        takenAfter: new Date('2026-05-01T00:00:00+09:00').toISOString(),
        takenBefore: new Date('2026-05-01T23:59:59+09:00').toISOString(),
      });
    });

    it('builds multi-day range with optional startTime and endTime', () => {
      const range = buildSearchDateRange({
        startDate: '2026-05-01',
        endDate: '2026-05-03',
        startTime: '19:00',
        endTime: '22:30',
      });
      expect(range).toEqual({
        takenAfter: new Date('2026-05-01T19:00:00+09:00').toISOString(),
        takenBefore: new Date('2026-05-03T22:30:59+09:00').toISOString(),
      });
    });

    it('throws 400 ImmichServiceError when endTime precedes startTime on same day', () => {
      expect(() =>
        buildSearchDateRange({
          startDate: '2026-05-01',
          startTime: '20:00',
          endTime: '18:00',
        }),
      ).toThrow(ImmichServiceError);
    });
  });

  describe('searchMyAssets', () => {
    it('queries /search/metadata with range and withPeople and maps EXIF state/city + people', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ id: 'me-1' }), { status: 200 }),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              assets: {
                items: [
                  {
                    id: 'asset-1',
                    ownerId: 'me-1',
                    originalFileName: 'IMG_001.JPG',
                    localDateTime: '2026-05-01T12:00:00.000Z',
                    thumbhash: 'hash1',
                    exifInfo: {
                      make: 'Sony',
                      model: 'ILCE-7M4',
                      focalLength: 35,
                      state: '京都府',
                      city: '京都市',
                    },
                    people: [
                      { id: 'immich-p1', name: '山田 太郎' },
                      { id: 'immich-p1', name: '山田 太郎' },
                      { id: 'immich-p2', name: '' },
                    ],
                  },
                  {
                    id: 'asset-other',
                    ownerId: 'other-user',
                    originalFileName: 'OTHER.JPG',
                  },
                ],
              },
            }),
            { status: 200 },
          ),
        );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const assets = await searchMyAssets({
        startDate: '2026-05-01',
        endDate: '2026-05-02',
        withPeople: true,
      });

      expect(fetchMock).toHaveBeenCalledTimes(2);
      const searchCall = fetchMock.mock.calls[1];
      expect(searchCall[0]).toBe(
        'https://immich.example.com/api/search/metadata',
      );
      const sentBody = JSON.parse(searchCall[1].body as string);
      expect(sentBody.withExif).toBe(true);
      expect(sentBody.withPeople).toBe(true);
      expect(sentBody.takenAfter).toBe(
        new Date('2026-05-01T00:00:00+09:00').toISOString(),
      );
      expect(sentBody.takenBefore).toBe(
        new Date('2026-05-02T23:59:59+09:00').toISOString(),
      );

      expect(assets).toEqual([
        {
          id: 'asset-1',
          thumbhash: 'hash1',
          originalFileName: 'IMG_001.JPG',
          localDateTime: '2026-05-01T12:00:00.000Z',
          exif: {
            make: 'Sony',
            model: 'ILCE-7M4',
            focalLength: 35,
            state: '京都府',
            city: '京都市',
          },
          people: [
            { id: 'immich-p1', name: '山田 太郎' },
            { id: 'immich-p2', name: '' },
          ],
        },
      ]);
    });
  });

  describe('matchImmichPeopleToAtlas', () => {
    it('counts unique photos per Atlas person and sorts by photoCount descending', async () => {
      getPeopleMock.mockResolvedValue([
        {
          id: 'atlas-1',
          family_name: '佐藤',
          given_name: '花子',
          immich_person_id: 'immich-p1',
        },
        {
          id: 'atlas-2',
          family_name: '鈴木',
          given_name: '一郎',
          immich_person_id: 'immich-p2',
        },
        {
          id: 'atlas-3',
          family_name: '未連携',
          given_name: null,
          immich_person_id: null,
        },
      ]);

      const matched = await matchImmichPeopleToAtlas([
        {
          id: 'a1',
          exif: null,
          people: [
            { id: 'immich-p1', name: '佐藤 花子' },
            { id: 'immich-p2', name: '鈴木 一郎' },
          ],
        },
        {
          id: 'a2',
          exif: null,
          people: [
            { id: 'immich-p2', name: '鈴木 一郎' },
            { id: 'immich-p2', name: '鈴木 一郎' },
          ],
        },
      ]);

      expect(matched).toEqual([
        {
          id: 'atlas-2',
          family_name: '鈴木',
          given_name: '一郎',
          immich_person_id: 'immich-p2',
          photoCount: 2,
        },
        {
          id: 'atlas-1',
          family_name: '佐藤',
          given_name: '花子',
          immich_person_id: 'immich-p1',
          photoCount: 1,
        },
      ]);
    });

    it('skips DB lookup when no people are detected in assets', async () => {
      const matched = await matchImmichPeopleToAtlas([
        { id: 'a1', exif: null, people: [] },
      ]);
      expect(matched).toEqual([]);
      expect(getPeopleMock).not.toHaveBeenCalled();
    });
  });

  describe('album operations', () => {
    it('creates an Immich album with deduplicated assetIds', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'album-1',
            albumName: '京都旅行',
            assetCount: 2,
          }),
          { status: 201 },
        ),
      );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const album = await createImmichAlbum({
        albumName: '京都旅行',
        assetIds: ['a1', 'a2', 'a1'],
      });

      expect(album).toEqual({
        id: 'album-1',
        albumName: '京都旅行',
        assetCount: 2,
      });
      const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);
      expect(sentBody).toEqual({
        albumName: '京都旅行',
        assetIds: ['a1', 'a2'],
      });
    });

    it('syncs assets into an existing album and tallies added/duplicates/failed', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            { id: 'a1', success: true },
            { id: 'a2', success: false, error: 'duplicate' },
            { id: 'a3', success: false, error: 'not_found' },
          ]),
          { status: 200 },
        ),
      );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const result = await addAssetsToImmichAlbum('album-1', [
        'a1',
        'a2',
        'a3',
      ]);

      expect(result).toEqual({
        albumId: 'album-1',
        added: 1,
        duplicates: 1,
        failed: 1,
      });
    });
  });

  describe('getImmichStatsFromCache', () => {
    it('returns null without calling Immich when cacheOnly is true and cache is empty', async () => {
      const fetchMock = vi.fn();
      globalThis.fetch = fetchMock as unknown as typeof fetch;
      getImmichCacheFromDbMock.mockResolvedValueOnce(null);

      const result = await getImmichStatsFromCache({ cacheOnly: true });

      expect(result).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('returns parsed cached stats without calling Immich when cache exists', async () => {
      const fetchMock = vi.fn();
      globalThis.fetch = fetchMock as unknown as typeof fetch;
      getImmichCacheFromDbMock.mockResolvedValueOnce({
        data: JSON.stringify({ dailyCounts: { '2025-12-05': 12 } }),
      });

      const result = await getImmichStatsFromCache({ cacheOnly: true });

      expect(result).toEqual({ dailyCounts: { '2025-12-05': 12 } });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe('face pairing operations', () => {
    it('filters named/hidden people and paginates unnamed Immich people', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            people: [
              { id: 'named-1', name: '山田 太郎', isHidden: false },
              { id: 'hidden-1', name: '', isHidden: true },
              { id: 'unnamed-1', name: '', isHidden: false, thumbnailPath: '/t1' },
              { id: 'unnamed-2', name: '   ', isHidden: false, thumbnailPath: '/t2' },
              { id: 'unnamed-3', name: '', isHidden: false, thumbnailPath: '/t3' },
            ],
            hasNextPage: false,
          }),
          { status: 200 },
        ),
      );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const page1 = await getUnnamedImmichPeople({ page: 1, size: 2 });
      expect(page1).toEqual({
        people: [
          { id: 'unnamed-1', thumbnailPath: '/t1', isHidden: false },
          { id: 'unnamed-2', thumbnailPath: '/t2', isHidden: false },
        ],
        page: 1,
        size: 2,
        hasNextPage: true,
      });
    });

    it('matches Immich closestPersonId candidates to linked Atlas people preserving similarity rank', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            people: [
              { id: 'source-face', name: '', isHidden: false },
              { id: 'immich-b', name: '佐藤 花子', isHidden: false },
              { id: 'immich-unlinked', name: '未連携', isHidden: false },
              { id: 'immich-a', name: '山田 太郎', isHidden: false },
            ],
          }),
          { status: 200 },
        ),
      );
      globalThis.fetch = fetchMock as unknown as typeof fetch;
      getPeopleMock.mockResolvedValueOnce([
        {
          id: 'atlas-a',
          family_name: '山田',
          given_name: '太郎',
          immich_person_id: 'immich-a',
        },
        {
          id: 'atlas-b',
          family_name: '佐藤',
          given_name: '花子',
          immich_person_id: 'immich-b',
        },
      ]);

      const similar = await getSimilarAtlasPeople('source-face');
      expect(similar).toEqual([
        {
          id: 'atlas-b',
          family_name: '佐藤',
          given_name: '花子',
          immich_person_id: 'immich-b',
          rank: 1,
        },
        {
          id: 'atlas-a',
          family_name: '山田',
          given_name: '太郎',
          immich_person_id: 'immich-a',
          rank: 2,
        },
      ]);
    });

    it('hides multiple Immich people and reports hiddenIds and failedIds', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response('{}', { status: 200 }))
        .mockResolvedValueOnce(new Response('err', { status: 500 }));
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const result = await hideImmichPeople(['p1', 'p2', 'p1']);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(result).toEqual({
        hiddenIds: ['p1'],
        failedIds: ['p2'],
      });
    });

    it('merges via POST /people/merge and falls back to legacy POST /people/:id/merge on 404', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response('Not Found', { status: 404 }))
        .mockResolvedValueOnce(new Response('[]', { status: 200 }));
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const result = await mergeImmichPeople('target-1', [
        'source-1',
        'target-1',
      ]);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://immich.example.com/api/people/merge',
      );
      expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
        ids: ['target-1', 'source-1'],
      });
      expect(fetchMock.mock.calls[1][0]).toBe(
        'https://immich.example.com/api/people/target-1/merge',
      );
      expect(JSON.parse(fetchMock.mock.calls[1][1].body as string)).toEqual({
        ids: ['source-1'],
      });
      expect(result).toEqual({
        targetPersonId: 'target-1',
        mergedIds: ['source-1'],
      });
    });
  });

  describe('album search, listing & piece album linking', () => {
    it('searches album assets via /search/metadata albumIds without owner filtering', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            assets: {
              items: [
                {
                  id: 'shared-asset-1',
                  ownerId: 'partner-user',
                  originalFileName: 'SHARED.JPG',
                  localDateTime: '2026-05-01T10:00:00.000Z',
                  exifInfo: { state: '京都府', city: '京都市' },
                  people: [{ id: 'p-1', name: '山田' }],
                },
              ],
            },
          }),
          { status: 200 },
        ),
      );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const assets = await searchMyAssets({
        albumId: 'album-123',
        withPeople: true,
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://immich.example.com/api/search/metadata',
      );
      expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
        withExif: true,
        size: 1000,
        withPeople: true,
        albumIds: ['album-123'],
      });
      expect(assets).toHaveLength(1);
      expect(assets[0].id).toBe('shared-asset-1');
      expect(assets[0].people).toEqual([{ id: 'p-1', name: '山田' }]);
    });

    it('falls back to GET /albums/:id when /search/metadata returns empty for albumId', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ assets: { items: [] } }), {
            status: 200,
          }),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              id: 'album-legacy',
              assets: [
                {
                  id: 'legacy-asset-1',
                  originalFileName: 'LEGACY.JPG',
                  localDateTime: '2025-10-01T12:00:00.000Z',
                },
              ],
            }),
            { status: 200 },
          ),
        );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const assets = await searchMyAssets({ albumId: 'album-legacy' });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[1][0]).toBe(
        'https://immich.example.com/api/albums/album-legacy',
      );
      expect(assets.map((a) => a.id)).toEqual(['legacy-asset-1']);
    });

    it('lists existing Immich albums sorted newest first', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              id: 'alb-old',
              albumName: '北海道 2025',
              assetCount: 40,
              albumThumbnailAssetId: 'thumb-1',
              startDate: '2025-07-01T00:00:00.000Z',
              endDate: '2025-07-04T00:00:00.000Z',
              updatedAt: '2025-07-05T00:00:00.000Z',
              shared: false,
            },
            {
              id: 'alb-new',
              albumName: '  ',
              assetCount: 15,
              albumThumbnailAssetId: null,
              startDate: '2026-05-01T00:00:00.000Z',
              endDate: '2026-05-02T00:00:00.000Z',
              updatedAt: '2026-05-03T00:00:00.000Z',
              shared: true,
            },
          ]),
          { status: 200 },
        ),
      );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const albums = await listImmichAlbums();
      expect(albums.map((a) => a.id)).toEqual(['alb-new', 'alb-old']);
      expect(albums[0].albumName).toBe('(無題のアルバム)');
      expect(albums[0].shared).toBe(true);
      expect(albums[1].albumThumbnailAssetId).toBe('thumb-1');
    });

    it('gets, links, and unlinks piece Immich albums via repository and translates Postgres FK/UUID errors', async () => {
      const sampleLink = {
        id: 'link-1',
        piece_id: 'piece-1',
        source: 'NOTION' as const,
        immich_album_id: 'alb-1',
        album_name: '京都旅行',
        updated_at: new Date('2026-05-01T00:00:00Z'),
      };
      getPieceImmichAlbumMock.mockResolvedValueOnce(sampleLink);
      upsertPieceImmichAlbumMock.mockResolvedValueOnce(sampleLink);
      deletePieceImmichAlbumMock.mockResolvedValueOnce(true);

      expect(await getPieceImmichAlbum('piece-1', 'NOTION')).toEqual(sampleLink);
      expect(
        await linkPieceImmichAlbum('piece-1', {
          source: 'NOTION',
          immich_album_id: 'alb-1',
          album_name: '京都旅行',
        }),
      ).toEqual(sampleLink);
      expect(await unlinkPieceImmichAlbum('piece-1', 'NOTION')).toBe(true);

      upsertPieceImmichAlbumMock.mockRejectedValueOnce({ code: '23503' });
      await expect(
        linkPieceImmichAlbum('missing-piece', {
          source: 'NOTION',
          immich_album_id: 'alb-1',
          album_name: '京都旅行',
        }),
      ).rejects.toMatchObject({ status: 404 });

      upsertPieceImmichAlbumMock.mockRejectedValueOnce({ code: '22P02' });
      await expect(
        linkPieceImmichAlbum('not-a-uuid', {
          source: 'LOCAL',
          immich_album_id: 'alb-1',
          album_name: '京都旅行',
        }),
      ).rejects.toMatchObject({ status: 400 });
    });
  });
});
