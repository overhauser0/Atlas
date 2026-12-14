import { Context, Hono } from 'hono';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { mcpAuthMiddleware } from './auth';
import { registerPieceTools, registerPieceWriteTools } from './pieces.tools';

/**
 * MCP 経由の書き込み操作を許可するかどうかを判定する。
 * 環境変数 `MCP_ALLOW_WRITE` が `true`（大文字小文字無視）のときのみ有効。既定は `false`（Read-only）。
 */
export const isMcpWriteEnabled = (): boolean =>
  process.env.MCP_ALLOW_WRITE?.trim().toLowerCase() === 'true';

/** Atlas MCP サーバーのインスタンスを生成する。 */
export const createAtlasMcpServer = () => {
  const server = new McpServer({
    name: 'atlas-server',
    version: '1.0.0',
  });

  registerPieceTools(server);

  if (isMcpWriteEnabled()) {
    registerPieceWriteTools(server);
  }

  return server;
};

/**
 * ステートレスな Streamable HTTP MCP リクエストハンドラ。
 * POST のみ受け付け、GET/DELETE 等の他メソッドは 405 Method Not Allowed を返す。
 */
export const handleMcpRequest = async (c: Context) => {
  if (c.req.method !== 'POST') {
    c.header('Allow', 'POST');
    return c.json(
      {
        jsonrpc: '2.0',
        error: {
          code: -32000,
          message: 'Method not allowed.',
        },
        id: null,
      },
      405,
    );
  }

  const server = createAtlasMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    return await transport.handleRequest(c.req.raw);
  } catch (error) {
    console.error('[MCP] Failed to handle MCP request:', error);
    return c.json(
      {
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: 'Internal server error',
        },
        id: null,
      },
      500,
    );
  } finally {
    await transport.close();
    await server.close();
  }
};

/** 認証付き `/mcp` ルーターを作成する。 */
export const createMcpRouter = () => {
  const mcp = new Hono();
  mcp.use('*', mcpAuthMiddleware);
  mcp.all('/', handleMcpRequest);
  return mcp;
};
