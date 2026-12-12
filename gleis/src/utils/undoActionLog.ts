import type { Task, TaskStatus } from '@/types';

export type UndoActionLogKind = 'nest' | 'move-date' | 'status' | 'complete';

export interface UndoActionRevertPatch {
  parent_id?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  status?: TaskStatus;
}

export interface UndoActionLogEntry {
  id: string;
  kind: UndoActionLogKind;
  taskId: string;
  taskTitle: string;
  taskSource: Task['source'];
  summary: string;
  revertSuccessMessage: string;
  revertErrorMessage: string;
  revertPatch: UndoActionRevertPatch;
  createdAt: string;
}

export type UndoActionLogInput = Omit<UndoActionLogEntry, 'id' | 'createdAt'>;

export const UNDO_ACTION_LOG_STORAGE_KEY = 'gleis_undo_action_log_v1';
export const MAX_UNDO_ACTION_LOGS = 20;

const VALID_KINDS: readonly UndoActionLogKind[] = [
  'nest',
  'move-date',
  'status',
  'complete',
];

const VALID_SOURCES: readonly Task['source'][] = ['NOTION', 'LOCAL'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidRevertPatch(value: unknown): value is UndoActionRevertPatch {
  if (!isRecord(value)) return false;

  const hasKnownKey =
    'parent_id' in value ||
    'start_date' in value ||
    'end_date' in value ||
    'status' in value;

  if (!hasKnownKey) return false;

  if (
    'parent_id' in value &&
    value.parent_id !== null &&
    typeof value.parent_id !== 'string'
  ) {
    return false;
  }

  if (
    'start_date' in value &&
    value.start_date !== null &&
    typeof value.start_date !== 'string'
  ) {
    return false;
  }

  if (
    'end_date' in value &&
    value.end_date !== null &&
    typeof value.end_date !== 'string'
  ) {
    return false;
  }

  if ('status' in value && typeof value.status !== 'string') {
    return false;
  }

  return true;
}

function isValidUndoActionLogEntry(value: unknown): value is UndoActionLogEntry {
  if (!isRecord(value)) return false;

  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.kind === 'string' &&
    (VALID_KINDS as readonly string[]).includes(value.kind) &&
    typeof value.taskId === 'string' &&
    value.taskId.length > 0 &&
    typeof value.taskTitle === 'string' &&
    typeof value.taskSource === 'string' &&
    (VALID_SOURCES as readonly string[]).includes(value.taskSource) &&
    typeof value.summary === 'string' &&
    typeof value.revertSuccessMessage === 'string' &&
    typeof value.revertErrorMessage === 'string' &&
    typeof value.createdAt === 'string' &&
    isValidRevertPatch(value.revertPatch)
  );
}

export function createUndoActionLogEntry(
  input: UndoActionLogInput,
  now: Date = new Date(),
): UndoActionLogEntry {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  return {
    ...input,
    id,
    createdAt: now.toISOString(),
  };
}

export function parseUndoActionLog(
  raw: string | null,
  maxEntries = MAX_UNDO_ACTION_LOGS,
): UndoActionLogEntry[] {
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidUndoActionLogEntry).slice(0, maxEntries);
  } catch {
    return [];
  }
}

export function prependUndoActionLog(
  logs: UndoActionLogEntry[],
  entry: UndoActionLogEntry,
  maxEntries = MAX_UNDO_ACTION_LOGS,
): UndoActionLogEntry[] {
  return [entry, ...logs.filter((item) => item.id !== entry.id)].slice(
    0,
    maxEntries,
  );
}

export function removeUndoActionLog(
  logs: UndoActionLogEntry[],
  entryId: string,
): UndoActionLogEntry[] {
  return logs.filter((item) => item.id !== entryId);
}
