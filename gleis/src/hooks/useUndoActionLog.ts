'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { atlasFetch } from '@atlas/shared/api';
import type { Task } from '@/types';
import {
  MAX_UNDO_ACTION_LOGS,
  UNDO_ACTION_LOG_STORAGE_KEY,
  createUndoActionLogEntry,
  parseUndoActionLog,
  prependUndoActionLog,
  removeUndoActionLog,
  type UndoActionLogEntry,
  type UndoActionLogInput,
} from '@/utils/undoActionLog';

interface UseUndoActionLogOptions {
  allTasks: Task[];
  setTasks: React.Dispatch<React.SetStateAction<Task[]>>;
  setCompletedTasks: React.Dispatch<React.SetStateAction<Task[]>>;
  fetchTasks: (isSilent?: boolean) => Promise<void>;
  onSyncStart: () => void;
  onSyncEnd: () => void;
  addToast: (msg: string, type?: 'info' | 'alert') => void;
}

export function useUndoActionLog({
  allTasks,
  setTasks,
  setCompletedTasks,
  fetchTasks,
  onSyncStart,
  onSyncEnd,
  addToast,
}: UseUndoActionLogOptions) {
  const [actionLogs, setActionLogs] = useState<UndoActionLogEntry[]>([]);
  const [undoingIds, setUndoingIds] = useState<Record<string, boolean>>({});
  const [isHydrated, setIsHydrated] = useState(false);

  const logsRef = useRef<UndoActionLogEntry[]>([]);
  const undoingIdsRef = useRef<Record<string, boolean>>({});
  const allTasksRef = useRef<Task[]>(allTasks);

  useEffect(() => {
    allTasksRef.current = allTasks;
  }, [allTasks]);

  useEffect(() => {
    logsRef.current = actionLogs;
  }, [actionLogs]);

  // 初回マウント時に localStorage から復元
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem(UNDO_ACTION_LOG_STORAGE_KEY);
      const parsed = parseUndoActionLog(saved, MAX_UNDO_ACTION_LOGS);
      logsRef.current = parsed;
      setActionLogs(parsed);
    } catch (err) {
      console.warn('Failed to load undo action logs:', err);
    } finally {
      setIsHydrated(true);
    }
  }, []);

  // 変更を localStorage に保存
  useEffect(() => {
    if (!isHydrated || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        UNDO_ACTION_LOG_STORAGE_KEY,
        JSON.stringify(actionLogs),
      );
    } catch (err) {
      console.warn('Failed to persist undo action logs:', err);
    }
  }, [actionLogs, isHydrated]);

  const recordAction = useCallback((input: UndoActionLogInput) => {
    const entry = createUndoActionLogEntry(input);
    setActionLogs((prev) => {
      const next = prependUndoActionLog(prev, entry, MAX_UNDO_ACTION_LOGS);
      logsRef.current = next;
      return next;
    });
    return entry;
  }, []);

  const clearActionLogs = useCallback(() => {
    logsRef.current = [];
    setActionLogs([]);
  }, []);

  const executeUndo = useCallback(
    async (entryId: string): Promise<boolean> => {
      const entry = logsRef.current.find((item) => item.id === entryId);
      if (!entry) return false;
      if (undoingIdsRef.current[entryId]) return false;

      undoingIdsRef.current = { ...undoingIdsRef.current, [entryId]: true };
      setUndoingIds((prev) => ({ ...prev, [entryId]: true }));

      const existingTask = allTasksRef.current.find(
        (t) => t.id === entry.taskId,
      );

      // 楽観的 UI 更新
      if (entry.revertPatch.status !== undefined) {
        const nextStatus = entry.revertPatch.status;
        if (nextStatus === 'Done') {
          setTasks((prev) => prev.filter((t) => t.id !== entry.taskId));
          if (existingTask) {
            const updatedTask: Task = {
              ...existingTask,
              ...entry.revertPatch,
            };
            setCompletedTasks((prev) =>
              prev.some((t) => t.id === entry.taskId)
                ? prev.map((t) => (t.id === entry.taskId ? updatedTask : t))
                : [updatedTask, ...prev],
            );
          }
        } else {
          setCompletedTasks((prev) =>
            prev.filter((t) => t.id !== entry.taskId),
          );
          setTasks((prev) => {
            if (prev.some((t) => t.id === entry.taskId)) {
              return prev.map((t) =>
                t.id === entry.taskId ? { ...t, ...entry.revertPatch } : t,
              );
            }
            if (existingTask) {
              return [{ ...existingTask, ...entry.revertPatch }, ...prev];
            }
            return prev;
          });
        }
      } else {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === entry.taskId ? { ...t, ...entry.revertPatch } : t,
          ),
        );
      }

      onSyncStart();
      try {
        const res = await atlasFetch(`/pieces/${entry.taskId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...entry.revertPatch,
            source: entry.taskSource,
          }),
        });

        if (!res.ok) {
          throw new Error(`Failed to undo action (${res.status})`);
        }

        setActionLogs((prev) => {
          const next = removeUndoActionLog(prev, entryId);
          logsRef.current = next;
          return next;
        });
        addToast(entry.revertSuccessMessage, 'info');
        void fetchTasks(true);
        return true;
      } catch (err) {
        console.warn('Undo action failed:', err);
        void fetchTasks(true);
        addToast(entry.revertErrorMessage, 'alert');
        return false;
      } finally {
        const nextUndoing = { ...undoingIdsRef.current };
        delete nextUndoing[entryId];
        undoingIdsRef.current = nextUndoing;
        setUndoingIds((prev) => {
          const next = { ...prev };
          delete next[entryId];
          return next;
        });
        onSyncEnd();
      }
    },
    [
      setTasks,
      setCompletedTasks,
      fetchTasks,
      onSyncStart,
      onSyncEnd,
      addToast,
    ],
  );

  const undoLatest = useCallback((): boolean => {
    const latest = logsRef.current[0];
    if (!latest || undoingIdsRef.current[latest.id]) {
      return false;
    }
    void executeUndo(latest.id);
    return true;
  }, [executeUndo]);

  return {
    actionLogs,
    undoingIds,
    recordAction,
    executeUndo,
    undoLatest,
    clearActionLogs,
  };
}
