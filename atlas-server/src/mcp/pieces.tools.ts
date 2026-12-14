import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  AppendPieceBlocksSchema,
  PIECE_NOTE_MAX_LENGTH,
  PieceSchema,
  PieceSourceSchema,
  PieceStatusSchema,
  UpdatePieceRequestSchema,
} from '../models/piece.model';
import * as pieceService from '../services/piece.service';
import * as syncService from '../services/sync.service';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?$/;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

const PieceAreaSchema = z.enum(['Work', 'Life']);
const PieceTypeSchema = z.enum(['Task', 'Note', 'Event', 'Memo']);

const nullableDateSchema = z
  .string()
  .regex(DATE_PATTERN, 'Date must be YYYY-MM-DD')
  .nullable()
  .optional();

const nullableTimeSchema = z
  .string()
  .regex(TIME_PATTERN, 'Time must be HH:mm or HH:mm:ss')
  .nullable()
  .optional();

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

const formatZodError = (error: z.ZodError) =>
  error.issues
    .map((issue) =>
      issue.path.length > 0
        ? `${issue.path.join('.')}: ${issue.message}`
        : issue.message,
    )
    .join('; ');

/** Read-only の Pieces 参照ツールを MCP サーバーへ登録する。 */
export const registerPieceTools = (server: McpServer) => {
  server.registerTool(
    'list_pieces',
    {
      title: 'List Pieces',
      description:
        'List and filter Atlas Pieces (tasks, notes, events, memos) from Notion cache and local DB. List items omit LOCAL body text and include has_body; query searches across title, note, and LOCAL body. Read-only.',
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
          .describe(
            'Case-insensitive substring search across title, note, and LOCAL piece body',
          ),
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
        query: args.query,
      });

      let filtered = pieces || [];

      if (args.source) {
        filtered = filtered.filter((piece) => piece.source === args.source);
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
        'Get a single Atlas Piece by ID (includes full Markdown body for LOCAL pieces), optionally including its direct child pieces. Read-only.',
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
          `Only Notion pieces support body blocks (piece ${id} has source ${piece.source}). Use get_piece to read LOCAL Markdown body.`,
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

/**
 * Pieces の書き込みツール（作成・更新・本文追記）を MCP サーバーへ登録する。
 * `MCP_ALLOW_WRITE=true` のときのみ呼び出される（削除ツールは提供しない）。
 */
export const registerPieceWriteTools = (server: McpServer) => {
  server.registerTool(
    'create_piece',
    {
      title: 'Create Piece',
      description:
        'Create a new Atlas Piece in LOCAL DB or NOTION (defaults to LOCAL). Supports Markdown body for LOCAL pieces. Requires MCP_ALLOW_WRITE=true.',
      inputSchema: {
        title: z.string().min(1).describe('Piece title (required)'),
        note: z
          .string()
          .max(PIECE_NOTE_MAX_LENGTH)
          .nullable()
          .optional()
          .describe(`Short note (max ${PIECE_NOTE_MAX_LENGTH} characters)`),
        body: z
          .string()
          .optional()
          .describe('Long-form Markdown body (LOCAL pieces only)'),
        status: PieceStatusSchema.optional().describe(
          'Initial status (defaults to INBOX)',
        ),
        source: PieceSourceSchema.optional().describe(
          'Storage target: LOCAL or NOTION (defaults to LOCAL)',
        ),
        area: PieceAreaSchema.optional().describe(
          'Area: Work or Life (defaults to Work)',
        ),
        type: PieceTypeSchema.optional().describe(
          'Piece type: Task, Note, Event, or Memo (defaults to Task)',
        ),
        start_date: nullableDateSchema.describe('Start date (YYYY-MM-DD or null)'),
        start_time: nullableTimeSchema.describe('Start time (HH:mm[:ss] or null)'),
        end_date: nullableDateSchema.describe('End date (YYYY-MM-DD or null)'),
        end_time: nullableTimeSchema.describe('End time (HH:mm[:ss] or null)'),
        topics: z.array(z.string()).optional().describe('Topic tags'),
        flags: z.array(z.string()).optional().describe('Flag tags'),
        fkw: z.array(z.string()).optional().describe('FKW tags'),
        prefs: z.array(z.string()).optional().describe('Prefecture tags'),
        url: z
          .string()
          .nullable()
          .optional()
          .describe('Optional HTTP(S) URL associated with the piece'),
        parent_id: z
          .string()
          .nullable()
          .optional()
          .describe('Optional parent Piece ID'),
        duration_minutes: z
          .number()
          .int()
          .min(0)
          .nullable()
          .optional()
          .describe('Duration in minutes (>= 0 or null)'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async (args) => {
      const targetSource = args.source ?? 'LOCAL';
      if (targetSource !== 'LOCAL' && args.body !== undefined) {
        return toErrorResult(
          'SQL body is only supported when creating LOCAL pieces. Create the NOTION piece first and use append_piece_body.',
        );
      }

      const validation = PieceSchema.safeParse({
        ...args,
        source: targetSource,
      });
      if (!validation.success) {
        return toErrorResult(
          `Invalid piece payload: ${formatZodError(validation.error)}`,
        );
      }

      const createdPiece = await pieceService.createNewPiece(validation.data);
      return toJsonTextResult({ piece: createdPiece });
    },
  );

  server.registerTool(
    'update_piece',
    {
      title: 'Update Piece',
      description:
        'Partially update an existing Atlas Piece by ID (LOCAL or NOTION). Supports updating Markdown body on LOCAL pieces; omit body to keep it unchanged. Requires MCP_ALLOW_WRITE=true.',
      inputSchema: {
        id: z.string().min(1).describe('Piece ID to update'),
        title: z.string().min(1).optional().describe('Updated title'),
        note: z
          .string()
          .max(PIECE_NOTE_MAX_LENGTH)
          .nullable()
          .optional()
          .describe(`Updated short note (max ${PIECE_NOTE_MAX_LENGTH} characters)`),
        body: z
          .string()
          .optional()
          .describe(
            'Updated full Markdown body (LOCAL pieces only; omit to keep existing body unchanged)',
          ),
        status: PieceStatusSchema.optional().describe('Updated status'),
        area: PieceAreaSchema.optional().describe('Updated area (Work or Life)'),
        type: PieceTypeSchema.optional().describe(
          'Updated type (Task, Note, Event, or Memo)',
        ),
        start_date: nullableDateSchema.describe('Start date (YYYY-MM-DD or null)'),
        start_time: nullableTimeSchema.describe('Start time (HH:mm[:ss] or null)'),
        end_date: nullableDateSchema.describe('End date (YYYY-MM-DD or null)'),
        end_time: nullableTimeSchema.describe('End time (HH:mm[:ss] or null)'),
        topics: z.array(z.string()).optional().describe('Updated topic tags'),
        flags: z.array(z.string()).optional().describe('Updated flag tags'),
        fkw: z.array(z.string()).optional().describe('Updated FKW tags'),
        prefs: z.array(z.string()).optional().describe('Updated prefecture tags'),
        url: z
          .string()
          .nullable()
          .optional()
          .describe('Updated URL (or null / empty string to clear)'),
        parent_id: z
          .string()
          .nullable()
          .optional()
          .describe('Updated parent Piece ID (or null to clear)'),
        duration_minutes: z
          .number()
          .int()
          .min(0)
          .nullable()
          .optional()
          .describe(
            'Absolute duration in minutes (mutually exclusive with duration_minutes_delta)',
          ),
        duration_minutes_delta: z
          .number()
          .int()
          .min(1)
          .optional()
          .describe(
            'Minutes to add to current duration_minutes (mutually exclusive with duration_minutes)',
          ),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ id, ...updates }) => {
      const existingPiece = await pieceService.getPieceById(id);
      if (!existingPiece) {
        return toErrorResult(`Piece not found: ${id}`);
      }

      if (existingPiece.source !== 'LOCAL' && updates.body !== undefined) {
        return toErrorResult(
          'SQL body updates are only supported for LOCAL pieces. Use append_piece_body for NOTION pieces.',
        );
      }

      const validation = UpdatePieceRequestSchema.safeParse(updates);
      if (!validation.success) {
        return toErrorResult(
          `Invalid update payload: ${formatZodError(validation.error)}`,
        );
      }

      try {
        const updatedPiece = await pieceService.updatePiece(id, validation.data);
        await pieceService.checkSiblingTaskState(id);
        return toJsonTextResult({ piece: updatedPiece });
      } catch (error) {
        if (error instanceof pieceService.PieceServiceError) {
          return toErrorResult(error.message);
        }
        throw error;
      }
    },
  );

  server.registerTool(
    'append_piece_body',
    {
      title: 'Append Piece Body',
      description:
        'Append Markdown or paragraph entries to the end of a Piece body. Automatically routes LOCAL pieces to SQL Markdown append and NOTION pieces to Notion block append. Requires MCP_ALLOW_WRITE=true.',
      inputSchema: {
        id: z.string().min(1).describe('Piece ID (LOCAL or NOTION)'),
        markdown: z
          .string()
          .optional()
          .describe(
            'Markdown text to append (mutually exclusive with paragraphs)',
          ),
        paragraphs: z
          .array(
            z.object({
              timestamp: z
                .string()
                .trim()
                .max(40)
                .optional()
                .describe('Optional bold timestamp prefix'),
              content: z.string().trim().min(1).describe('Paragraph body text'),
            }),
          )
          .min(1)
          .max(100)
          .optional()
          .describe(
            'Paragraph items to append (mutually exclusive with markdown)',
          ),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ id, markdown, paragraphs }) => {
      const hasMarkdown = markdown !== undefined;
      const hasParagraphs = paragraphs !== undefined;

      if (hasMarkdown === hasParagraphs) {
        return toErrorResult(
          'Specify exactly one of "markdown" or "paragraphs".',
        );
      }

      const validation = AppendPieceBlocksSchema.safeParse(
        hasMarkdown ? { markdown } : { paragraphs },
      );
      if (!validation.success) {
        return toErrorResult(
          `Invalid body payload: ${formatZodError(validation.error)}`,
        );
      }

      const piece = await pieceService.getPieceById(id);
      if (!piece) {
        return toErrorResult(`Piece not found: ${id}`);
      }

      try {
        if (piece.source === 'LOCAL') {
          const updatedPiece = await pieceService.appendLocalPieceBody(
            id,
            validation.data,
          );
          return toJsonTextResult({
            pieceId: id,
            source: 'LOCAL',
            body: updatedPiece.body,
          });
        }

        const blocks =
          'markdown' in validation.data
            ? await pieceService.appendPieceMarkdownBlocks(
                id,
                validation.data.markdown,
              )
            : await pieceService.appendPieceBlocks(
                id,
                validation.data.paragraphs,
              );
        return toJsonTextResult({
          pieceId: id,
          source: 'NOTION',
          appendedCount: blocks.length,
          blocks,
        });
      } catch (error) {
        if (error instanceof pieceService.PieceServiceError) {
          return toErrorResult(error.message);
        }
        throw error;
      }
    },
  );
};
