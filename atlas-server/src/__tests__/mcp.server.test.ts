import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';

const {
  getPiecesFromCacheMock,
  getPieceByIdMock,
  getPieceBlocksMock,
  getLastSyncTimeMock,
} = vi.hoisted(() => ({
  getPiecesFromCacheMock: vi.fn(),
  getPieceByIdMock: vi.fn(),
  getPieceBlocksMock: vi.fn(),
  getLastSyncTimeMock: vi.fn(),
}));

vi.mock('../services/piece.service', () => ({
  getPiecesFromCache: getPiecesFromCacheMock,
  getPieceById: getPieceByIdMock,
  getPieceBlocks: getPieceBlocksMock,
}));

vi.mock('../services/sync.service', () => ({
  getLastSyncTime: getLastSyncTimeMock,
}));

import { createMcpRouter } from '../mcp/server';

const MCP_HEADERS = {
  'Content-Type': 'application/json',
  Accept: 'application/json, text/event-stream',
};

const createTestApp = () => {
  const app = new Hono();
  app.route('/mcp', createMcpRouter());
  return app;
};

interface JsonRpcResponse<T = Record<string, unknown>> {
  jsonrpc: '2.0';
  id: number | string | null;
  result?: T;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

interface ToolCallResult {
  isError?: boolean;
  content: Array<{ type: string; text: string }>;
}

const readJson = async <T = Record<string, unknown>>(
  res: Response,
): Promise<JsonRpcResponse<T>> => (await res.json()) as JsonRpcResponse<T>;

const postRpc = (
  app: Hono,
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
) =>
  app.request('/mcp', {
    method: 'POST',
    headers: {
      ...MCP_HEADERS,
      ...headers,
    },
    body: JSON.stringify(body),
  });

const samplePieces = [
  {
    id: 'notion-1',
    title: 'Design MCP Server',
    note: 'Read-only pieces access for Antigravity',
    status: 'Going',
    area: 'Work',
    type: 'Task',
    topics: ['atlas', 'mcp'],
    flags: ['priority'],
    fkw: [],
    prefs: [],
    start_date: '2026-12-13',
    start_time: null,
    end_date: null,
    end_time: null,
    url: null,
    parent_id: null,
    duration_minutes: 60,
    source: 'NOTION',
  },
  {
    id: 'local-1',
    title: 'Buy coffee beans',
    note: 'Ethiopian light roast',
    status: 'INBOX',
    area: 'Life',
    type: 'Task',
    topics: ['shopping'],
    flags: [],
    fkw: [],
    prefs: [],
    start_date: '2026-12-14',
    start_time: null,
    end_date: null,
    end_time: null,
    url: null,
    parent_id: null,
    duration_minutes: null,
    source: 'LOCAL',
  },
  {
    id: 'local-2',
    title: 'Write MCP tests',
    note: 'Verify auth and tools',
    status: 'Waiting',
    area: 'Work',
    type: 'Task',
    topics: ['mcp'],
    flags: [],
    fkw: [],
    prefs: [],
    start_date: '2026-12-15',
    start_time: null,
    end_date: null,
    end_time: null,
    url: null,
    parent_id: 'notion-1',
    duration_minutes: 30,
    source: 'LOCAL',
  },
];

describe('Atlas MCP Server (/mcp)', () => {
  const originalAtlasApiKey = process.env.ATLAS_API_KEY;
  const originalMcpApiKey = process.env.MCP_API_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ATLAS_API_KEY = 'atlas-secret-key';
    delete process.env.MCP_API_KEY;
  });

  afterEach(() => {
    if (originalAtlasApiKey === undefined) {
      delete process.env.ATLAS_API_KEY;
    } else {
      process.env.ATLAS_API_KEY = originalAtlasApiKey;
    }
    if (originalMcpApiKey === undefined) {
      delete process.env.MCP_API_KEY;
    } else {
      process.env.MCP_API_KEY = originalMcpApiKey;
    }
  });

  describe('authentication and HTTP methods', () => {
    it('rejects unauthenticated requests with 401 and WWW-Authenticate header', async () => {
      const app = createTestApp();
      const res = await postRpc(app, {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-03-26',
          capabilities: {},
          clientInfo: { name: 'test-client', version: '1.0.0' },
        },
      });

      expect(res.status).toBe(401);
      expect(res.headers.get('www-authenticate')).toContain('Bearer');
      const json = await readJson(res);
      expect(json.error?.message).toBe('Unauthorized');
    });

    it('authenticates with Authorization Bearer header using ATLAS_API_KEY fallback', async () => {
      const app = createTestApp();
      const res = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 1,
          method: 'initialize',
          params: {
            protocolVersion: '2025-03-26',
            capabilities: {},
            clientInfo: { name: 'test-client', version: '1.0.0' },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      expect(res.status).toBe(200);
      const json = await readJson<{ serverInfo: { name: string } }>(res);
      expect(json.result?.serverInfo.name).toBe('atlas-server');
    });

    it('authenticates with X-API-KEY header', async () => {
      const app = createTestApp();
      const res = await postRpc(
        app,
        { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
        { 'X-API-KEY': 'atlas-secret-key' },
      );

      expect(res.status).toBe(200);
      const json = await readJson<{ tools: unknown[] }>(res);
      expect(Array.isArray(json.result?.tools)).toBe(true);
    });

    it('prefers MCP_API_KEY over ATLAS_API_KEY when MCP_API_KEY is set', async () => {
      process.env.MCP_API_KEY = 'dedicated-mcp-key';
      const app = createTestApp();

      const atlasKeyRes = await postRpc(
        app,
        { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
        { Authorization: 'Bearer atlas-secret-key' },
      );
      expect(atlasKeyRes.status).toBe(401);

      const mcpKeyRes = await postRpc(
        app,
        { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
        { Authorization: 'Bearer dedicated-mcp-key' },
      );
      expect(mcpKeyRes.status).toBe(200);
    });

    it('returns 405 Method Not Allowed for GET and DELETE on stateless /mcp', async () => {
      const app = createTestApp();

      const getRes = await app.request('/mcp', {
        method: 'GET',
        headers: { Authorization: 'Bearer atlas-secret-key' },
      });
      expect(getRes.status).toBe(405);
      expect(getRes.headers.get('allow')).toBe('POST');

      const deleteRes = await app.request('/mcp', {
        method: 'DELETE',
        headers: { Authorization: 'Bearer atlas-secret-key' },
      });
      expect(deleteRes.status).toBe(405);
      expect(deleteRes.headers.get('allow')).toBe('POST');
    });
  });

  describe('read-only Pieces tools', () => {
    it('exposes only read-only Pieces tools', async () => {
      const app = createTestApp();
      const res = await postRpc(
        app,
        { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      expect(res.status).toBe(200);
      const json = await readJson<{
        tools: Array<{
          name: string;
          annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
        }>;
      }>(res);
      const tools = json.result?.tools ?? [];

      expect(tools.map((tool) => tool.name).sort()).toEqual([
        'get_piece',
        'get_piece_blocks',
        'get_pieces_sync_status',
        'list_pieces',
      ]);

      for (const tool of tools) {
        expect(tool.annotations?.readOnlyHint).toBe(true);
        expect(tool.annotations?.destructiveHint).toBe(false);
      }
    });

    it('list_pieces forwards filters and applies source, query, and pagination', async () => {
      getPiecesFromCacheMock.mockResolvedValue(samplePieces);
      const app = createTestApp();

      const res = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 10,
          method: 'tools/call',
          params: {
            name: 'list_pieces',
            arguments: {
              area: 'Work',
              excludeStatus: ['Done', 'Canceled'],
              query: 'mcp',
              limit: 1,
              offset: 0,
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      expect(res.status).toBe(200);
      expect(getPiecesFromCacheMock).toHaveBeenCalledWith({
        area: 'Work',
        type: undefined,
        status: undefined,
        excludeStatus: ['Done', 'Canceled'],
        flags: undefined,
        topics: undefined,
        beforeDate: undefined,
        afterDate: undefined,
        parentId: undefined,
      });

      const json = await readJson<ToolCallResult>(res);
      expect(json.result?.isError).toBeUndefined();
      const payload = JSON.parse(json.result!.content[0].text);
      expect(payload.total).toBe(2);
      expect(payload.count).toBe(1);
      expect(payload.hasMore).toBe(true);
      expect(payload.pieces[0].id).toBe('notion-1');
    });

    it('list_pieces filters by source', async () => {
      getPiecesFromCacheMock.mockResolvedValue(samplePieces);
      const app = createTestApp();

      const res = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 11,
          method: 'tools/call',
          params: {
            name: 'list_pieces',
            arguments: {
              source: 'LOCAL',
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      const json = await readJson<ToolCallResult>(res);
      const payload = JSON.parse(json.result!.content[0].text);
      expect(payload.total).toBe(2);
      expect(payload.pieces.map((p: { id: string }) => p.id)).toEqual([
        'local-1',
        'local-2',
      ]);
    });

    it('get_piece returns piece and optional children, or error when missing', async () => {
      getPieceByIdMock.mockResolvedValueOnce(samplePieces[0]);
      getPiecesFromCacheMock.mockResolvedValueOnce([samplePieces[2]]);
      const app = createTestApp();

      const foundRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 12,
          method: 'tools/call',
          params: {
            name: 'get_piece',
            arguments: {
              id: 'notion-1',
              includeChildren: true,
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      const foundJson = await readJson<ToolCallResult>(foundRes);
      const foundPayload = JSON.parse(foundJson.result!.content[0].text);
      expect(foundPayload.piece.id).toBe('notion-1');
      expect(foundPayload.children).toHaveLength(1);
      expect(foundPayload.children[0].id).toBe('local-2');

      getPieceByIdMock.mockResolvedValueOnce(null);
      const missingRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 13,
          method: 'tools/call',
          params: {
            name: 'get_piece',
            arguments: { id: 'missing-id' },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      const missingJson = await readJson<ToolCallResult>(missingRes);
      expect(missingJson.result?.isError).toBe(true);
      expect(missingJson.result?.content[0].text).toContain('Piece not found');
    });

    it('get_piece_blocks reads Notion blocks and rejects LOCAL pieces', async () => {
      const app = createTestApp();

      getPieceByIdMock.mockResolvedValueOnce(samplePieces[0]);
      getPieceBlocksMock.mockResolvedValueOnce([
        { id: 'block-1', type: 'paragraph' },
      ]);

      const notionRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 14,
          method: 'tools/call',
          params: {
            name: 'get_piece_blocks',
            arguments: { id: 'notion-1', depth: 2 },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      expect(getPieceBlocksMock).toHaveBeenCalledWith('notion-1', 2);
      const notionJson = await readJson<ToolCallResult>(notionRes);
      expect(notionJson.result?.isError).toBeUndefined();
      const notionPayload = JSON.parse(notionJson.result!.content[0].text);
      expect(notionPayload.depth).toBe(2);
      expect(notionPayload.blocks).toEqual([{ id: 'block-1', type: 'paragraph' }]);

      getPieceByIdMock.mockResolvedValueOnce(samplePieces[1]);
      const localRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 15,
          method: 'tools/call',
          params: {
            name: 'get_piece_blocks',
            arguments: { id: 'local-1' },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      const localJson = await readJson<ToolCallResult>(localRes);
      expect(localJson.result?.isError).toBe(true);
      expect(localJson.result?.content[0].text).toContain('Only Notion pieces');
      expect(getPieceBlocksMock).toHaveBeenCalledTimes(1);
    });

    it('get_pieces_sync_status returns lastSyncTime', async () => {
      getLastSyncTimeMock.mockResolvedValueOnce('2026-12-13T12:00:00.000Z');
      const app = createTestApp();

      const res = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 16,
          method: 'tools/call',
          params: {
            name: 'get_pieces_sync_status',
            arguments: {},
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      const json = await readJson<ToolCallResult>(res);
      const payload = JSON.parse(json.result!.content[0].text);
      expect(payload).toEqual({ lastSyncTime: '2026-12-13T12:00:00.000Z' });
    });
  });
});
