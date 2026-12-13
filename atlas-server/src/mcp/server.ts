import { Context, Hono } from 'hono';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { mcpAuthMiddleware } from './auth';
import { registerPieceTools } from './pieces.tools';

/** Atlas Read-only MCP サーバーのインスタンスを生成する。 */
export const createAtlasMcpServer = () => {
  const server = new McpServer({
    name: 'atlas-server',
    version: '1.0.0',
  });

  registerPieceTools(server);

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
