import { useCallback, useEffect, useRef, useState } from 'react';
import { atlasFetch } from '@atlas/shared/api';
import type { Task } from '@/types';
import type { ToastAddFn } from '@/components/ui/Toast';
import { triggerHaptics } from '@/lib/haptics';
import { calculateElapsedMinutes } from '@/utils/task';

export type FocusTimerMode = 'pomodoro' | 'stopwatch';

const POMODORO_SECONDS = 25 * 60;

export const formatFocusTime = (totalSec: number) => {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
};

export function useFocusSession(
  addToast: ToastAddFn,
  onDurationCommitted?: () => void,
) {
  const [task, setTask] = useState<Partial<Task> | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<FocusTimerMode>('pomodoro');
  const [seconds, setSeconds] = useState(POMODORO_SECONDS);
  const [isActive, setIsActive] = useState(false);
  const [unsavedSeconds, setUnsavedSeconds] = useState(0);

  const taskRef = useRef<Partial<Task> | null>(null);
  const modeRef = useRef<FocusTimerMode>('pomodoro');
  const secondsRef = useRef<number>(POMODORO_SECONDS);
  const isActiveRef = useRef<boolean>(false);
  const unsavedSecondsRef = useRef<number>(0);
  const lastTickMsRef = useRef<number | null>(null);

  const commitDurationDelta = useCallback(
    async (
      targetTask: Partial<Task> | null,
      minutesToAdd: number,
      options?: { isPomodoroComplete?: boolean },
    ): Promise<boolean> => {
      if (!targetTask?.id || minutesToAdd <= 0) {
        if (options?.isPomodoroComplete) {
          addToast(
            'ポモドーロ（25分）が終了しました！小休憩に入りましょう',
            'info',
            { icon: 'coffee' },
          );
        }
        return false;
      }

      try {
        const res = await atlasFetch(`/pieces/${targetTask.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            duration_minutes_delta: minutesToAdd,
            ...(targetTask.source ? { source: targetTask.source } : {}),
          }),
        });
        if (!res.ok) {
          throw new Error(`Failed to record focus duration (${res.status})`);
        }
        const data = (await res.json().catch(() => null)) as {
          piece?: { duration_minutes?: number | null };
        } | null;
        const updatedDuration = data?.piece?.duration_minutes;
        if (
          typeof updatedDuration === 'number' &&
          taskRef.current?.id === targetTask.id
        ) {
          const nextTask = {
            ...taskRef.current,
            duration_minutes: updatedDuration,
          };
          taskRef.current = nextTask;
          setTask(nextTask);
        }
        onDurationCommitted?.();
        if (options?.isPomodoroComplete) {
          addToast(
            `ポモドーロ（25分）が終了しました！+${minutesToAdd}分を記録しました`,
            'info',
            { icon: 'coffee' },
          );
        } else {
          addToast(`集中時間 +${minutesToAdd}分 を記録しました`, 'info');
        }
        return true;
      } catch (e) {
        console.error('Failed to record focus duration:', e);
        addToast('集中時間の記録に失敗しました', 'alert');
        return false;
      }
    },
    [addToast, onDurationCommitted],
  );

  const syncRunningElapsed = useCallback(() => {
    if (!isActiveRef.current || lastTickMsRef.current === null) return 0;
    const now = Date.now();
    const deltaSec = Math.floor((now - lastTickMsRef.current) / 1000);
    if (deltaSec <= 0) return 0;

    lastTickMsRef.current += deltaSec * 1000;

    if (modeRef.current === 'stopwatch') {
      unsavedSecondsRef.current += deltaSec;
      secondsRef.current += deltaSec;
      setUnsavedSeconds(unsavedSecondsRef.current);
      setSeconds(secondsRef.current);
      return deltaSec;
    }

    const actualElapsed = Math.min(secondsRef.current, deltaSec);
    unsavedSecondsRef.current += actualElapsed;
    secondsRef.current -= actualElapsed;
    setUnsavedSeconds(unsavedSecondsRef.current);
    setSeconds(secondsRef.current);
    return actualElapsed;
  }, []);

  const flushUnsavedDuration = useCallback(
    (
      targetTask: Partial<Task> | null,
      options?: { isPomodoroComplete?: boolean },
    ) => {
      const minutesToAdd = calculateElapsedMinutes(unsavedSecondsRef.current);
      unsavedSecondsRef.current = 0;
      setUnsavedSeconds(0);

      if (minutesToAdd > 0 && targetTask?.id) {
        void commitDurationDelta(targetTask, minutesToAdd, options);
      } else if (options?.isPomodoroComplete) {
        addToast(
          'ポモドーロ（25分）が終了しました！小休憩に入りましょう',
          'info',
          { icon: 'coffee' },
        );
      }
    },
    [addToast, commitDurationDelta],
  );

  useEffect(() => {
    if (!isActive || !task) return;

    const interval = setInterval(() => {
      syncRunningElapsed();

      if (modeRef.current === 'pomodoro' && secondsRef.current <= 0) {
        isActiveRef.current = false;
        lastTickMsRef.current = null;
        setIsActive(false);
        triggerHaptics([100, 50, 100]);
        flushUnsavedDuration(taskRef.current, { isPomodoroComplete: true });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isActive, task, syncRunningElapsed, flushUnsavedDuration]);

  const clearSessionState = useCallback(() => {
    isActiveRef.current = false;
    lastTickMsRef.current = null;
    taskRef.current = null;
    modeRef.current = 'pomodoro';
    secondsRef.current = POMODORO_SECONDS;
    unsavedSecondsRef.current = 0;

    setIsActive(false);
    setIsOpen(false);
    setTask(null);
    setMode('pomodoro');
    setSeconds(POMODORO_SECONDS);
    setUnsavedSeconds(0);
  }, []);

  const startFocus = useCallback(
    (nextTask: Partial<Task>) => {
      if (!nextTask) return;
      const prevTask = taskRef.current;
      const isSameTask =
        Boolean(prevTask && nextTask.id && prevTask.id === nextTask.id);

      if (isSameTask) {
        const mergedTask: Partial<Task> = {
          ...prevTask,
          ...nextTask,
          duration_minutes:
            nextTask.duration_minutes !== undefined
              ? nextTask.duration_minutes
              : prevTask?.duration_minutes,
        };
        taskRef.current = mergedTask;
        setTask(mergedTask);
        setIsOpen(true);
        return;
      }

      if (prevTask) {
        syncRunningElapsed();
        isActiveRef.current = false;
        lastTickMsRef.current = null;
        setIsActive(false);
        flushUnsavedDuration(prevTask);
      }

      taskRef.current = nextTask;
      modeRef.current = 'pomodoro';
      secondsRef.current = POMODORO_SECONDS;
      unsavedSecondsRef.current = 0;
      isActiveRef.current = false;
      lastTickMsRef.current = null;

      setTask(nextTask);
      setMode('pomodoro');
      setSeconds(POMODORO_SECONDS);
      setUnsavedSeconds(0);
      setIsActive(false);
      setIsOpen(true);
    },
    [syncRunningElapsed, flushUnsavedDuration],
  );

  const minimizeFocus = useCallback(() => {
    setIsOpen(false);
  }, []);

  const restoreFocus = useCallback(() => {
    if (taskRef.current) setIsOpen(true);
  }, []);

  const endFocus = useCallback(() => {
    syncRunningElapsed();
    const targetTask = taskRef.current;
    isActiveRef.current = false;
    lastTickMsRef.current = null;
    flushUnsavedDuration(targetTask);
    clearSessionState();
  }, [syncRunningElapsed, flushUnsavedDuration, clearSessionState]);

  const completeTask = useCallback(async (): Promise<boolean> => {
    const targetTask = taskRef.current;
    if (!targetTask?.id) return false;

    syncRunningElapsed();
    isActiveRef.current = false;
    lastTickMsRef.current = null;
    setIsActive(false);

    const snapshotUnsaved = unsavedSecondsRef.current;
    const minutesToAdd = calculateElapsedMinutes(snapshotUnsaved);
    unsavedSecondsRef.current = 0;
    setUnsavedSeconds(0);

    try {
      const res = await atlasFetch(`/pieces/${targetTask.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'Done',
          ...(minutesToAdd > 0
            ? { duration_minutes_delta: minutesToAdd }
            : {}),
          ...(targetTask.source ? { source: targetTask.source } : {}),
        }),
      });
      if (!res.ok) {
        throw new Error(`Failed to complete task (${res.status})`);
      }
      addToast(
        minutesToAdd > 0
          ? `タスクを完了にしました！（+${minutesToAdd}分を記録）お疲れ様でした！`
          : 'タスクを完了にしました！お疲れ様でした！',
        'info',
      );
      clearSessionState();
      onDurationCommitted?.();
      return true;
    } catch (e) {
      unsavedSecondsRef.current = snapshotUnsaved;
      setUnsavedSeconds(snapshotUnsaved);
      console.error('Failed to complete task:', e);
      addToast('ステータスの更新に失敗しました', 'alert');
      return false;
    }
  }, [addToast, syncRunningElapsed, clearSessionState, onDurationCommitted]);

  const changeMode = useCallback(
    (newMode: FocusTimerMode) => {
      if (newMode === modeRef.current) return;
      syncRunningElapsed();
      isActiveRef.current = false;
      lastTickMsRef.current = null;
      setIsActive(false);

      flushUnsavedDuration(taskRef.current);

      const nextSeconds = newMode === 'pomodoro' ? POMODORO_SECONDS : 0;
      modeRef.current = newMode;
      secondsRef.current = nextSeconds;
      setMode(newMode);
      setSeconds(nextSeconds);
    },
    [syncRunningElapsed, flushUnsavedDuration],
  );

  const toggleRunning = useCallback(() => {
    if (isActiveRef.current) {
      syncRunningElapsed();
      isActiveRef.current = false;
      lastTickMsRef.current = null;
      setIsActive(false);
      return;
    }

    if (modeRef.current === 'pomodoro' && secondsRef.current <= 0) {
      secondsRef.current = POMODORO_SECONDS;
      setSeconds(POMODORO_SECONDS);
    }

    lastTickMsRef.current = Date.now();
    isActiveRef.current = true;
    setIsActive(true);
  }, [syncRunningElapsed]);

  const resetTimer = useCallback(() => {
    isActiveRef.current = false;
    lastTickMsRef.current = null;
    unsavedSecondsRef.current = 0;

    const nextSeconds = modeRef.current === 'pomodoro' ? POMODORO_SECONDS : 0;
    secondsRef.current = nextSeconds;

    setIsActive(false);
    setUnsavedSeconds(0);
    setSeconds(nextSeconds);
  }, []);

  const syncTaskDuration = useCallback(
    (taskId: string, durationMinutes: number | null | undefined) => {
      if (!taskRef.current || taskRef.current.id !== taskId) return;
      if (taskRef.current.duration_minutes === durationMinutes) return;
      const nextTask = {
        ...taskRef.current,
        duration_minutes: durationMinutes,
      };
      taskRef.current = nextTask;
      setTask(nextTask);
    },
    [],
  );

  return {
    task,
    isOpen,
    isMinimized: Boolean(task) && !isOpen,
    mode,
    seconds,
    unsavedMinutes: calculateElapsedMinutes(unsavedSeconds),
    isActive,
    startFocus,
    minimizeFocus,
    restoreFocus,
    endFocus,
    completeTask,
    changeMode,
    toggleRunning,
    resetTimer,
    syncTaskDuration,
  };
}
