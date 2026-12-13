import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { PieceSourceSchema, PieceStatusSchema } from '../models/piece.model';
import * as pieceService from '../services/piece.service';
import * as syncService from '../services/sync.service';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

const PieceAreaSchema = z.enum(['Work', 'Life']);
const PieceTypeSchema = z.enum(['Task', 'Note', 'Event', 'Memo']);

const toJsonTextResult = (payload: unknown) => ({
  content: [
    {
      type: 'text' as const,
      text: JSON.stringify(payload, null, 2),
    },
  ],
});

const toErrorResult = (message: string) => ({
  isError: true,
  content: [
    {
      type: 'text' as const,
      text: message,
    },
  ],
});

/** Read-only の Pieces 参照ツールを MCP サーバーへ登録する。 */
export const registerPieceTools = (server: McpServer) => {
  server.registerTool(
    'list_pieces',
    {
      title: 'List Pieces',
      description:
        'List and filter Atlas Pieces (tasks, notes, events, memos) from Notion cache and local DB. Read-only.',
      inputSchema: {
        area: PieceAreaSchema.optional().describe('Filter by area (Work or Life)'),
        type: PieceTypeSchema.optional().describe(
          'Filter by piece type (Task, Note, Event, Memo)',
        ),
        status: PieceStatusSchema.optional().describe('Filter by exact status'),
        excludeStatus: z
          .array(PieceStatusSchema)
          .optional()
          .describe('Exclude pieces matching any of these statuses'),
        source: PieceSourceSchema.optional().describe(
          'Filter by source (NOTION or LOCAL)',
        ),
        flags: z
          .array(z.string().min(1))
          .optional()
          .describe('Filter pieces that have any of the given flags'),
        topics: z
          .array(z.string().min(1))
          .optional()
          .describe('Filter pieces that have any of the given topics'),
        beforeDate: z
          .string()
          .regex(DATE_PATTERN, 'beforeDate must be YYYY-MM-DD')
          .optional()
          .describe('Filter pieces with start_date strictly before this date (YYYY-MM-DD)'),
        afterDate: z
          .string()
          .regex(DATE_PATTERN, 'afterDate must be YYYY-MM-DD')
          .optional()
          .describe('Filter pieces with start_date strictly after this date (YYYY-MM-DD)'),
        parentId: z
          .string()
          .min(1)
          .optional()
          .describe('Filter child pieces belonging to the specified parent piece ID'),
        query: z
          .string()
          .trim()
          .min(1)
          .optional()
          .describe('Case-insensitive substring search across title and note'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(MAX_LIMIT)
          .optional()
          .describe(`Maximum number of pieces to return (default ${DEFAULT_LIMIT}, max ${MAX_LIMIT})`),
        offset: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe('Number of matching pieces to skip for pagination (default 0)'),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      const pieces = await pieceService.getPiecesFromCache({
        area: args.area,
        type: args.type,
        status: args.status,
        excludeStatus: args.excludeStatus,
        flags: args.flags,
        topics: args.topics,
        beforeDate: args.beforeDate,
        afterDate: args.afterDate,
        parentId: args.parentId,
      });

      let filtered = pieces || [];

      if (args.source) {
        filtered = filtered.filter((piece) => piece.source === args.source);
      }

      if (args.query) {
        const needle = args.query.toLowerCase();
        filtered = filtered.filter(
          (piece) =>
            piece.title.toLowerCase().includes(needle) ||
            (piece.note ?? '').toLowerCase().includes(needle),
        );
      }

      const limit = args.limit ?? DEFAULT_LIMIT;
      const offset = args.offset ?? 0;
      const total = filtered.length;
      const paged = filtered.slice(offset, offset + limit);

      return toJsonTextResult({
        total,
        count: paged.length,
        offset,
        limit,
        hasMore: offset + paged.length < total,
        pieces: paged,
      });
    },
  );

  server.registerTool(
    'get_piece',
    {
      title: 'Get Piece',
      description:
        'Get a single Atlas Piece by ID, optionally including its direct child pieces. Read-only.',
      inputSchema: {
        id: z.string().min(1).describe('Piece ID (UUID for LOCAL, page ID for NOTION)'),
        includeChildren: z
          .boolean()
          .optional()
          .describe('When true, also return direct child pieces with parent_id === id'),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ id, includeChildren }) => {
      const piece = await pieceService.getPieceById(id);
      if (!piece) {
        return toErrorResult(`Piece not found: ${id}`);
      }

      if (includeChildren) {
        const children = await pieceService.getPiecesFromCache({ parentId: id });
        return toJsonTextResult({
          piece,
          children: children || [],
        });
      }

      return toJsonTextResult({ piece });
    },
  );

  server.registerTool(
    'get_piece_blocks',
    {
      title: 'Get Piece Blocks',
      description:
        'Read Notion page body blocks for a Notion-backed Piece. Read-only.',
      inputSchema: {
        id: z.string().min(1).describe('Notion Piece ID'),
        depth: z
          .number()
          .int()
          .min(1)
          .max(3)
          .optional()
          .describe('Nested block traversal depth (1 to 3, default 1)'),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ id, depth }) => {
      const piece = await pieceService.getPieceById(id);
      if (!piece) {
        return toErrorResult(`Piece not found: ${id}`);
      }
      if (piece.source !== 'NOTION') {
        return toErrorResult(
          `Only Notion pieces support body blocks (piece ${id} has source ${piece.source}).`,
        );
      }

      const resolvedDepth = depth ?? 1;
      const blocks = await pieceService.getPieceBlocks(id, resolvedDepth);
      return toJsonTextResult({
        pieceId: id,
        depth: resolvedDepth,
        blocks,
      });
    },
  );

  server.registerTool(
    'get_pieces_sync_status',
    {
      title: 'Get Pieces Sync Status',
      description:
        'Get the last Notion-to-Atlas Pieces cache sync timestamp. Read-only.',
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      const lastSyncTime = await syncService.getLastSyncTime();
      return toJsonTextResult({ lastSyncTime });
    },
  );
};
