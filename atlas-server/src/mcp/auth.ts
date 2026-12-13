import { Context, Next } from 'hono';
import { timingSafeCompare } from '../utils/utils';

/**
 * MCP リクエストの認証トークンをヘッダーから抽出する。
 * `Authorization: Bearer <token>` または `X-API-KEY: <token>` に対応する。
 */
export const extractMcpApiKey = (
  getHeader: (name: string) => string | undefined,
): string | undefined => {
  const authorization = getHeader('Authorization');
  if (authorization) {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]) {
      return match[1].trim();
    }
  }

  const apiKey = getHeader('X-API-KEY');
  return apiKey?.trim() || undefined;
};

/**
 * MCP 用の期待キーを取得する。
 * `MCP_API_KEY` が設定されている場合はそれを優先し、未設定時は `ATLAS_API_KEY` にフォールバックする。
 */
export const getExpectedMcpApiKey = (): string | undefined => {
  const mcpKey = process.env.MCP_API_KEY?.trim();
  if (mcpKey) return mcpKey;
  return process.env.ATLAS_API_KEY?.trim() || undefined;
};

/** `/mcp` 向け API キー認証ミドルウェア。 */
export const mcpAuthMiddleware = async (c: Context, next: Next) => {
  const providedKey = extractMcpApiKey((name) => c.req.header(name));
  const expectedKey = getExpectedMcpApiKey();

  if (!timingSafeCompare(providedKey, expectedKey)) {
    console.warn('[MCP Auth] Unauthorized MCP access attempt');
    c.header('WWW-Authenticate', 'Bearer realm="atlas-mcp"');
    return c.json(
      {
        jsonrpc: '2.0',
        error: {
          code: -32001,
          message: 'Unauthorized',
        },
        id: null,
      },
      401,
    );
  }

  await next();
};
