// atlas-server/src/controllers/immich.controller.ts

import { Context } from 'hono';
import { ZodError } from 'zod';
import {
  AddImmichAlbumAssetsSchema,
  CreateImmichAlbumSchema,
  HideImmichPeopleSchema,
  ImmichSearchRequestSchema,
  ImmichUnnamedPeopleQuerySchema,
  LinkPieceImmichAlbumSchema,
  MergeImmichPeopleSchema,
  PieceSourceSchema,
} from '../models/immich.model';
import * as immichService from '../services/immich.service';

const handleImmichError = (error: unknown, c: Context) => {
  if (error instanceof immichService.ImmichServiceError) {
    return c.json(
      { success: false, message: error.message },
      error.status,
    );
  }
  if (error instanceof ZodError || error instanceof SyntaxError) {
    return c.json(
      {
        success: false,
        message: 'Invalid request payload',
        ...(error instanceof ZodError ? { errors: error.flatten() } : {}),
      },
      400,
    );
  }
  throw error;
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
  try {
    const rawBody = await c.req.json().catch(() => ({}));
    const filters = ImmichSearchRequestSchema.parse(rawBody);
    const assets = await immichService.searchMyAssets(filters);

    if (filters.withPeople) {
      const matchedPeople =
        await immichService.matchImmichPeopleToAtlas(assets);
      return c.json({ success: true, data: assets, matchedPeople }, 200);
    }

    return c.json({ success: true, data: assets }, 200);
  } catch (error) {
    return handleImmichError(error, c);
  }
};

export const listAlbums = async (c: Context) => {
  try {
    const albums = await immichService.listImmichAlbums();
    return c.json({ success: true, data: albums }, 200);
  } catch (error) {
    return handleImmichError(error, c);
  }
};

export const createAlbum = async (c: Context) => {
  try {
    const rawBody = await c.req.json();
    const input = CreateImmichAlbumSchema.parse(rawBody);
    const album = await immichService.createImmichAlbum(input);
    return c.json({ success: true, data: album }, 201);
  } catch (error) {
    return handleImmichError(error, c);
  }
};

export const addAlbumAssets = async (c: Context) => {
  try {
    const albumId = c.req.param('id') || '';
    const rawBody = await c.req.json();
    const input = AddImmichAlbumAssetsSchema.parse(rawBody);
    const result = await immichService.addAssetsToImmichAlbum(
      albumId,
      input.assetIds,
    );
    return c.json({ success: true, data: result }, 200);
  } catch (error) {
    return handleImmichError(error, c);
  }
};

export const getPieceAlbum = async (c: Context) => {
  try {
    const pieceId = c.req.param('id') || '';
    const source = PieceSourceSchema.parse(c.req.query('source'));
    const data = await immichService.getPieceImmichAlbum(pieceId, source);
    return c.json({ success: true, data }, 200);
  } catch (error) {
    return handleImmichError(error, c);
  }
};

export const linkPieceAlbum = async (c: Context) => {
  try {
    const pieceId = c.req.param('id') || '';
    const rawBody = await c.req.json();
    const input = LinkPieceImmichAlbumSchema.parse(rawBody);
    const data = await immichService.linkPieceImmichAlbum(pieceId, input);
    return c.json({ success: true, data }, 200);
  } catch (error) {
    return handleImmichError(error, c);
  }
};

export const unlinkPieceAlbum = async (c: Context) => {
  try {
    const pieceId = c.req.param('id') || '';
    const source = PieceSourceSchema.parse(c.req.query('source'));
    const deleted = await immichService.unlinkPieceImmichAlbum(pieceId, source);
    return c.json({ success: true, deleted }, 200);
  } catch (error) {
    return handleImmichError(error, c);
  }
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
  try {
    const query = ImmichUnnamedPeopleQuerySchema.parse({
      page: c.req.query('page'),
      size: c.req.query('size'),
    });
    const data = await immichService.getUnnamedImmichPeople(query);
    return c.json({ success: true, data }, 200);
  } catch (error) {
    return handleImmichError(error, c);
  }
};

export const getSimilarPeople = async (c: Context) => {
  try {
    const personId = c.req.param('id') || '';
    const people = await immichService.getSimilarAtlasPeople(personId);
    return c.json({ success: true, data: people }, 200);
  } catch (error) {
    return handleImmichError(error, c);
  }
};

export const hidePeople = async (c: Context) => {
  try {
    const rawBody = await c.req.json();
    const input = HideImmichPeopleSchema.parse(rawBody);
    const result = await immichService.hideImmichPeople(input.personIds);
    return c.json({ success: true, data: result }, 200);
  } catch (error) {
    return handleImmichError(error, c);
  }
};

export const mergePeople = async (c: Context) => {
  try {
    const rawBody = await c.req.json();
    const input = MergeImmichPeopleSchema.parse(rawBody);
    const result = await immichService.mergeImmichPeople(
      input.targetPersonId,
      input.sourcePersonIds,
    );
    return c.json({ success: true, data: result }, 200);
  } catch (error) {
    return handleImmichError(error, c);
  }
};

export const getPersonThumbnail = async (c: Context) => {
  const id = c.req.param('id');

  if (!id) {
    return c.text('Person ID is required', 400);
  }

  try {
    const res = await immichService.getPersonThumbnailProxy(id);
    if (!res.ok) {
      return c.text('Thumbnail not found', 404);
    }
    const contentType = res.headers.get('content-type') || 'image/jpeg';

    return new Response(res.body, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=3600',
      },
    });
  } catch {
    return c.text('Thumbnail not found', 404);
  }
};

export const getThumbnail = async (c: Context) => {
  const id = c.req.param('id');

  if (!id) {
    return c.text('Asset ID is required', 400);
  }

  try {
    const res = await immichService.getThumbnailProxy(id);
    if (!res.ok) {
      return c.text('Thumbnail not found', 404);
    }
    const contentType = res.headers.get('content-type') || 'image/webp';

    // ブラウザに「1日間（86400秒）キャッシュしてOK」と伝える
    return new Response(res.body, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=3600',
      },
    });
  } catch {
    return c.text('Thumbnail not found', 404);
  }
};
