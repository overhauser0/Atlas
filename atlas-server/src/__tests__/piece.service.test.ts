import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  insertPiecePageMock,
  updatePiecePageMock,
  archivePiecePageMock,
  getPageBlocksMock,
  appendPageBlocksMock,
  appendPageParagraphBlocksMock,
  upsertNotionPieceCacheMock,
  updateNotionPieceCacheMock,
  updateLocalPieceMock,
  appendLocalPieceBodyMock,
  deleteNotionPieceCacheMock,
  deleteLocalPieceMock,
  getPieceByIdMock,
  getPiecesMock,
  rebindParentIdMock,
  insertLocalPieceMock,
  migrateLocalPieceLinksToNotionMock,
  migrateNotionPieceLinksToLocalMock,
  migrateLocalPieceAlbumToNotionMock,
  migrateNotionPieceAlbumToLocalMock,
  handleExternalPushMock,
  broadcastMock,
  importImageFromUrlMock,
  attachMediaAssetsToLocalPieceMock,
} = vi.hoisted(() => ({
  insertPiecePageMock: vi.fn(),
  updatePiecePageMock: vi.fn(),
  archivePiecePageMock: vi.fn(),
  getPageBlocksMock: vi.fn(),
  appendPageBlocksMock: vi.fn(),
  appendPageParagraphBlocksMock: vi.fn(),
  upsertNotionPieceCacheMock: vi.fn(),
  updateNotionPieceCacheMock: vi.fn(),
  updateLocalPieceMock: vi.fn(),
  appendLocalPieceBodyMock: vi.fn(),
  deleteNotionPieceCacheMock: vi.fn(),
  deleteLocalPieceMock: vi.fn(),
  getPieceByIdMock: vi.fn(),
  getPiecesMock: vi.fn(),
  rebindParentIdMock: vi.fn(),
  insertLocalPieceMock: vi.fn(),
  migrateLocalPieceLinksToNotionMock: vi.fn(),
  migrateNotionPieceLinksToLocalMock: vi.fn(),
  migrateLocalPieceAlbumToNotionMock: vi.fn(),
  migrateNotionPieceAlbumToLocalMock: vi.fn(),
  handleExternalPushMock: vi.fn(),
  broadcastMock: vi.fn(),
  importImageFromUrlMock: vi.fn(),
  attachMediaAssetsToLocalPieceMock: vi.fn(),
}));

vi.mock('../repositories/notion.repository', () => ({
  insertPiecePage: insertPiecePageMock,
  updatePiecePage: updatePiecePageMock,
  archivePiecePage: archivePiecePageMock,
  getPageBlocks: getPageBlocksMock,
  appendPageBlocks: appendPageBlocksMock,
  appendPageParagraphBlocks: appendPageParagraphBlocksMock,
}));

vi.mock('../repositories/piece.repository', () => ({
  upsertNotionPieceCache: upsertNotionPieceCacheMock,
  deleteNotionPieceCache: deleteNotionPieceCacheMock,
  deleteLocalPiece: deleteLocalPieceMock,
  getPieceById: getPieceByIdMock,
  getPieces: getPiecesMock,
  rebindParentId: rebindParentIdMock,
  insertLocalPiece: insertLocalPieceMock,
  insertBatchLocalPieces: vi.fn(),
  updateNotionPieceCache: updateNotionPieceCacheMock,
  updateLocalPiece: updateLocalPieceMock,
  appendLocalPieceBody: appendLocalPieceBodyMock,
  findOrphanedPieces: vi.fn(),
  clearParentIds: vi.fn(),
}));

vi.mock('../repositories/person.repository', () => ({
  migrateLocalPieceLinksToNotion: migrateLocalPieceLinksToNotionMock,
  migrateNotionPieceLinksToLocal: migrateNotionPieceLinksToLocalMock,
}));

vi.mock('../repositories/immich.repository', () => ({
  migrateLocalPieceAlbumToNotion: migrateLocalPieceAlbumToNotionMock,
  migrateNotionPieceAlbumToLocal: migrateNotionPieceAlbumToLocalMock,
}));

vi.mock('../services/notification.service', () => ({
  handleExternalPush: handleExternalPushMock,
}));

vi.mock('../services/media.service', () => ({
  importImageFromUrl: importImageFromUrlMock,
  attachMediaAssetsToLocalPiece: attachMediaAssetsToLocalPieceMock,
}));

vi.mock('../services/sync.service', () => ({
  syncNotionToLocal: vi.fn(),
}));

vi.mock('../utils/websocket', () => ({
  broadcast: broadcastMock,
}));

import {
  PieceServiceError,
  appendLocalPieceBody,
  appendPieceBlocks,
  appendPieceMarkdownBlocks,
  checkSiblingTaskStateByParentId,
  deletePiece,
  demoteNotionPiece,
  getPieceBlocks,
  promoteLocalPiece,
  updatePiece,
} from '../services/piece.service';
import {
  PIECE_NOTE_MAX_LENGTH,
  PieceSchema,
  UpdatePieceRequestSchema,
  type Piece,
} from '../models/piece.model';

const sampleLocalPiece: Piece = {
  id: 'local-1',
  title: 'Project Kickoff',
  note: 'Details',
  status: 'Going',
  source: 'LOCAL',
  area: 'Work',
  type: 'Task',
  topics: ['Planning'],
  flags: [],
  fkw: [],
  prefs: [],
  url: null,
  start_date: '2026-05-10',
  start_time: null,
  end_date: null,
  end_time: null,
  parent_id: null,
};

describe('piece.service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('checkSiblingTaskStateByParentId', () => {
    it('notifies when all subtasks are Done and parent is not Done', async () => {
      getPieceByIdMock.mockResolvedValue({
        id: 'parent-1',
        title: 'Release v2',
        status: 'Going',
        source: 'LOCAL',
      });
      getPiecesMock.mockResolvedValue([
        { id: 'c1', status: 'Done' },
        { id: 'c2', status: 'Done' },
      ]);

      const notified = await checkSiblingTaskStateByParentId('parent-1');

      expect(notified).toBe(true);
      expect(handleExternalPushMock).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'SubTasks Completed',
          note: 'Release v2の子タスクが全件完了しました',
          url: 'gleis://task/parent-1',
        }),
      );
    });

    it('returns false without notifying if any subtask is incomplete or parent is already Done', async () => {
      getPieceByIdMock.mockResolvedValueOnce({
        id: 'parent-1',
        title: 'Release v2',
        status: 'Going',
      });
      getPiecesMock.mockResolvedValueOnce([
        { id: 'c1', status: 'Done' },
        { id: 'c2', status: 'INBOX' },
      ]);

      expect(await checkSiblingTaskStateByParentId('parent-1')).toBe(false);
      expect(handleExternalPushMock).not.toHaveBeenCalled();

      getPieceByIdMock.mockResolvedValueOnce({
        id: 'parent-2',
        title: 'Done Parent',
        status: 'Done',
      });

      expect(await checkSiblingTaskStateByParentId('parent-2')).toBe(false);
      expect(getPiecesMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('promoteLocalPiece', () => {
    it('migrates person links and child parent_ids before deleting local piece', async () => {
      const callOrder: string[] = [];

      insertPiecePageMock.mockResolvedValue({ id: 'notion-new-1' });
      upsertNotionPieceCacheMock.mockImplementation(async () => {
        callOrder.push('upsertNotion');
        return { id: 'notion-new-1', source: 'NOTION' };
      });
      migrateLocalPieceLinksToNotionMock.mockImplementation(async () => {
        callOrder.push('migratePeople');
        return [{ id: 'link-1' }];
      });
      rebindParentIdMock.mockImplementation(async () => {
        callOrder.push('rebindChildren');
        return { localIds: ['local-child-1'], notionIds: ['notion-child-1'] };
      });
      updatePiecePageMock.mockImplementation(async () => {
        callOrder.push('updateNotionChild');
      });
      getPieceByIdMock.mockResolvedValue({ id: 'local-1', source: 'LOCAL' });
      deleteLocalPieceMock.mockImplementation(async () => {
        callOrder.push('deleteLocal');
      });

      const promoted = await promoteLocalPiece('local-1', sampleLocalPiece);

      expect(promoted).toEqual({ id: 'notion-new-1', source: 'NOTION' });
      expect(migrateLocalPieceLinksToNotionMock).toHaveBeenCalledWith(
        'local-1',
        'notion-new-1',
      );
      expect(rebindParentIdMock).toHaveBeenCalledWith(
        'local-1',
        'notion-new-1',
      );
      expect(updatePiecePageMock).toHaveBeenCalledWith('notion-child-1', {
        parent_id: 'notion-new-1',
      });
      expect(callOrder).toEqual([
        'upsertNotion',
        'migratePeople',
        'rebindChildren',
        'updateNotionChild',
        'deleteLocal',
      ]);
      const refreshPiecesCalls = broadcastMock.mock.calls.filter(
        ([msg]) => msg === JSON.stringify({ type: 'REFRESH_PIECES' }),
      );
      expect(refreshPiecesCalls).toHaveLength(1);
      expect(broadcastMock).toHaveBeenCalledWith(
        JSON.stringify({ type: 'REFRESH_PEOPLE' }),
      );
    });

    it('throws without deleting local piece if Notion upsert fails to return an id', async () => {
      insertPiecePageMock.mockResolvedValue({ id: 'notion-new-2' });
      upsertNotionPieceCacheMock.mockResolvedValue(undefined);

      await expect(
        promoteLocalPiece('local-1', sampleLocalPiece),
      ).rejects.toThrow('Failed to create Notion piece during promotion');

      expect(deleteLocalPieceMock).not.toHaveBeenCalled();
      expect(migrateLocalPieceLinksToNotionMock).not.toHaveBeenCalled();
      expect(broadcastMock).not.toHaveBeenCalled();
    });
  });

  describe('deletePiece', () => {
    it('archives Notion page and deletes cache when source is NOTION', async () => {
      getPieceByIdMock.mockResolvedValue({ id: 'n-1', source: 'NOTION' });

      const result = await deletePiece('n-1');

      expect(archivePiecePageMock).toHaveBeenCalledWith('n-1');
      expect(deleteNotionPieceCacheMock).toHaveBeenCalledWith('n-1');
      expect(deleteLocalPieceMock).not.toHaveBeenCalled();
      expect(result).toEqual({ success: true, id: 'n-1', source: 'NOTION' });
    });

    it('throws when target piece does not exist', async () => {
      getPieceByIdMock.mockResolvedValue(null);

      await expect(deletePiece('missing-id')).rejects.toThrow(
        'Piece with id missing-id not found',
      );
    });
  });

  describe('getPieceBlocks', () => {
    it('passes depth parameter through to notionRepository.getPageBlocks', async () => {
      const blocks = [{ id: 'b1', children_blocks: [{ id: 'c1' }] }];
      getPageBlocksMock.mockResolvedValue(blocks);

      const result = await getPieceBlocks('notion-1', 2);

      expect(getPageBlocksMock).toHaveBeenCalledWith('notion-1', 2);
      expect(result).toEqual(blocks);
    });
  });

  describe('appendPieceBlocks', () => {
    it('appends paragraph blocks when target piece is NOTION', async () => {
      getPieceByIdMock.mockResolvedValue({ id: 'notion-1', source: 'NOTION' });
      const created = [{ id: 'new-1', type: 'paragraph' }];
      appendPageParagraphBlocksMock.mockResolvedValue(created);

      const result = await appendPieceBlocks('notion-1', [
        { timestamp: '2026-11-24 14:30', content: 'Spark note' },
      ]);

      expect(appendPageParagraphBlocksMock).toHaveBeenCalledWith('notion-1', [
        { timestamp: '2026-11-24 14:30', content: 'Spark note' },
      ]);
      expect(result).toEqual(created);
    });

    it('throws 404 PieceServiceError when piece does not exist', async () => {
      getPieceByIdMock.mockResolvedValue(null);

      await expect(
        appendPieceBlocks('missing-1', [{ content: 'Spark' }]),
      ).rejects.toEqual(new PieceServiceError(404, 'Piece not found'));
      expect(appendPageParagraphBlocksMock).not.toHaveBeenCalled();
    });

    it('throws 400 PieceServiceError when piece source is LOCAL', async () => {
      getPieceByIdMock.mockResolvedValue({ id: 'local-1', source: 'LOCAL' });

      await expect(
        appendPieceBlocks('local-1', [{ content: 'Spark' }]),
      ).rejects.toEqual(
        new PieceServiceError(400, 'Only Notion pieces support body blocks'),
      );
      expect(appendPageParagraphBlocksMock).not.toHaveBeenCalled();
    });
  });

  describe('appendPieceMarkdownBlocks', () => {
    it('converts markdown into Notion blocks and appends to NOTION piece', async () => {
      getPieceByIdMock.mockResolvedValue({ id: 'notion-1', source: 'NOTION' });
      const created = [{ id: 'new-h1', type: 'heading_1' }];
      appendPageBlocksMock.mockResolvedValue(created);

      const result = await appendPieceMarkdownBlocks(
        'notion-1',
        '# 見出し\n- [ ] 項目',
      );

      expect(result).toEqual(created);
      expect(appendPageBlocksMock).toHaveBeenCalledWith('notion-1', [
        {
          object: 'block',
          type: 'heading_1',
          heading_1: {
            rich_text: [{ type: 'text', text: { content: '見出し' } }],
          },
        },
        {
          object: 'block',
          type: 'to_do',
          to_do: {
            checked: false,
            rich_text: [{ type: 'text', text: { content: '項目' } }],
          },
        },
      ]);
    });

    it('rejects LOCAL pieces and whitespace-only markdown', async () => {
      getPieceByIdMock.mockResolvedValueOnce({ id: 'local-1', source: 'LOCAL' });
      await expect(
        appendPieceMarkdownBlocks('local-1', '# Test'),
      ).rejects.toEqual(
        new PieceServiceError(400, 'Only Notion pieces support body blocks'),
      );

      getPieceByIdMock.mockResolvedValueOnce({
        id: 'notion-1',
        source: 'NOTION',
      });
      await expect(
        appendPieceMarkdownBlocks('notion-1', '   \n '),
      ).rejects.toEqual(new PieceServiceError(400, 'Markdown content is empty'));
    });
  });

  describe('PieceSchema note validation', () => {
    it('accepts notes up to PIECE_NOTE_MAX_LENGTH and rejects longer notes', () => {
      const valid = PieceSchema.safeParse({
        title: 'Valid',
        source: 'LOCAL',
        note: 'あ'.repeat(PIECE_NOTE_MAX_LENGTH),
      });
      expect(valid.success).toBe(true);

      const over = PieceSchema.safeParse({
        title: 'Too long',
        source: 'LOCAL',
        note: 'あ'.repeat(PIECE_NOTE_MAX_LENGTH + 1),
      });
      expect(over.success).toBe(false);
      if (!over.success) {
        expect(over.error.issues[0].path).toEqual(['note']);
      }
    });
  });

  describe('updatePiece', () => {
    it('forwards prefs to Notion page update and cache update', async () => {
      getPieceByIdMock.mockResolvedValue({ id: 'notion-1', source: 'NOTION' });
      updatePiecePageMock.mockResolvedValue({ id: 'notion-1' });
      updateNotionPieceCacheMock.mockResolvedValue({
        id: 'notion-1',
        prefs: ['京都'],
        source: 'NOTION',
      });

      await updatePiece('notion-1', { prefs: ['京都'], source: 'NOTION' });

      expect(updatePiecePageMock).toHaveBeenCalledWith(
        'notion-1',
        expect.objectContaining({ prefs: ['京都'] }),
      );
      expect(updateNotionPieceCacheMock).toHaveBeenCalledWith(
        'notion-1',
        expect.objectContaining({ prefs: ['京都'] }),
      );
    });

    it('validates duration_minutes and duration_minutes_delta constraints', () => {
      expect(
        PieceSchema.safeParse({
          title: 'Zero',
          source: 'LOCAL',
          duration_minutes: 0,
        }).success,
      ).toBe(true);
      expect(
        PieceSchema.safeParse({
          title: 'Null',
          source: 'LOCAL',
          duration_minutes: null,
        }).success,
      ).toBe(true);
      expect(
        PieceSchema.safeParse({
          title: 'Negative',
          source: 'LOCAL',
          duration_minutes: -5,
        }).success,
      ).toBe(false);
      expect(
        PieceSchema.safeParse({
          title: 'Float',
          source: 'LOCAL',
          duration_minutes: 12.5,
        }).success,
      ).toBe(false);

      expect(
        UpdatePieceRequestSchema.safeParse({
          duration_minutes_delta: 25,
        }).success,
      ).toBe(true);
      expect(
        UpdatePieceRequestSchema.safeParse({
          duration_minutes_delta: 0,
        }).success,
      ).toBe(false);
      expect(
        UpdatePieceRequestSchema.safeParse({
          duration_minutes: 30,
          duration_minutes_delta: 10,
        }).success,
      ).toBe(false);
    });

    it('adds duration_minutes_delta to existing duration_minutes (treating null as 0)', async () => {
      getPieceByIdMock.mockResolvedValueOnce({
        id: 'local-1',
        source: 'LOCAL',
        duration_minutes: null,
      });
      updateLocalPieceMock.mockResolvedValueOnce({
        id: 'local-1',
        source: 'LOCAL',
        duration_minutes: 25,
      });

      await updatePiece('local-1', {
        duration_minutes_delta: 25,
        status: 'Done',
      });

      expect(updateLocalPieceMock).toHaveBeenCalledWith('local-1', {
        status: 'Done',
        duration_minutes: 25,
      });

      getPieceByIdMock.mockResolvedValueOnce({
        id: 'notion-1',
        source: 'NOTION',
        duration_minutes: 40,
      });
      updatePiecePageMock.mockResolvedValueOnce({ id: 'notion-1' });
      updateNotionPieceCacheMock.mockResolvedValueOnce({
        id: 'notion-1',
        source: 'NOTION',
        duration_minutes: 55,
      });

      await updatePiece('notion-1', {
        duration_minutes_delta: 15,
        source: 'NOTION',
      });

      expect(updatePiecePageMock).toHaveBeenCalledWith(
        'notion-1',
        expect.objectContaining({ duration_minutes: 55 }),
      );
      expect(updateNotionPieceCacheMock).toHaveBeenCalledWith(
        'notion-1',
        expect.objectContaining({ duration_minutes: 55 }),
      );
    });

    it('throws 404 PieceServiceError when duration_minutes_delta targets missing piece', async () => {
      getPieceByIdMock.mockResolvedValueOnce(null);

      await expect(
        updatePiece('missing-1', {
          duration_minutes_delta: 10,
          source: 'LOCAL',
        }),
      ).rejects.toEqual(new PieceServiceError(404, 'Piece not found'));
    });
  });

  describe('LOCAL piece Markdown body', () => {
    it('appends markdown and timestamped paragraphs to LOCAL piece body and broadcasts refresh', async () => {
      getPieceByIdMock.mockResolvedValueOnce({
        ...sampleLocalPiece,
        id: 'local-1',
        source: 'LOCAL',
      });
      appendLocalPieceBodyMock.mockResolvedValueOnce({
        ...sampleLocalPiece,
        id: 'local-1',
        source: 'LOCAL',
        body: '## Log\nHello',
        has_body: true,
      });

      const mdResult = await appendLocalPieceBody('local-1', {
        markdown: '  ## Log\nHello  ',
      });

      expect(appendLocalPieceBodyMock).toHaveBeenCalledWith(
        'local-1',
        '## Log\nHello',
      );
      expect(mdResult.body).toBe('## Log\nHello');
      expect(broadcastMock).toHaveBeenCalledWith(
        JSON.stringify({ type: 'REFRESH_PIECES' }),
      );

      getPieceByIdMock.mockResolvedValueOnce({
        ...sampleLocalPiece,
        id: 'local-1',
        source: 'LOCAL',
      });
      appendLocalPieceBodyMock.mockResolvedValueOnce({
        ...sampleLocalPiece,
        id: 'local-1',
        source: 'LOCAL',
        body: '## Log\nHello\n\n**10:15** Checked',
        has_body: true,
      });

      await appendLocalPieceBody('local-1', {
        paragraphs: [{ timestamp: '10:15', content: 'Checked' }],
      });

      expect(appendLocalPieceBodyMock).toHaveBeenLastCalledWith(
        'local-1',
        '**10:15** Checked',
      );
    });

    it('rejects appendLocalPieceBody on NOTION or missing pieces', async () => {
      getPieceByIdMock.mockResolvedValueOnce({
        ...sampleLocalPiece,
        id: 'notion-1',
        source: 'NOTION',
      });
      await expect(
        appendLocalPieceBody('notion-1', { markdown: 'test' }),
      ).rejects.toEqual(
        new PieceServiceError(400, 'Only local pieces support SQL body append'),
      );

      getPieceByIdMock.mockResolvedValueOnce(null);
      await expect(
        appendLocalPieceBody('missing-1', { markdown: 'test' }),
      ).rejects.toEqual(new PieceServiceError(404, 'Piece not found'));
    });

    it('transfers LOCAL body Markdown to Notion blocks during promoteLocalPiece before deleting local piece', async () => {
      insertPiecePageMock.mockResolvedValueOnce({ id: 'notion-promoted-1' });
      upsertNotionPieceCacheMock.mockResolvedValueOnce({
        ...sampleLocalPiece,
        id: 'notion-promoted-1',
        source: 'NOTION',
      });
      appendPageBlocksMock.mockResolvedValueOnce([{ id: 'blk-1' }]);
      migrateLocalPieceLinksToNotionMock.mockResolvedValueOnce([]);
      rebindParentIdMock.mockResolvedValueOnce({ localIds: [], notionIds: [] });
      getPieceByIdMock.mockResolvedValueOnce({
        ...sampleLocalPiece,
        id: 'local-1',
        source: 'LOCAL',
      });
      deleteLocalPieceMock.mockResolvedValueOnce({});

      await promoteLocalPiece('local-1', {
        ...sampleLocalPiece,
        body: '## Overview\nMigrated from local body',
      });

      expect(appendPageBlocksMock).toHaveBeenCalledWith(
        'notion-promoted-1',
        expect.arrayContaining([
          expect.objectContaining({ type: 'heading_2' }),
          expect.objectContaining({ type: 'paragraph' }),
        ]),
      );
      expect(migrateLocalPieceAlbumToNotionMock).toHaveBeenCalledWith(
        'local-1',
        'notion-promoted-1',
      );
      expect(deleteLocalPieceMock).toHaveBeenCalledWith('local-1');
    });
  });

  describe('demoteNotionPiece', () => {
    it('imports Notion blocks as Markdown body, migrates links and children, then archives Notion page', async () => {
      const sampleNotionPiece: Piece = {
        ...sampleLocalPiece,
        id: 'notion-src-1',
        source: 'NOTION',
      };

      getPageBlocksMock.mockResolvedValueOnce([
        {
          id: 'blk-1',
          type: 'heading_2',
          heading_2: {
            rich_text: [{ type: 'text', plain_text: 'Imported Section' }],
          },
        },
        {
          id: 'blk-2',
          type: 'to_do',
          to_do: {
            checked: true,
            rich_text: [{ type: 'text', plain_text: 'Done item' }],
          },
        },
      ]);
      insertLocalPieceMock.mockResolvedValueOnce({
        ...sampleNotionPiece,
        id: 'local-imported-1',
        source: 'LOCAL',
        body: '## Imported Section\n\n- [x] Done item',
        has_body: true,
      });
      migrateNotionPieceLinksToLocalMock.mockResolvedValueOnce([
        { id: 'link-1' },
      ]);
      migrateNotionPieceAlbumToLocalMock.mockResolvedValueOnce([
        { id: 'album-link-1' },
      ]);
      rebindParentIdMock.mockResolvedValueOnce({
        localIds: ['child-local-1'],
        notionIds: ['child-notion-1'],
      });
      updatePiecePageMock.mockResolvedValueOnce({});
      getPieceByIdMock.mockResolvedValueOnce(sampleNotionPiece);
      archivePiecePageMock.mockResolvedValueOnce({});
      deleteNotionPieceCacheMock.mockResolvedValueOnce({});

      const imported = await demoteNotionPiece(
        'notion-src-1',
        sampleNotionPiece,
      );

      expect(getPageBlocksMock).toHaveBeenCalledWith('notion-src-1', 5);
      expect(insertLocalPieceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          title: sampleNotionPiece.title,
          body: '## Imported Section\n\n- [x] Done item',
        }),
      );
      expect(insertLocalPieceMock.mock.calls[0][0]).not.toHaveProperty('id');
      expect(migrateNotionPieceLinksToLocalMock).toHaveBeenCalledWith(
        'notion-src-1',
        'local-imported-1',
      );
      expect(migrateNotionPieceAlbumToLocalMock).toHaveBeenCalledWith(
        'notion-src-1',
        'local-imported-1',
      );
      expect(rebindParentIdMock).toHaveBeenCalledWith(
        'notion-src-1',
        'local-imported-1',
      );
      expect(updatePiecePageMock).toHaveBeenCalledWith('child-notion-1', {
        parent_id: 'local-imported-1',
      });
      expect(archivePiecePageMock).toHaveBeenCalledWith('notion-src-1');
      expect(deleteNotionPieceCacheMock).toHaveBeenCalledWith('notion-src-1');
      expect(broadcastMock).toHaveBeenCalledWith(
        JSON.stringify({ type: 'REFRESH_PIECES' }),
      );
      expect(broadcastMock).toHaveBeenCalledWith(
        JSON.stringify({ type: 'REFRESH_PEOPLE' }),
      );
      expect(imported.id).toBe('local-imported-1');
    });

    it('does not archive Notion page or migrate links if local creation fails', async () => {
      getPageBlocksMock.mockResolvedValueOnce([]);
      insertLocalPieceMock.mockResolvedValueOnce(undefined);

      await expect(
        demoteNotionPiece('notion-src-2', {
          ...sampleLocalPiece,
          id: 'notion-src-2',
          source: 'NOTION',
        }),
      ).rejects.toThrow('Failed to create local piece during demotion');

      expect(migrateNotionPieceLinksToLocalMock).not.toHaveBeenCalled();
      expect(migrateNotionPieceAlbumToLocalMock).not.toHaveBeenCalled();
      expect(archivePiecePageMock).not.toHaveBeenCalled();
      expect(deleteNotionPieceCacheMock).not.toHaveBeenCalled();
    });

    it('imports Notion file-type images to local media storage while keeping external URLs untouched', async () => {
      const sampleNotionPiece: Piece = {
        ...sampleLocalPiece,
        id: 'notion-src-img',
        source: 'NOTION',
      };

      getPageBlocksMock.mockResolvedValueOnce([
        {
          id: 'img-file-ok',
          type: 'image',
          image: {
            type: 'file',
            file: { url: 'https://s3.amazonaws.com/notion/ok.png' },
            caption: [{ type: 'text', plain_text: 'Canva Thumb' }],
          },
        },
        {
          id: 'img-file-fail',
          type: 'image',
          image: {
            type: 'file',
            file: { url: 'https://s3.amazonaws.com/notion/expired.png' },
            caption: [{ type: 'text', plain_text: 'Expired Shot' }],
          },
        },
        {
          id: 'img-ext',
          type: 'image',
          image: {
            type: 'external',
            external: { url: 'https://example.com/keep.png' },
            caption: [{ type: 'text', plain_text: 'External' }],
          },
        },
      ]);

      importImageFromUrlMock
        .mockResolvedValueOnce({
          id: '550e8400-e29b-41d4-a716-446655440010',
          url: '/api/atlas/media/550e8400-e29b-41d4-a716-446655440010',
        })
        .mockRejectedValueOnce(new Error('HTTP 403'));

      insertLocalPieceMock.mockResolvedValueOnce({
        ...sampleNotionPiece,
        id: 'local-imported-img',
        source: 'LOCAL',
      });
      migrateNotionPieceLinksToLocalMock.mockResolvedValueOnce([]);
      migrateNotionPieceAlbumToLocalMock.mockResolvedValueOnce([]);
      rebindParentIdMock.mockResolvedValueOnce({ localIds: [], notionIds: [] });
      getPieceByIdMock.mockResolvedValueOnce(sampleNotionPiece);
      archivePiecePageMock.mockResolvedValueOnce({});
      deleteNotionPieceCacheMock.mockResolvedValueOnce({});

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await demoteNotionPiece('notion-src-img', sampleNotionPiece);
      warnSpy.mockRestore();

      expect(importImageFromUrlMock).toHaveBeenCalledTimes(2);
      expect(importImageFromUrlMock).toHaveBeenNthCalledWith(
        1,
        'https://s3.amazonaws.com/notion/ok.png',
        { originalFilename: 'Canva Thumb' },
      );
      expect(insertLocalPieceMock).toHaveBeenCalledWith(
        expect.objectContaining({
          body: [
            '![Canva Thumb](/api/atlas/media/550e8400-e29b-41d4-a716-446655440010)',
            '',
            '[画像取得失敗: Expired Shot]',
            '',
            '![External](https://example.com/keep.png)',
          ].join('\n'),
        }),
      );
      expect(attachMediaAssetsToLocalPieceMock).toHaveBeenCalledWith(
        ['550e8400-e29b-41d4-a716-446655440010'],
        'local-imported-img',
      );
    });
  });
});
