'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SparkItem } from '@/types';
import {
  SPARK_QUEUE_CHANGED_EVENT,
  SPARK_QUEUE_STORAGE_KEY,
  flushSparkQueue,
  loadSparkQueue,
  removeSparkQueueItem,
  submitOrQueueSpark,
  type FlushSparkQueueResult,
  type QueuedSpark,
  type SparkPayload,
  type SubmitOrQueueSparkResult,
  type SyncedSparkResult,
} from '@/utils/sparkQueue';

const AUTO_RETRY_INTERVAL_MS = 30_000;

export interface UseSparkOfflineQueueOptions {
  enabled: boolean;
  onSynced?: (synced: SyncedSparkResult[]) => void;
  onItemSynced?: (created: SparkItem | null, queued: QueuedSpark) => void;
}

export function useSparkOfflineQueue({
  enabled,
  onSynced,
  onItemSynced,
}: UseSparkOfflineQueueOptions) {
  const [queuedSparks, setQueuedSparks] = useState<QueuedSpark[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [isFlushing, setIsFlushing] = useState(false);

  const onSyncedRef = useRef(onSynced);
  const onItemSyncedRef = useRef(onItemSynced);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    onSyncedRef.current = onSynced;
  }, [onSynced]);

  useEffect(() => {
    onItemSyncedRef.current = onItemSynced;
  }, [onItemSynced]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const reloadQueue = useCallback(() => {
    setQueuedSparks(loadSparkQueue());
  }, []);

  // 初期ロードと他タブ／他コンポーネントとのキュー同期
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(navigator.onLine);
    reloadQueue();

    const handleQueueChanged = () => reloadQueue();
    const handleStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === SPARK_QUEUE_STORAGE_KEY) {
        reloadQueue();
      }
    };
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener(SPARK_QUEUE_CHANGED_EVENT, handleQueueChanged);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener(SPARK_QUEUE_CHANGED_EVENT, handleQueueChanged);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [reloadQueue]);

  const flushQueue = useCallback(async (): Promise<FlushSparkQueueResult> => {
    if (!enabledRef.current) {
      const current = loadSparkQueue();
      return {
        synced: [],
        remainingCount: current.length,
        unauthorized: false,
        lastError: null,
      };
    }

    setIsFlushing(true);
    try {
      const result = await flushSparkQueue({
        onItemSynced: (created, queued) => {
          onItemSyncedRef.current?.(created, queued);
        },
      });
      reloadQueue();
      if (result.synced.length > 0) {
        onSyncedRef.current?.(result.synced);
      }
      return result;
    } finally {
      setIsFlushing(false);
    }
  }, [reloadQueue]);

  const submitSpark = useCallback(
    async (payload: SparkPayload): Promise<SubmitOrQueueSparkResult> => {
      const result = await submitOrQueueSpark(payload);
      reloadQueue();
      return result;
    },
    [reloadQueue],
  );

  const removeQueued = useCallback(
    (localId: string) => {
      removeSparkQueueItem(localId);
      reloadQueue();
    },
    [reloadQueue],
  );

  const hasQueued = queuedSparks.length > 0;

  // 初回マウント／ログイン直後に既存の未送信キューがあれば自動フラッシュ
  useEffect(() => {
    if (!enabled) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (loadSparkQueue().length === 0) return;
    void flushQueue();
  }, [enabled, flushQueue]);

  // オンライン復帰時・バックグラウンド復帰時・定期リトライ（電波が不安定で navigator.onLine が true のままのケース対策）
  useEffect(() => {
    if (!enabled || !hasQueued) return;

    const triggerIfVisibleAndOnline = () => {
      if (
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible' &&
        navigator.onLine
      ) {
        void flushQueue();
      }
    };

    const handleOnline = () => {
      void flushQueue();
    };

    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', triggerIfVisibleAndOnline);
    const intervalId = window.setInterval(
      triggerIfVisibleAndOnline,
      AUTO_RETRY_INTERVAL_MS,
    );

    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener(
        'visibilitychange',
        triggerIfVisibleAndOnline,
      );
      window.clearInterval(intervalId);
    };
  }, [enabled, hasQueued, flushQueue]);

  return {
    queuedSparks,
    isOnline,
    isFlushing,
    submitSpark,
    flushQueue,
    removeQueued,
    reloadQueue,
  };
}
