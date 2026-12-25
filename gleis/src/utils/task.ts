import type { Task, TaskStatus } from '../types';

export const WEEK_DAYS = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
] as const;

export const COLUMNS = ['Overdue', ...WEEK_DAYS] as const;

export const STATUS_ORDER: Record<string, number> = {
  INBOX: 1,
  Going: 2,
  Waiting: 3,
  Wrapper: 4,
};

export const getStatusColor = (status: TaskStatus): string => {
  if (status === 'INBOX') return 'bg-red-500';
  if (status === 'Waiting') return 'bg-orange-500';
  if (status === 'Going') return 'bg-purple-500';
  if (status === 'Wrapper') return 'bg-blue-500';
  if (status === 'Done') return 'bg-green-500';
  return 'bg-gray-500';
};

export const sortTasksByStatus = <T extends { status?: string; title?: string }>(
  tasks: T[],
): T[] => {
  return [...tasks].sort((a, b) => {
    const statusA = a.status || '';
    const statusB = b.status || '';

    const priorityA = STATUS_ORDER[statusA] || 99;
    const priorityB = STATUS_ORDER[statusB] || 99;

    if (priorityA !== priorityB) {
      return priorityA - priorityB;
    }

    return (a.title || '').localeCompare(b.title || '', 'ja');
  });
};

export const sortByStartDate = <T extends { start_date?: string | null }>(
  items: T[],
  order: 'asc' | 'desc' = 'asc',
): T[] =>
  [...items].sort((a, b) => {
    const dateA = a.start_date ? Date.parse(a.start_date) : NaN;
    const dateB = b.start_date ? Date.parse(b.start_date) : NaN;
    const hasDateA = !Number.isNaN(dateA);
    const hasDateB = !Number.isNaN(dateB);

    if (!hasDateA || !hasDateB) {
      if (hasDateA === hasDateB) return 0;
      return hasDateA ? -1 : 1;
    }

    return order === 'asc' ? dateA - dateB : dateB - dateA;
  });

export const getPieceDateRangeUpdate = (
  originalStartDate: string | null | undefined,
  originalEndDate: string | null | undefined,
  newStartDate: string,
) => {
  if (!newStartDate) {
    return {
      start_date: null,
      ...(originalEndDate ? { end_date: null } : {}),
    };
  }

  const originalStartDateKey =
    originalStartDate?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  const originalEndDateKey = originalEndDate?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
  if (!originalStartDateKey || !originalEndDateKey) {
    return { start_date: newStartDate };
  }

  const originalStart = new Date(`${originalStartDateKey}T00:00:00Z`);
  const originalEnd = new Date(`${originalEndDateKey}T00:00:00Z`);
  const newStart = new Date(`${newStartDate}T00:00:00Z`);
  if (
    Number.isNaN(originalStart.getTime()) ||
    Number.isNaN(originalEnd.getTime()) ||
    Number.isNaN(newStart.getTime())
  ) {
    return { start_date: newStartDate };
  }

  const duration = originalEnd.getTime() - originalStart.getTime();
  const newEndDate = new Date(newStart.getTime() + duration)
    .toISOString()
    .slice(0, 10);
  return { start_date: newStartDate, end_date: newEndDate };
};

export type ParentAssignRejectionReason =
  | 'self'
  | 'same-parent'
  | 'cycle'
  | 'missing';

export interface ParentAssignCheckResult {
  ok: boolean;
  reason?: ParentAssignRejectionReason;
}

/**
 * childId のタスクを targetParentId の子タスクに設定できるかを検証する（自己参照・同一親・循環参照を防止）
 */
export const canAssignTaskParent = (
  childId: string,
  targetParentId: string,
  allTasks: ReadonlyArray<Pick<Task, 'id' | 'parent_id'>>,
): ParentAssignCheckResult => {
  if (!childId || !targetParentId) {
    return { ok: false, reason: 'missing' };
  }
  if (childId === targetParentId) {
    return { ok: false, reason: 'self' };
  }

  const taskById = new Map(allTasks.map((t) => [t.id, t]));
  const child = taskById.get(childId);
  const targetParent = taskById.get(targetParentId);
  if (!child || !targetParent) {
    return { ok: false, reason: 'missing' };
  }

  if (child.parent_id === targetParentId) {
    return { ok: false, reason: 'same-parent' };
  }

  // targetParent から祖先方向へ辿り、childId が含まれていれば循環参照になる
  const visited = new Set<string>([targetParentId]);
  let cursor: string | null | undefined = targetParent.parent_id;
  while (cursor) {
    if (cursor === childId) {
      return { ok: false, reason: 'cycle' };
    }
    if (visited.has(cursor)) {
      break;
    }
    visited.add(cursor);
    cursor = taskById.get(cursor)?.parent_id;
  }

  return { ok: true };
};

/** 経過秒数を「分」へ切り捨て変換する（60秒未満は0分）。 */
export const calculateElapsedMinutes = (elapsedSeconds: number): number => {
  if (!Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) {
    return 0;
  }
  return Math.floor(elapsedSeconds / 60);
};

/** 所要時間（分）を読みやすい形式へ整形する（例: 0 -> "0m", 45 -> "45m", 90 -> "1h 30m"）。 */
export const formatDurationMinutes = (
  minutes: number | null | undefined,
): string => {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 0) {
    return '';
  }
  const normalized = Math.floor(minutes);
  const hours = Math.floor(normalized / 60);
  const mins = normalized % 60;
  if (hours === 0) {
    return `${mins}m`;
  }
  if (mins === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${mins}m`;
};

/** 所要時間入力文字列を 0 以上の整数または null にパースする。 */
export const parseDurationMinutesInput = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) return null;
  return parsed;
};

export { getNotionLinkById } from '@atlas/shared/notion';

/** promote / demote API レスポンスから移行後の Piece オブジェクトを安全に抽出する。 */
export const extractTransferredPiece = (
  payload: unknown,
): Partial<Task> | null => {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  const candidate =
    record.piece && typeof record.piece === 'object' && !Array.isArray(record.piece)
      ? record.piece
      : record.pieces &&
          typeof record.pieces === 'object' &&
          !Array.isArray(record.pieces)
        ? record.pieces
        : null;
  if (!candidate) return null;
  const id = (candidate as { id?: unknown }).id;
  if (typeof id !== 'string' || !id.trim()) return null;
  return candidate as Partial<Task>;
};

export interface TransferrableTaskForm {
  id: string;
  title: string;
  area: 'Work' | 'Life';
  status: TaskStatus;
  start_date: string | null;
  start_time: string | null;
  end_date: string | null;
  end_time: string | null;
  type: string;
  topics: string[];
  fkw: string[];
  note: string;
  body: string;
  url: string;
  source: string;
  parent_id: string | null;
  duration_minutes: number | null;
}

/** LOCAL ⇄ NOTION 移行後の Piece を開いたままの TaskModal フォーム状態へ反映する。 */
export const mergeTransferredPieceIntoForm = <T extends TransferrableTaskForm>(
  prev: T,
  transferred: Partial<Task>,
  targetSource: 'NOTION' | 'LOCAL',
): T => {
  const nextId = typeof transferred.id === 'string' && transferred.id ? transferred.id : prev.id;
  return {
    ...prev,
    id: nextId,
    source: targetSource,
    title: typeof transferred.title === 'string' ? transferred.title : prev.title,
    area:
      transferred.area === 'Life'
        ? 'Life'
        : transferred.area === 'Work'
          ? 'Work'
          : prev.area,
    status: transferred.status ?? prev.status,
    start_date:
      transferred.start_date !== undefined
        ? transferred.start_date
          ? transferred.start_date.slice(0, 10)
          : null
        : prev.start_date,
    start_time:
      transferred.start_time !== undefined
        ? (transferred.start_time ?? null)
        : prev.start_time,
    end_date:
      transferred.end_date !== undefined
        ? transferred.end_date
          ? transferred.end_date.slice(0, 10)
          : null
        : prev.end_date,
    end_time:
      transferred.end_time !== undefined
        ? (transferred.end_time ?? null)
        : prev.end_time,
    type: typeof transferred.type === 'string' ? transferred.type : prev.type,
    topics: Array.isArray(transferred.topics) ? transferred.topics : prev.topics,
    fkw: Array.isArray(transferred.fkw) ? transferred.fkw : prev.fkw,
    note: typeof transferred.note === 'string' ? transferred.note : prev.note,
    body:
      targetSource === 'LOCAL'
        ? typeof transferred.body === 'string'
          ? transferred.body
          : ''
        : '',
    url:
      transferred.url !== undefined ? (transferred.url ?? '') : prev.url,
    parent_id:
      transferred.parent_id !== undefined
        ? (transferred.parent_id ?? null)
        : prev.parent_id,
    duration_minutes:
      transferred.duration_minutes !== undefined
        ? typeof transferred.duration_minutes === 'number'
          ? transferred.duration_minutes
          : null
        : prev.duration_minutes,
  };
};

