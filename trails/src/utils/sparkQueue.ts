import type { SparkItem } from '@/types';
import { atlasFetch } from '@atlas/shared/api';

export interface SparkPayload {
  content: string;
  recorded_at: string;
  target_date: string;
}

export interface QueuedSpark extends SparkPayload {
  localId: string;
  created_at: string;
  retryCount: number;
  lastError: string | null;
}

export interface SparkStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SPARK_QUEUE_STORAGE_KEY = 'trails_spark_offline_queue_v1';
export const SPARK_SESSION_HINT_KEY = 'trails_spark_had_session_v1';
export const SPARK_QUEUE_CHANGED_EVENT = 'trails:spark-queue-changed';
export const SPARK_REQUEST_TIMEOUT_MS = 8000;
export const SPARK_SESSION_TIMEOUT_MS = 4000;

type PostSparkOutcome =
  | { outcome: 'sent'; spark: SparkItem | null }
  | { outcome: 'unauthorized'; message: string }
  | { outcome: 'retryable_failure'; message: string }
  | { outcome: 'client_error'; message: string };

export type SubmitOrQueueSparkResult =
  | { status: 'sent'; spark: SparkItem | null }
  | {
      status: 'queued';
      queued: QueuedSpark;
      reason: 'offline' | 'network';
      message: string;
    }
  | { status: 'unauthorized'; queued: QueuedSpark; message: string }
  | { status: 'error'; message: string };

export interface SyncedSparkResult {
  queued: QueuedSpark;
  created: SparkItem | null;
}

export interface FlushSparkQueueResult {
  synced: SyncedSparkResult[];
  remainingCount: number;
  unauthorized: boolean;
  lastError: string | null;
}

export type SparkPostTransport = (
  payload: SparkPayload,
  signal: AbortSignal,
) => Promise<Response>;

const getDefaultStorage = (): SparkStorageLike | null => {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const notifyQueueChanged = () => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SPARK_QUEUE_CHANGED_EVENT));
};

const createLocalId = (): string => {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `spark-local-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

const isValidQueuedSpark = (value: unknown): value is QueuedSpark => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<QueuedSpark>;
  return (
    typeof candidate.localId === 'string' &&
    candidate.localId.length > 0 &&
    typeof candidate.content === 'string' &&
    candidate.content.trim().length > 0 &&
    typeof candidate.recorded_at === 'string' &&
    typeof candidate.target_date === 'string'
  );
};

export const isRetryableSparkHttpStatus = (status: number): boolean =>
  status === 408 || status === 429 || status >= 500;

export const loadSparkQueue = (
  storage: SparkStorageLike | null = getDefaultStorage(),
): QueuedSpark[] => {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SPARK_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidQueuedSpark).map((item) => ({
      localId: item.localId,
      content: item.content,
      recorded_at: item.recorded_at,
      target_date: item.target_date,
      created_at:
        typeof item.created_at === 'string'
          ? item.created_at
          : new Date().toISOString(),
      retryCount:
        typeof item.retryCount === 'number' && Number.isFinite(item.retryCount)
          ? item.retryCount
          : 0,
      lastError: typeof item.lastError === 'string' ? item.lastError : null,
    }));
  } catch {
    return [];
  }
};

export const saveSparkQueue = (
  items: QueuedSpark[],
  storage: SparkStorageLike | null = getDefaultStorage(),
): void => {
  if (!storage) return;
  try {
    if (items.length === 0) {
      storage.removeItem(SPARK_QUEUE_STORAGE_KEY);
    } else {
      storage.setItem(SPARK_QUEUE_STORAGE_KEY, JSON.stringify(items));
    }
    if (storage === getDefaultStorage()) {
      notifyQueueChanged();
    }
  } catch (error) {
    console.error('Failed to persist offline spark queue:', error);
  }
};

export const enqueueSparkItem = (
  payload: SparkPayload,
  lastError: string | null = null,
  storage: SparkStorageLike | null = getDefaultStorage(),
): QueuedSpark => {
  const item: QueuedSpark = {
    localId: createLocalId(),
    content: payload.content,
    recorded_at: payload.recorded_at,
    target_date: payload.target_date,
    created_at: new Date().toISOString(),
    retryCount: 0,
    lastError,
  };
  const current = loadSparkQueue(storage);
  saveSparkQueue([...current, item], storage);
  return item;
};

export const removeSparkQueueItem = (
  localId: string,
  storage: SparkStorageLike | null = getDefaultStorage(),
): QueuedSpark[] => {
  const current = loadSparkQueue(storage);
  const next = current.filter((item) => item.localId !== localId);
  if (next.length !== current.length) {
    saveSparkQueue(next, storage);
  }
  return next;
};

export const updateSparkQueueItemFailure = (
  localId: string,
  lastError: string,
  storage: SparkStorageLike | null = getDefaultStorage(),
): QueuedSpark[] => {
  const current = loadSparkQueue(storage);
  const next = current.map((item) =>
    item.localId === localId
      ? { ...item, retryCount: item.retryCount + 1, lastError }
      : item,
  );
  saveSparkQueue(next, storage);
  return next;
};

export const getHadSparkSession = (
  storage: SparkStorageLike | null = getDefaultStorage(),
): boolean => {
  if (!storage) return false;
  try {
    return storage.getItem(SPARK_SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
};

export const setHadSparkSession = (
  hadSession: boolean,
  storage: SparkStorageLike | null = getDefaultStorage(),
): void => {
  if (!storage) return;
  try {
    if (hadSession) {
      storage.setItem(SPARK_SESSION_HINT_KEY, '1');
    } else {
      storage.removeItem(SPARK_SESSION_HINT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

const defaultSparkPostTransport: SparkPostTransport = (payload, signal) =>
  atlasFetch('/sparks', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });

export const postSparkWithTimeout = async (
  payload: SparkPayload,
  options?: {
    timeoutMs?: number;
    transport?: SparkPostTransport;
  },
): Promise<PostSparkOutcome> => {
  const timeoutMs = options?.timeoutMs ?? SPARK_REQUEST_TIMEOUT_MS;
  const transport = options?.transport ?? defaultSparkPostTransport;
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await transport(payload, controller.signal);

    if (res.ok) {
      const json = (await res.json().catch(() => null)) as {
        data?: SparkItem | null;
      } | null;
      return { outcome: 'sent', spark: json?.data ?? null };
    }

    const errorBody = (await res.json().catch(() => null)) as {
      message?: string;
    } | null;

    if (res.status === 401) {
      return {
        outcome: 'unauthorized',
        message: '再ログイン後に自動送信されます',
      };
    }

    if (isRetryableSparkHttpStatus(res.status)) {
      return {
        outcome: 'retryable_failure',
        message:
          errorBody?.message || `サーバー応答エラー (${res.status})`,
      };
    }

    return {
      outcome: 'client_error',
      message:
        errorBody?.message || `Sparkの追加に失敗しました (${res.status})`,
    };
  } catch (error) {
    if (timedOut || (error instanceof Error && error.name === 'AbortError')) {
      return {
        outcome: 'retryable_failure',
        message: '通信がタイムアウトしました',
      };
    }
    return {
      outcome: 'retryable_failure',
      message: 'ネットワークに接続できませんでした',
    };
  } finally {
    clearTimeout(timer);
  }
};

export const submitOrQueueSpark = async (
  payload: SparkPayload,
  options?: {
    isOnline?: boolean;
    timeoutMs?: number;
    storage?: SparkStorageLike | null;
    transport?: SparkPostTransport;
  },
): Promise<SubmitOrQueueSparkResult> => {
  const storage =
    options && 'storage' in options ? options.storage : getDefaultStorage();
  const isOnline =
    options?.isOnline ??
    (typeof navigator !== 'undefined' ? navigator.onLine : true);

  if (!isOnline) {
    const message = 'オフラインのためローカルに保存しました';
    const queued = enqueueSparkItem(payload, message, storage);
    return { status: 'queued', queued, reason: 'offline', message };
  }

  const result = await postSparkWithTimeout(payload, {
    timeoutMs: options?.timeoutMs,
    transport: options?.transport,
  });

  if (result.outcome === 'sent') {
    return { status: 'sent', spark: result.spark };
  }

  if (result.outcome === 'unauthorized') {
    const queued = enqueueSparkItem(payload, result.message, storage);
    return { status: 'unauthorized', queued, message: result.message };
  }

  if (result.outcome === 'retryable_failure') {
    const queued = enqueueSparkItem(payload, result.message, storage);
    return {
      status: 'queued',
      queued,
      reason: 'network',
      message: result.message,
    };
  }

  return { status: 'error', message: result.message };
};

let activeDefaultFlushPromise: Promise<FlushSparkQueueResult> | null = null;

const runFlushQueue = async (options?: {
  isOnline?: boolean;
  timeoutMs?: number;
  storage?: SparkStorageLike | null;
  transport?: SparkPostTransport;
  onItemSynced?: (created: SparkItem | null, queued: QueuedSpark) => void;
}): Promise<FlushSparkQueueResult> => {
  const storage =
    options && 'storage' in options ? options.storage : getDefaultStorage();
  const isOnline =
    options?.isOnline ??
    (typeof navigator !== 'undefined' ? navigator.onLine : true);

  const initialQueue = loadSparkQueue(storage);
  if (initialQueue.length === 0 || !isOnline) {
    return {
      synced: [],
      remainingCount: initialQueue.length,
      unauthorized: false,
      lastError: null,
    };
  }

  const synced: SyncedSparkResult[] = [];
  let unauthorized = false;
  let lastError: string | null = null;

  for (const item of initialQueue) {
    const currentOnline =
      options?.isOnline ??
      (typeof navigator !== 'undefined' ? navigator.onLine : true);
    if (!currentOnline) break;

    const result = await postSparkWithTimeout(
      {
        content: item.content,
        recorded_at: item.recorded_at,
        target_date: item.target_date,
      },
      {
        timeoutMs: options?.timeoutMs,
        transport: options?.transport,
      },
    );

    if (result.outcome === 'sent') {
      removeSparkQueueItem(item.localId, storage);
      synced.push({ queued: item, created: result.spark });
      options?.onItemSynced?.(result.spark, item);
      continue;
    }

    if (result.outcome === 'unauthorized') {
      updateSparkQueueItemFailure(item.localId, result.message, storage);
      unauthorized = true;
      lastError = result.message;
      break;
    }

    if (result.outcome === 'retryable_failure') {
      updateSparkQueueItemFailure(item.localId, result.message, storage);
      lastError = result.message;
      break;
    }

    // client_error (e.g. 400): record error on this item but continue with remaining valid items
    updateSparkQueueItemFailure(item.localId, result.message, storage);
    lastError = result.message;
  }

  const remaining = loadSparkQueue(storage);
  return {
    synced,
    remainingCount: remaining.length,
    unauthorized,
    lastError,
  };
};

export const flushSparkQueue = async (options?: {
  isOnline?: boolean;
  timeoutMs?: number;
  storage?: SparkStorageLike | null;
  transport?: SparkPostTransport;
  onItemSynced?: (created: SparkItem | null, queued: QueuedSpark) => void;
}): Promise<FlushSparkQueueResult> => {
  // Custom storage/transport (e.g. unit tests) bypasses the shared browser lock
  const usesCustomDeps = Boolean(
    options && ('storage' in options || 'transport' in options),
  );
  if (usesCustomDeps) {
    return runFlushQueue(options);
  }

  if (activeDefaultFlushPromise) {
    return activeDefaultFlushPromise;
  }

  const promise = runFlushQueue(options).finally(() => {
    activeDefaultFlushPromise = null;
  });
  activeDefaultFlushPromise = promise;
  return promise;
};
