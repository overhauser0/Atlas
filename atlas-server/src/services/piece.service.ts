// atlas-server/src/services/piece.service.ts

import {
  AppendPieceBodyInput,
  AppendPieceParagraphInput,
  Piece,
  DbPiece,
  DbPieceSchema,
} from '../models/piece.model';
import * as notionRepository from '../repositories/notion.repository';
import * as pieceRepository from '../repositories/piece.repository';
import * as personRepository from '../repositories/person.repository';
import * as immichRepository from '../repositories/immich.repository';
import * as notificationService from './notification.service';
import * as mediaService from './media.service';
import { syncNotionToLocal } from './sync.service';
import { getCalendarDateKey } from '@atlas/shared/date';
import { formatParagraphsAsMarkdown } from '@atlas/shared/domain';
import { convertMarkdownToNotionBlocks } from '../utils/markdownToNotionBlocks';
import {
  collectNotionFileImageBlocks,
  convertNotionBlocksToMarkdown,
  type NotionBlockLike,
} from '../utils/notionBlocksToMarkdown';
import { broadcastEvent } from '../utils/ws-events';

import { AppError } from '../utils/app-error';

export class PieceServiceError extends AppError {
  constructor(
    public readonly status: 400 | 404,
    message: string,
  ) {
    super(status, message);
  }
}

/** Pieceを作成し、保存先に応じて処理を振り分ける。 */
export const createNewPiece = async (piece: Piece) => {
  const { source, ...dbPiece } = piece;

  if (source === 'NOTION') {
    // 1. Notionに作成
    const page = await notionRepository.insertPiecePage(dbPiece);
    // 2. 作成されたデータをローカルキャッシュに同期
    dbPiece.id = page.id;

    const result = await pieceRepository.upsertNotionPieceCache(
      dbPiece,
      new Date(),
    );
    broadcastEvent('REFRESH_PIECES');
    return result;
  } else {
    // ローカル専用タスクとして保存
    const result = await pieceRepository.insertLocalPiece(dbPiece);
    broadcastEvent('REFRESH_PIECES');
    return result;
  }
};

/**
 * 複数の Piece を一括作成する。
 */
export const createPiecesBulk = async (pieces: Piece[]) => {
  if (!pieces || pieces.length === 0) {
    return [];
  }

  const piecesToCreate: Partial<DbPiece>[] = pieces.map((piece) => ({
    title: piece.title,
    area: piece.area || 'Work',
    start_date: piece.start_date || new Date().toISOString().split('T')[0],
    note: '',
    body: piece.body ?? '',
    url: '',
    parent_id: piece.parent_id || null,
    duration_minutes: piece.duration_minutes ?? null,
    type: piece.type || ('Task' as const),
    status: piece.status || ('INBOX' as const),
  }));

  const insertedPieces = await pieceRepository.insertBatchLocalPieces(
    piecesToCreate as DbPiece[],
  );

  broadcastEvent('REFRESH_PIECES');

  return insertedPieces;
};

export const getPiecesFromCache = async (filters: {
  area?: string;
  status?: string;
  type?: string;
  flags?: string[];
  topics?: string[];
  excludeStatus?: string[];
  beforeDate?: string;
  afterDate?: string;
  parentId?: string;
  query?: string;
}) => {
  return await pieceRepository.getPieces(filters);
};

export const updatePiece = async (
  id: string,
  payload: Partial<Piece> & { duration_minutes_delta?: number },
) => {
  const exitPiece = await getPieceById(id);

  const targetSource = payload.source || exitPiece?.source;
  const { duration_minutes_delta, ...piecePayload } = payload;

  const dbUpdates = DbPieceSchema.partial().parse(piecePayload);

  if (duration_minutes_delta !== undefined) {
    if (dbUpdates.duration_minutes !== undefined) {
      throw new PieceServiceError(
        400,
        'duration_minutes and duration_minutes_delta cannot be specified together',
      );
    }
    if (!exitPiece) {
      throw new PieceServiceError(404, 'Piece not found');
    }
    dbUpdates.duration_minutes =
      (exitPiece.duration_minutes ?? 0) + duration_minutes_delta;
  }
  const dateFields: (keyof Pick<
    DbPiece,
    'start_date' | 'start_time' | 'end_date' | 'end_time'
  >)[] = ['start_date', 'start_time', 'end_date', 'end_time'];
  const updatesDate = dateFields.some((field) => dbUpdates[field] !== undefined);
  const notionUpdates = {
    ...dbUpdates,
    ...(updatesDate
      ? {
          start_date:
            dbUpdates.start_date !== undefined
              ? dbUpdates.start_date
              : exitPiece?.start_date ?? null,
          start_time:
            dbUpdates.start_time !== undefined
              ? dbUpdates.start_time
              : exitPiece?.start_time ?? null,
          end_date:
            dbUpdates.end_date !== undefined
              ? dbUpdates.end_date
              : exitPiece?.end_date ?? null,
          end_time:
            dbUpdates.end_time !== undefined
              ? dbUpdates.end_time
              : exitPiece?.end_time ?? null,
        }
      : {}),
  };

  let result = null;

  if (targetSource === 'NOTION') {
    await notionRepository.updatePiecePage(id, notionUpdates);
    result = await pieceRepository.updateNotionPieceCache(id, dbUpdates);
  } else if (targetSource === 'LOCAL') {
    result = await pieceRepository.updateLocalPiece(id, dbUpdates);
  } else {
    throw new Error('Source (NOTION or LOCAL) is required to update a piece');
  }

  broadcastEvent('REFRESH_PIECES');
  return result;
};

export const getPieceBlocks = async (id: string, depth = 1) => {
  return await notionRepository.getPageBlocks(id, depth);
};

/** Notion由来の Piece 本文末尾へ段落ブロックを追記する。 */
export const appendPieceBlocks = async (
  id: string,
  paragraphs: AppendPieceParagraphInput[],
) => {
  const piece = await pieceRepository.getPieceById(id);
  if (!piece) {
    throw new PieceServiceError(404, 'Piece not found');
  }
  if (piece.source !== 'NOTION') {
    throw new PieceServiceError(400, 'Only Notion pieces support body blocks');
  }

  return await notionRepository.appendPageParagraphBlocks(id, paragraphs);
};

/** Markdown 文字列を Notion ブロックへ変換し、Notion 由来の Piece 本文末尾へ追記する。 */
export const appendPieceMarkdownBlocks = async (
  id: string,
  markdown: string,
) => {
  const piece = await pieceRepository.getPieceById(id);
  if (!piece) {
    throw new PieceServiceError(404, 'Piece not found');
  }
  if (piece.source !== 'NOTION') {
    throw new PieceServiceError(400, 'Only Notion pieces support body blocks');
  }

  const blocks = convertMarkdownToNotionBlocks(markdown);
  if (blocks.length === 0) {
    throw new PieceServiceError(400, 'Markdown content is empty');
  }

  return await notionRepository.appendPageBlocks(id, blocks);
};

/** ローカル Piece の Markdown 本文末尾へ追記する。 */
export const appendLocalPieceBody = async (
  id: string,
  input: AppendPieceBodyInput,
) => {
  const piece = await pieceRepository.getPieceById(id);
  if (!piece) {
    throw new PieceServiceError(404, 'Piece not found');
  }
  if (piece.source !== 'LOCAL') {
    throw new PieceServiceError(400, 'Only local pieces support SQL body append');
  }

  const addition =
    'markdown' in input
      ? input.markdown.trim()
      : formatParagraphsAsMarkdown(input.paragraphs);

  if (!addition) {
    throw new PieceServiceError(400, 'Body content is empty');
  }

  const updatedPiece = await pieceRepository.appendLocalPieceBody(id, addition);
  if (!updatedPiece) {
    throw new PieceServiceError(404, 'Piece not found');
  }

  broadcastEvent('REFRESH_PIECES');
  return updatedPiece;
};

export const deletePiece = async (id: string) => {
  const piece = await pieceRepository.getPieceById(id);

  if (!piece) {
    throw new Error(`Piece with id ${id} not found`);
  }

  // sourceによって処理の分岐
  if (piece.source === 'NOTION') {
    await notionRepository.archivePiecePage(id);

    await pieceRepository.deleteNotionPieceCache(id);
  } else if (piece.source === 'LOCAL') {
    await pieceRepository.deleteLocalPiece(id);
  }

  broadcastEvent('REFRESH_PIECES');
  return { success: true, id, source: piece.source };
};

export const getPieceById = async (id: string) => {
  return await pieceRepository.getPieceById(id);
};

export const rescheduleOverduePiecesToToday = async () => {
  await syncNotionToLocal();

  const todayStr = getCalendarDateKey(new Date()) ?? '';

  const overduePieces = await pieceRepository.getPieces({
    area: 'Work',
    excludeStatus: ['Done', 'Canceled'],
    beforeDate: todayStr,
  });

  const updatedPieces = [];
  for (const piece of overduePieces) {
    try {
      if (!piece.start_date) continue;
      const startDate = new Date(`${piece.start_date}T00:00:00Z`);
      const todayDate = new Date(`${todayStr}T00:00:00Z`);
      const dayDelta =
        (todayDate.getTime() - startDate.getTime()) / 86400000;
      const updates = {
        start_date: todayStr,
        ...(piece.end_date
          ? {
              end_date: new Date(
                new Date(`${piece.end_date}T00:00:00Z`).getTime() +
                  dayDelta * 86400000,
              )
                .toISOString()
                .slice(0, 10),
            }
          : {}),
      };

      if (piece.source === 'NOTION') {
        await notionRepository.updatePiecePage(piece.id, {
          ...updates,
          start_time: piece.start_time,
          end_date: updates.end_date ?? piece.end_date,
          end_time: piece.end_time,
        });
        const updated = await pieceRepository.updateNotionPieceCache(piece.id, {
          ...updates,
        });
        if (updated) updatedPieces.push(updated);
      } else if (piece.source === 'LOCAL') {
        const updated = await pieceRepository.updateLocalPiece(piece.id, updates);
        if (updated) updatedPieces.push(updated);
      }
    } catch (error) {
      console.error(`Error updating piece ${piece.id}:`, error);
    }
  }
  broadcastEvent('REFRESH_PIECES');
  return updatedPieces;
};

/** 指定された親IDの子タスクがすべて完了しているか確認し、全件完了なら通知する。 */
export async function checkSiblingTaskStateByParentId(
  parentId?: string | null,
): Promise<boolean> {
  if (!parentId) return false;

  const parentTask = await pieceRepository.getPieceById(parentId);

  // 親が存在しない、または既にDoneならこれ以上処理しない（負荷軽減・無限ループ防止）
  if (!parentTask || parentTask.status === 'Done') {
    return false;
  }

  // この親を持つ子タスクを全件取得
  const subTasks = await pieceRepository.getPieces({ parentId });

  if (subTasks.length === 0) {
    return false;
  }

  // 全ての子タスクがDoneか判定
  const allDone = subTasks.every((t) => t.status === 'Done');

  if (allDone) {
    await notificationService.handleExternalPush({
      title: 'SubTasks Completed',
      note: `${parentTask.title}の子タスクが全件完了しました`,
      category: 'INFO',
      url: `gleis://task/${parentId}`,
      storageTarget: '',
      metadata: null,
      timestamp: null,
    });

    return true;
  }

  return false;
}

/** 子タスクがすべて完了しているか確認する。 */
export async function checkSiblingTaskState(childId: string): Promise<boolean> {
  if (!childId) return false;

  const childTask = await pieceRepository.getPieceById(childId);
  return await checkSiblingTaskStateByParentId(childTask?.parent_id);
}

const NOTION_IMPORT_BLOCK_DEPTH = 5;

/**
 * ローカル Piece を Notion へエクスポート（昇格）させ、
 * 本文・人物紐付け・Immich アルバム紐付け・子タスクの parent_id を移行する。
 */
export async function promoteLocalPiece(localId: string, localPiece: Piece) {
  const { source: _source, ...dbPiece } = localPiece;
  const page = await notionRepository.insertPiecePage(dbPiece);
  dbPiece.id = page.id;

  const notionPiece = await pieceRepository.upsertNotionPieceCache(
    dbPiece,
    new Date(),
  );

  if (!notionPiece?.id) {
    throw new Error('Failed to create Notion piece during promotion');
  }

  // ローカル本文がある場合は Notion ブロックへ変換・転送してからローカルを削除する
  const localBody = localPiece.body?.trim() ?? '';
  if (localBody) {
    const blocks = convertMarkdownToNotionBlocks(localBody);
    if (blocks.length > 0) {
      await notionRepository.appendPageBlocks(notionPiece.id, blocks);
    }
  }

  // ローカル削除の ON DELETE CASCADE で人物紐付けや Immich アルバムが消えないよう先に付け替える
  const migratedPersonLinks =
    await personRepository.migrateLocalPieceLinksToNotion(
      localId,
      notionPiece.id,
    );
  await immichRepository.migrateLocalPieceAlbumToNotion(
    localId,
    notionPiece.id,
  );

  const reboundChildren = await pieceRepository.rebindParentId(
    localId,
    notionPiece.id,
  );
  for (const notionChildId of reboundChildren.notionIds) {
    await notionRepository.updatePiecePage(notionChildId, {
      parent_id: notionPiece.id,
    });
  }

  await deletePiece(localId);

  if (migratedPersonLinks.length > 0) {
    broadcastEvent('REFRESH_PEOPLE');
  }

  return notionPiece;
}

/**
 * Notion Piece をローカルへインポート（降格）させ、
 * 本文ブロック（Markdown 変換・Notion ホスト画像のローカル保存）・人物紐付け・Immich アルバム紐付け・子タスクの parent_id を移行し、
 * 元の Notion ページをアーカイブしてキャッシュを削除する。
 */
export async function demoteNotionPiece(notionId: string, notionPiece: Piece) {
  const blocks = await notionRepository.getPageBlocks(
    notionId,
    NOTION_IMPORT_BLOCK_DEPTH,
  );

  // Notion ホスト画像（type === 'file'）は期限付き URL のためローカルへ取り込む
  const fileImages = collectNotionFileImageBlocks(blocks);
  const resolvedImageUrls = new Map<NotionBlockLike, string | null>();
  const importedMediaIds: string[] = [];

  for (const target of fileImages) {
    try {
      const saved = await mediaService.importImageFromUrl(target.url, {
        originalFilename: target.caption || undefined,
      });
      resolvedImageUrls.set(target.block, saved.url);
      importedMediaIds.push(saved.id);
    } catch (error) {
      console.warn(
        `[Demote] Failed to import Notion file image for piece ${notionId}:`,
        error,
      );
      resolvedImageUrls.set(target.block, null);
    }
  }

  const body = convertNotionBlocksToMarkdown(blocks, {
    resolveImageUrl: (block, rawUrl) =>
      resolvedImageUrls.has(block) ? (resolvedImageUrls.get(block) ?? null) : rawUrl,
  });

  const { id: _id, source: _source, ...dbPiece } = notionPiece;
  const localPiece = await pieceRepository.insertLocalPiece({
    ...dbPiece,
    body,
  });

  if (!localPiece?.id) {
    throw new Error('Failed to create local piece during demotion');
  }

  if (importedMediaIds.length > 0) {
    try {
      await mediaService.attachMediaAssetsToLocalPiece(
        importedMediaIds,
        localPiece.id,
      );
    } catch (error) {
      console.warn(
        `[Demote] Failed to attach imported media assets to local piece ${localPiece.id}:`,
        error,
      );
    }
  }

  // Notion キャッシュ削除の ON DELETE CASCADE で人物紐付けや Immich アルバムが消えないよう先に付け替える
  const migratedPersonLinks =
    await personRepository.migrateNotionPieceLinksToLocal(
      notionId,
      localPiece.id,
    );
  await immichRepository.migrateNotionPieceAlbumToLocal(
    notionId,
    localPiece.id,
  );

  const reboundChildren = await pieceRepository.rebindParentId(
    notionId,
    localPiece.id,
  );
  for (const notionChildId of reboundChildren.notionIds) {
    await notionRepository.updatePiecePage(notionChildId, {
      parent_id: localPiece.id,
    });
  }

  await deletePiece(notionId);

  if (migratedPersonLinks.length > 0) {
    broadcastEvent('REFRESH_PEOPLE');
  }

  return localPiece;
}

/**
 * 孤児 Piece を検出し、NotionとローカルDBの親子関係を解消する。
 */
export async function cleanUpOrphanedTasks(): Promise<void> {
  const orphans = await pieceRepository.findOrphanedPieces();

  if (orphans.local.length === 0 && orphans.notion.length === 0) {
    return;
  }

  if (orphans.notion.length > 0) {
    for (const orphanId of orphans.notion) {
      try {
        await notionRepository.updatePiecePage(orphanId, {
          parent_id: null,
        });
      } catch (error) {
        console.error(
          `[Notion Cleanup Error] タスク(ID: ${orphanId})の更新に失敗:`,
          error,
        );
      }
    }
  }

  await pieceRepository.clearParentIds(orphans.local, orphans.notion);
}
