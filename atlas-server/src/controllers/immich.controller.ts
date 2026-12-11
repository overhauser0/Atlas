// atlas-server/src/controllers/immich.controller.ts

import { Context } from 'hono';
import {
  AddImmichAlbumAssetsSchema,
  CreateImmichAlbumSchema,
  HideImmichPeopleSchema,
  ImmichSearchRequestSchema,
  ImmichUnnamedPeopleQuerySchema,
  LinkPieceImmichAlbumSchema,
  MergeImmichPeopleSchema,
} from '../models/immich.model';
import { PieceSourceSchema } from '../models/piece.model';
import * as immichService from '../services/immich.service';

const THUMBNAIL_CACHE_CONTROL =
  'public, max-age=86400, stale-while-revalidate=3600';

const proxyImmichThumbnail = async (
  c: Context,
  idLabel: string,
  fallbackContentType: string,
  fetchThumbnail: (id: string) => Promise<Response>,
) => {
  const id = c.req.param('id');
  if (!id) {
    return c.text(`${idLabel} is required`, 400);
  }

  try {
    const res = await fetchThumbnail(id);
    if (!res.ok) {
      return c.text('Thumbnail not found', 404);
    }
    const contentType = res.headers.get('content-type') || fallbackContentType;

    return new Response(res.body, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': THUMBNAIL_CACHE_CONTROL,
      },
    });
  } catch {
    return c.text('Thumbnail not found', 404);
  }
};

export const getImmichStats = async (c: Context) => {
  const cacheOnly = c.req.query('cacheOnly') === 'true';
  const stats = await immichService.getImmichStatsFromCache({ cacheOnly });
  return c.json({ success: true, data: stats }, 200);
};

export const syncImmichStats = async (c: Context) => {
  const updatedStats = await immichService.syncImmichStatsCache();
  return c.json(
    {
      success: true,
      message: 'Immich stats successfully synchronized',
      data: updatedStats,
    },
    200,
  );
};

export const getMissingDates = async (c: Context) => {
  const assets = await immichService.getMissingDateAssets();
  return c.json({ success: true, data: assets }, 200);
};

export const updateMissingDates = async (c: Context) => {
  const body = await c.req.json();
  if (!body.updates || !Array.isArray(body.updates)) {
    return c.json({ success: false, message: 'Invalid payload' }, 400);
  }

  const result = await immichService.updateAssetsDate(body.updates);
  return c.json({ success: true, data: result }, 200);
};

export const searchAssets = async (c: Context) => {
  const rawBody = await c.req.json().catch(() => ({}));
  const filters = ImmichSearchRequestSchema.parse(rawBody);
  const assets = await immichService.searchMyAssets(filters);

  if (filters.withPeople) {
    const matchedPeople = await immichService.matchImmichPeopleToAtlas(assets);
    return c.json({ success: true, data: assets, matchedPeople }, 200);
  }

  return c.json({ success: true, data: assets }, 200);
};

export const listAlbums = async (c: Context) => {
  const albums = await immichService.listImmichAlbums();
  return c.json({ success: true, data: albums }, 200);
};

export const createAlbum = async (c: Context) => {
  const input = CreateImmichAlbumSchema.parse(await c.req.json());
  const album = await immichService.createImmichAlbum(input);
  return c.json({ success: true, data: album }, 201);
};

export const addAlbumAssets = async (c: Context) => {
  const albumId = c.req.param('id') || '';
  const input = AddImmichAlbumAssetsSchema.parse(await c.req.json());
  const result = await immichService.addAssetsToImmichAlbum(
    albumId,
    input.assetIds,
  );
  return c.json({ success: true, data: result }, 200);
};

export const getPieceAlbum = async (c: Context) => {
  const pieceId = c.req.param('id') || '';
  const source = PieceSourceSchema.parse(c.req.query('source'));
  const data = await immichService.getPieceImmichAlbum(pieceId, source);
  return c.json({ success: true, data }, 200);
};

export const linkPieceAlbum = async (c: Context) => {
  const pieceId = c.req.param('id') || '';
  const input = LinkPieceImmichAlbumSchema.parse(await c.req.json());
  const data = await immichService.linkPieceImmichAlbum(pieceId, input);
  return c.json({ success: true, data }, 200);
};

export const unlinkPieceAlbum = async (c: Context) => {
  const pieceId = c.req.param('id') || '';
  const source = PieceSourceSchema.parse(c.req.query('source'));
  const deleted = await immichService.unlinkPieceImmichAlbum(pieceId, source);
  return c.json({ success: true, deleted }, 200);
};

export const searchPeopleByName = async (c: Context) => {
  const name = c.req.query('name')?.trim();
  if (!name) {
    return c.json(
      { success: false, message: 'name query parameter is required' },
      400,
    );
  }

  const people = await immichService.searchImmichPeopleByName(name);
  return c.json({ success: true, data: people }, 200);
};

export const getUnnamedPeople = async (c: Context) => {
  const query = ImmichUnnamedPeopleQuerySchema.parse({
    page: c.req.query('page'),
    size: c.req.query('size'),
  });
  const data = await immichService.getUnnamedImmichPeople(query);
  return c.json({ success: true, data }, 200);
};

export const getSimilarPeople = async (c: Context) => {
  const personId = c.req.param('id') || '';
  const people = await immichService.getSimilarAtlasPeople(personId);
  return c.json({ success: true, data: people }, 200);
};

export const hidePeople = async (c: Context) => {
  const input = HideImmichPeopleSchema.parse(await c.req.json());
  const result = await immichService.hideImmichPeople(input.personIds);
  return c.json({ success: true, data: result }, 200);
};

export const mergePeople = async (c: Context) => {
  const input = MergeImmichPeopleSchema.parse(await c.req.json());
  const result = await immichService.mergeImmichPeople(
    input.targetPersonId,
    input.sourcePersonIds,
  );
  return c.json({ success: true, data: result }, 200);
};

export const getPersonThumbnail = async (c: Context) =>
  proxyImmichThumbnail(
    c,
    'Person ID',
    'image/jpeg',
    immichService.getPersonThumbnailProxy,
  );

export const getThumbnail = async (c: Context) =>
  proxyImmichThumbnail(
    c,
    'Asset ID',
    'image/webp',
    immichService.getThumbnailProxy,
  );
