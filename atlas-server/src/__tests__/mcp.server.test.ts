import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Hono } from 'hono';

const {
  MockPieceServiceError,
  getPiecesFromCacheMock,
  getPieceByIdMock,
  getPieceBlocksMock,
  createNewPieceMock,
  updatePieceMock,
  checkSiblingTaskStateMock,
  appendPieceBlocksMock,
  appendPieceMarkdownBlocksMock,
  appendLocalPieceBodyMock,
  getLastSyncTimeMock,
} = vi.hoisted(() => {
  class MockPieceServiceError extends Error {
    constructor(
      public readonly status: 400 | 404,
      message: string,
    ) {
      super(message);
    }
  }

  return {
    MockPieceServiceError,
    getPiecesFromCacheMock: vi.fn(),
    getPieceByIdMock: vi.fn(),
    getPieceBlocksMock: vi.fn(),
    createNewPieceMock: vi.fn(),
    updatePieceMock: vi.fn(),
    checkSiblingTaskStateMock: vi.fn(),
    appendPieceBlocksMock: vi.fn(),
    appendPieceMarkdownBlocksMock: vi.fn(),
    appendLocalPieceBodyMock: vi.fn(),
    getLastSyncTimeMock: vi.fn(),
  };
});

vi.mock('../services/piece.service', () => ({
  PieceServiceError: MockPieceServiceError,
  getPiecesFromCache: getPiecesFromCacheMock,
  getPieceById: getPieceByIdMock,
  getPieceBlocks: getPieceBlocksMock,
  createNewPiece: createNewPieceMock,
  updatePiece: updatePieceMock,
  checkSiblingTaskState: checkSiblingTaskStateMock,
  appendPieceBlocks: appendPieceBlocksMock,
  appendPieceMarkdownBlocks: appendPieceMarkdownBlocksMock,
  appendLocalPieceBody: appendLocalPieceBodyMock,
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
  const originalMcpAllowWrite = process.env.MCP_ALLOW_WRITE;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ATLAS_API_KEY = 'atlas-secret-key';
    delete process.env.MCP_API_KEY;
    delete process.env.MCP_ALLOW_WRITE;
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
    if (originalMcpAllowWrite === undefined) {
      delete process.env.MCP_ALLOW_WRITE;
    } else {
      process.env.MCP_ALLOW_WRITE = originalMcpAllowWrite;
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

    it('list_pieces forwards filters including query to DB and applies source and pagination', async () => {
      getPiecesFromCacheMock.mockResolvedValue([samplePieces[0], samplePieces[2]]);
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
        query: 'mcp',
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

  describe('write tools toggle (MCP_ALLOW_WRITE)', () => {
    it('blocks write tool calls when MCP_ALLOW_WRITE is unset or false', async () => {
      process.env.MCP_ALLOW_WRITE = 'false';
      const app = createTestApp();

      const res = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 20,
          method: 'tools/call',
          params: {
            name: 'create_piece',
            arguments: { title: 'Should not be created' },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      expect(res.status).toBe(200);
      const json = await readJson<ToolCallResult>(res);
      expect(json.error?.code ?? (json.result?.isError ? -1 : 0)).not.toBe(0);
      expect(createNewPieceMock).not.toHaveBeenCalled();
    });

    it('exposes create_piece, update_piece, and append_piece_body (without delete) when MCP_ALLOW_WRITE=true', async () => {
      process.env.MCP_ALLOW_WRITE = 'true';
      const app = createTestApp();

      const res = await postRpc(
        app,
        { jsonrpc: '2.0', id: 21, method: 'tools/list', params: {} },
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
        'append_piece_body',
        'create_piece',
        'get_piece',
        'get_piece_blocks',
        'get_pieces_sync_status',
        'list_pieces',
        'update_piece',
      ]);

      const writeToolNames = new Set([
        'create_piece',
        'update_piece',
        'append_piece_body',
      ]);
      for (const tool of tools) {
        expect(tool.annotations?.destructiveHint).toBe(false);
        expect(tool.annotations?.readOnlyHint).toBe(
          !writeToolNames.has(tool.name),
        );
      }
    });

    it('create_piece supports LOCAL body, rejects body for NOTION, and validates input', async () => {
      process.env.MCP_ALLOW_WRITE = 'true';
      const created = {
        ...samplePieces[1],
        id: 'local-new',
        title: 'New Task',
        body: '## Spec\nDetails',
      };
      createNewPieceMock.mockResolvedValueOnce(created);
      const app = createTestApp();

      const res = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 22,
          method: 'tools/call',
          params: {
            name: 'create_piece',
            arguments: {
              title: 'New Task',
              area: 'Work',
              topics: ['mcp'],
              body: '## Spec\nDetails',
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      expect(createNewPieceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'New Task',
          source: 'LOCAL',
          area: 'Work',
          status: 'INBOX',
          type: 'Task',
          topics: ['mcp'],
          body: '## Spec\nDetails',
        }),
      );
      const json = await readJson<ToolCallResult>(res);
      expect(json.result?.isError).toBeUndefined();
      const payload = JSON.parse(json.result!.content[0].text);
      expect(payload.piece.id).toBe('local-new');

      const notionBodyRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 220,
          method: 'tools/call',
          params: {
            name: 'create_piece',
            arguments: {
              title: 'Notion With Body',
              source: 'NOTION',
              body: 'not supported on create',
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );
      const notionBodyJson = await readJson<ToolCallResult>(notionBodyRes);
      expect(notionBodyJson.result?.isError).toBe(true);
      expect(notionBodyJson.result?.content[0].text).toContain(
        'SQL body is only supported',
      );

      const invalidRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 23,
          method: 'tools/call',
          params: {
            name: 'create_piece',
            arguments: {
              title: 'Bad URL Task',
              url: 'not-a-valid-url',
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      const invalidJson = await readJson<ToolCallResult>(invalidRes);
      expect(invalidJson.result?.isError).toBe(true);
      expect(invalidJson.result?.content[0].text).toContain('Invalid piece payload');
      expect(createNewPieceMock).toHaveBeenCalledTimes(1);
    });

    it('update_piece updates LOCAL body, rejects body update on NOTION, and validates inputs', async () => {
      process.env.MCP_ALLOW_WRITE = 'true';
      const updated = {
        ...samplePieces[1],
        status: 'Done',
        body: '# Updated Body',
        duration_minutes: 30,
      };
      getPieceByIdMock.mockResolvedValueOnce(samplePieces[1]);
      updatePieceMock.mockResolvedValueOnce(updated);
      checkSiblingTaskStateMock.mockResolvedValueOnce(false);
      const app = createTestApp();

      const res = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 24,
          method: 'tools/call',
          params: {
            name: 'update_piece',
            arguments: {
              id: 'local-1',
              status: 'Done',
              body: '# Updated Body',
              duration_minutes_delta: 30,
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      expect(updatePieceMock).toHaveBeenCalledWith('local-1', {
        status: 'Done',
        body: '# Updated Body',
        duration_minutes_delta: 30,
      });
      expect(checkSiblingTaskStateMock).toHaveBeenCalledWith('local-1');
      const json = await readJson<ToolCallResult>(res);
      expect(json.result?.isError).toBeUndefined();
      const payload = JSON.parse(json.result!.content[0].text);
      expect(payload.piece.body).toBe('# Updated Body');

      getPieceByIdMock.mockResolvedValueOnce(samplePieces[0]);
      const notionBodyRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 240,
          method: 'tools/call',
          params: {
            name: 'update_piece',
            arguments: {
              id: 'notion-1',
              body: 'cannot overwrite notion via SQL body',
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );
      const notionBodyJson = await readJson<ToolCallResult>(notionBodyRes);
      expect(notionBodyJson.result?.isError).toBe(true);
      expect(notionBodyJson.result?.content[0].text).toContain(
        'SQL body updates are only supported for LOCAL pieces',
      );

      getPieceByIdMock.mockResolvedValueOnce(samplePieces[0]);
      const conflictRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 25,
          method: 'tools/call',
          params: {
            name: 'update_piece',
            arguments: {
              id: 'notion-1',
              duration_minutes: 60,
              duration_minutes_delta: 10,
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );
      const conflictJson = await readJson<ToolCallResult>(conflictRes);
      expect(conflictJson.result?.isError).toBe(true);
      expect(conflictJson.result?.content[0].text).toContain(
        'Invalid update payload',
      );

      getPieceByIdMock.mockResolvedValueOnce(null);
      const missingRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 26,
          method: 'tools/call',
          params: {
            name: 'update_piece',
            arguments: { id: 'missing-id', status: 'Done' },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );
      const missingJson = await readJson<ToolCallResult>(missingRes);
      expect(missingJson.result?.isError).toBe(true);
      expect(missingJson.result?.content[0].text).toContain('Piece not found');
    });

    it('append_piece_body routes LOCAL to SQL append and NOTION to Notion blocks', async () => {
      process.env.MCP_ALLOW_WRITE = 'true';
      const app = createTestApp();

      getPieceByIdMock.mockResolvedValueOnce(samplePieces[1]);
      appendLocalPieceBodyMock.mockResolvedValueOnce({
        ...samplePieces[1],
        body: 'Existing\n\n## Added\nFrom MCP',
      });
      const localRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 27,
          method: 'tools/call',
          params: {
            name: 'append_piece_body',
            arguments: {
              id: 'local-1',
              markdown: '## Added\nFrom MCP',
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      expect(appendLocalPieceBodyMock).toHaveBeenCalledWith('local-1', {
        markdown: '## Added\nFrom MCP',
      });
      const localJson = await readJson<ToolCallResult>(localRes);
      expect(localJson.result?.isError).toBeUndefined();
      const localPayload = JSON.parse(localJson.result!.content[0].text);
      expect(localPayload).toEqual({
        pieceId: 'local-1',
        source: 'LOCAL',
        body: 'Existing\n\n## Added\nFrom MCP',
      });

      getPieceByIdMock.mockResolvedValueOnce(samplePieces[0]);
      appendPieceMarkdownBlocksMock.mockResolvedValueOnce([
        { id: 'b1', type: 'heading_2' },
        { id: 'b2', type: 'paragraph' },
      ]);
      const mdRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 28,
          method: 'tools/call',
          params: {
            name: 'append_piece_body',
            arguments: {
              id: 'notion-1',
              markdown: '## Memo\nHello from MCP',
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      expect(appendPieceMarkdownBlocksMock).toHaveBeenCalledWith(
        'notion-1',
        '## Memo\nHello from MCP',
      );
      const mdJson = await readJson<ToolCallResult>(mdRes);
      expect(mdJson.result?.isError).toBeUndefined();
      const mdPayload = JSON.parse(mdJson.result!.content[0].text);
      expect(mdPayload.source).toBe('NOTION');
      expect(mdPayload.appendedCount).toBe(2);

      getPieceByIdMock.mockResolvedValueOnce(samplePieces[0]);
      appendPieceBlocksMock.mockResolvedValueOnce([
        { id: 'b3', type: 'paragraph' },
      ]);
      const paraRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 29,
          method: 'tools/call',
          params: {
            name: 'append_piece_body',
            arguments: {
              id: 'notion-1',
              paragraphs: [{ timestamp: '10:00', content: 'Checked status' }],
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );

      expect(appendPieceBlocksMock).toHaveBeenCalledWith('notion-1', [
        { timestamp: '10:00', content: 'Checked status' },
      ]);
      const paraJson = await readJson<ToolCallResult>(paraRes);
      expect(paraJson.result?.isError).toBeUndefined();

      const bothRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 30,
          method: 'tools/call',
          params: {
            name: 'append_piece_body',
            arguments: {
              id: 'notion-1',
              markdown: 'Hi',
              paragraphs: [{ content: 'Hi' }],
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );
      const bothJson = await readJson<ToolCallResult>(bothRes);
      expect(bothJson.result?.isError).toBe(true);
      expect(bothJson.result?.content[0].text).toContain('Specify exactly one');

      getPieceByIdMock.mockResolvedValueOnce(null);
      const missingRes = await postRpc(
        app,
        {
          jsonrpc: '2.0',
          id: 31,
          method: 'tools/call',
          params: {
            name: 'append_piece_body',
            arguments: {
              id: 'missing-id',
              markdown: 'Test',
            },
          },
        },
        { Authorization: 'Bearer atlas-secret-key' },
      );
      const missingJson = await readJson<ToolCallResult>(missingRes);
      expect(missingJson.result?.isError).toBe(true);
      expect(missingJson.result?.content[0].text).toContain('Piece not found');
    });
  });
});
