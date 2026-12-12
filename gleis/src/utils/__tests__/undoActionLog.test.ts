import { describe, expect, it } from 'vitest';
import {
  MAX_UNDO_ACTION_LOGS,
  createUndoActionLogEntry,
  parseUndoActionLog,
  prependUndoActionLog,
  removeUndoActionLog,
  type UndoActionLogEntry,
} from '../undoActionLog';

const buildEntry = (index: number): UndoActionLogEntry => ({
  id: `entry-${index}`,
  kind: 'move-date',
  taskId: `task-${index}`,
  taskTitle: `Task ${index}`,
  taskSource: 'NOTION',
  summary: `「Task ${index}」を移動しました`,
  revertSuccessMessage: `「Task ${index}」の日付変更を元に戻しました`,
  revertErrorMessage: '日付の復元に失敗しました',
  revertPatch: { start_date: '2026-12-12' },
  createdAt: `2026-12-12T10:${String(index).padStart(2, '0')}:00.000Z`,
});

describe('undoActionLog utilities', () => {
  it('prepends entries newest-first and enforces the 20-item cap', () => {
    let logs: UndoActionLogEntry[] = [];
    for (let i = 1; i <= MAX_UNDO_ACTION_LOGS + 5; i += 1) {
      logs = prependUndoActionLog(logs, buildEntry(i));
    }

    expect(logs).toHaveLength(MAX_UNDO_ACTION_LOGS);
    expect(logs[0]?.id).toBe(`entry-${MAX_UNDO_ACTION_LOGS + 5}`);
    expect(logs[logs.length - 1]?.id).toBe('entry-6');
  });

  it('removes a specific entry by id', () => {
    const logs = [buildEntry(3), buildEntry(2), buildEntry(1)];
    const next = removeUndoActionLog(logs, 'entry-2');
    expect(next.map((item) => item.id)).toEqual(['entry-3', 'entry-1']);
  });

  it('parses valid entries from JSON, drops malformed ones, and trims to cap', () => {
    const valid = Array.from({ length: 25 }, (_, idx) => buildEntry(idx + 1));
    const mixed = [
      valid[0],
      { id: 'broken', kind: 'unknown' },
      { id: 'empty-patch', kind: 'status', taskId: 't1', revertPatch: {} },
      ...valid.slice(1),
    ];

    const parsed = parseUndoActionLog(JSON.stringify(mixed));
    expect(parsed).toHaveLength(MAX_UNDO_ACTION_LOGS);
    expect(parsed[0]?.id).toBe('entry-1');
    expect(parsed[parsed.length - 1]?.id).toBe('entry-20');
  });

  it('returns an empty array for null or invalid JSON', () => {
    expect(parseUndoActionLog(null)).toEqual([]);
    expect(parseUndoActionLog('{invalid')).toEqual([]);
    expect(parseUndoActionLog('{"not":"array"}')).toEqual([]);
  });

  it('creates an entry with generated id and ISO timestamp', () => {
    const fixedNow = new Date('2026-12-12T11:22:33.000Z');
    const entry = createUndoActionLogEntry(
      {
        kind: 'nest',
        taskId: 'child-1',
        taskTitle: 'Child Task',
        taskSource: 'LOCAL',
        summary: '「Child Task」を「Parent」の子タスクにしました',
        revertSuccessMessage: '「Child Task」の親タスク変更を元に戻しました',
        revertErrorMessage: '親タスクの復元に失敗しました',
        revertPatch: { parent_id: null },
      },
      fixedNow,
    );

    expect(entry.id).toBeTruthy();
    expect(entry.createdAt).toBe('2026-12-12T11:22:33.000Z');
    expect(entry.revertPatch).toEqual({ parent_id: null });
  });
});
