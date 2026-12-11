'use client';

import { useCallback, useState } from 'react';
import type React from 'react';

export const TASK_DRAG_MIME = 'application/x-gleis-task-id';

export const NEST_DROP_TARGET_CLASS = '!border-violet-400';

interface UseTaskNestDragOptions {
  onNestTask: (childId: string, targetParentId: string) => void | Promise<void>;
}

export function useTaskNestDrag({ onNestTask }: UseTaskNestDragOptions) {
  const [draggingTaskId, setDraggingTaskId] = useState<string | null>(null);
  const [nestTargetTaskId, setNestTargetTaskId] = useState<string | null>(null);

  const clearDragState = useCallback(() => {
    setDraggingTaskId(null);
    setNestTargetTaskId(null);
  }, []);

  const getDragSourceProps = useCallback(
    (taskId: string, enabled = true) => ({
      draggable: enabled,
      onDragStart: (e: React.DragEvent) => {
        if (!enabled) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.effectAllowed = 'move';
        try {
          e.dataTransfer.setData(TASK_DRAG_MIME, taskId);
          e.dataTransfer.setData('text/plain', taskId);
        } catch {
          // Ignore environments that restrict dataTransfer writes
        }
        setDraggingTaskId(taskId);
      },
      onDragEnd: () => {
        clearDragState();
      },
    }),
    [clearDragState],
  );

  const getDropTargetProps = useCallback(
    (targetTaskId: string, enabled = true) => ({
      onDragOver: (e: React.DragEvent) => {
        if (!enabled) return;
        const sourceId = draggingTaskId;
        if (!sourceId || sourceId === targetTaskId) return;
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = 'move';
        if (nestTargetTaskId !== targetTaskId) {
          setNestTargetTaskId(targetTaskId);
        }
      },
      onDragLeave: (e: React.DragEvent) => {
        if (!enabled) return;
        const related = e.relatedTarget as Node | null;
        if (related && e.currentTarget.contains(related)) return;
        setNestTargetTaskId((prev) => (prev === targetTaskId ? null : prev));
      },
      onDrop: (e: React.DragEvent) => {
        if (!enabled) return;
        const sourceId =
          draggingTaskId ||
          e.dataTransfer.getData(TASK_DRAG_MIME) ||
          e.dataTransfer.getData('text/plain');
        if (!sourceId || sourceId === targetTaskId) return;
        e.preventDefault();
        e.stopPropagation();
        clearDragState();
        void onNestTask(sourceId, targetTaskId);
      },
    }),
    [draggingTaskId, nestTargetTaskId, clearDragState, onNestTask],
  );

  return {
    draggingTaskId,
    nestTargetTaskId,
    setDraggingTaskId,
    clearDragState,
    getDragSourceProps,
    getDropTargetProps,
  };
}
