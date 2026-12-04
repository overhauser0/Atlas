import { describe, expect, it, vi } from 'vitest';
import {
  SPARK_QUEUE_STORAGE_KEY,
  enqueueSparkItem,
  flushSparkQueue,
  getHadSparkSession,
  isRetryableSparkHttpStatus,
  loadSparkQueue,
  removeSparkQueueItem,
  setHadSparkSession,
  submitOrQueueSpark,
  type SparkPayload,
  type SparkStorageLike,
} from '../sparkQueue';

class MemoryStorage implements SparkStorageLike {
  private readonly store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }
}

const makePayload = (content: string, time = '12:30'): SparkPayload => ({
  content,
  recorded_at: `2026-12-04T${time}:00+09:00`,
  target_date: '2026-12-04',
});

const jsonResponse = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('sparkQueue', () => {
  describe('storage operations', () => {
    it('enqueues in FIFO order, loads, and removes items', () => {
      const storage = new MemoryStorage();
      const first = enqueueSparkItem(makePayload('1st memo', '10:00'), null, storage);
      const second = enqueueSparkItem(makePayload('2nd memo', '10:05'), 'offline', storage);

      const loaded = loadSparkQueue(storage);
      expect(loaded.map((i) => i.content)).toEqual(['1st memo', '2nd memo']);
      expect(loaded[1].lastError).toBe('offline');

      removeSparkQueueItem(first.localId, storage);
      expect(loadSparkQueue(storage).map((i) => i.localId)).toEqual([
        second.localId,
      ]);

      removeSparkQueueItem(second.localId, storage);
      expect(loadSparkQueue(storage)).toEqual([]);
      expect(storage.getItem(SPARK_QUEUE_STORAGE_KEY)).toBeNull();
    });

    it('recovers gracefully from corrupted JSON or invalid items', () => {
      const storage = new MemoryStorage();
      storage.setItem(SPARK_QUEUE_STORAGE_KEY, '{not-valid-json');
      expect(loadSparkQueue(storage)).toEqual([]);

      storage.setItem(
        SPARK_QUEUE_STORAGE_KEY,
        JSON.stringify([
          { localId: 'bad', content: '   ' },
          {
            localId: 'ok-1',
            content: 'valid',
            recorded_at: '2026-12-04T12:00:00+09:00',
            target_date: '2026-12-04',
          },
        ]),
      );
      const loaded = loadSparkQueue(storage);
      expect(loaded).toHaveLength(1);
      expect(loaded[0].localId).toBe('ok-1');
    });

    it('persists and clears session hint flag', () => {
      const storage = new MemoryStorage();
      expect(getHadSparkSession(storage)).toBe(false);
      setHadSparkSession(true, storage);
      expect(getHadSparkSession(storage)).toBe(true);
      setHadSparkSession(false, storage);
      expect(getHadSparkSession(storage)).toBe(false);
    });
  });

  describe('isRetryableSparkHttpStatus', () => {
    it('treats timeout, rate-limit, and 5xx as retryable but 400/401 as non-retryable', () => {
      expect(isRetryableSparkHttpStatus(408)).toBe(true);
      expect(isRetryableSparkHttpStatus(429)).toBe(true);
      expect(isRetryableSparkHttpStatus(500)).toBe(true);
      expect(isRetryableSparkHttpStatus(502)).toBe(true);
      expect(isRetryableSparkHttpStatus(503)).toBe(true);
      expect(isRetryableSparkHttpStatus(504)).toBe(true);

      expect(isRetryableSparkHttpStatus(400)).toBe(false);
      expect(isRetryableSparkHttpStatus(401)).toBe(false);
      expect(isRetryableSparkHttpStatus(404)).toBe(false);
    });
  });

  describe('submitOrQueueSpark', () => {
    it('immediately queues locally when offline without calling transport', async () => {
      const storage = new MemoryStorage();
      const transport = vi.fn();

      const result = await submitOrQueueSpark(makePayload('地下鉄メモ'), {
        isOnline: false,
        storage,
        transport,
      });

      expect(transport).not.toHaveBeenCalled();
      expect(result.status).toBe('queued');
      if (result.status === 'queued') {
        expect(result.reason).toBe('offline');
      }
      expect(loadSparkQueue(storage)).toHaveLength(1);
    });

    it('sends directly when online and does not enqueue on 201', async () => {
      const storage = new MemoryStorage();
      const transport = vi.fn().mockResolvedValue(
        jsonResponse(
          {
            data: {
              id: 'server-uuid-1',
              content: '通常メモ',
              recorded_at: '2026-12-04T12:30:00+09:00',
              target_date: '2026-12-04',
            },
          },
          201,
        ),
      );

      const result = await submitOrQueueSpark(makePayload('通常メモ'), {
        isOnline: true,
        storage,
        transport,
      });

      expect(result.status).toBe('sent');
      if (result.status === 'sent') {
        expect(result.spark?.id).toBe('server-uuid-1');
      }
      expect(loadSparkQueue(storage)).toEqual([]);
    });

    it('caches locally when transport throws a network error or times out', async () => {
      const storage = new MemoryStorage();
      const failingTransport = vi
        .fn()
        .mockRejectedValue(new TypeError('Failed to fetch'));

      const netRes = await submitOrQueueSpark(makePayload('圏外メモ'), {
        isOnline: true,
        storage,
        transport: failingTransport,
      });
      expect(netRes.status).toBe('queued');

      const slowTransport = vi.fn().mockImplementation(
        (_payload, signal: AbortSignal) =>
          new Promise<Response>((_resolve, reject) => {
            signal.addEventListener('abort', () => {
              const abortErr = new Error('Aborted');
              abortErr.name = 'AbortError';
              reject(abortErr);
            });
          }),
      );

      const timeoutRes = await submitOrQueueSpark(makePayload('低速回線メモ'), {
        isOnline: true,
        timeoutMs: 25,
        storage,
        transport: slowTransport,
      });
      expect(timeoutRes.status).toBe('queued');
      if (timeoutRes.status === 'queued') {
        expect(timeoutRes.message).toContain('タイムアウト');
      }

      expect(loadSparkQueue(storage).map((i) => i.content)).toEqual([
        '圏外メモ',
        '低速回線メモ',
      ]);
    });

    it('caches locally on 503 and 401, but rejects 400 validation errors without queueing', async () => {
      const storage = new MemoryStorage();

      const res503 = await submitOrQueueSpark(makePayload('503メモ'), {
        isOnline: true,
        storage,
        transport: vi.fn().mockResolvedValue(jsonResponse({ message: 'unavailable' }, 503)),
      });
      expect(res503.status).toBe('queued');

      const res401 = await submitOrQueueSpark(makePayload('401メモ'), {
        isOnline: true,
        storage,
        transport: vi.fn().mockResolvedValue(jsonResponse({ message: 'unauthorized' }, 401)),
      });
      expect(res401.status).toBe('unauthorized');

      const res400 = await submitOrQueueSpark(makePayload('400メモ'), {
        isOnline: true,
        storage,
        transport: vi.fn().mockResolvedValue(jsonResponse({ message: '不正な日付' }, 400)),
      });
      expect(res400).toEqual({ status: 'error', message: '不正な日付' });

      expect(loadSparkQueue(storage).map((i) => i.content)).toEqual([
        '503メモ',
        '401メモ',
      ]);
    });
  });

  describe('flushSparkQueue', () => {
    it('flushes queued sparks in FIFO order and removes them as each succeeds', async () => {
      const storage = new MemoryStorage();
      enqueueSparkItem(makePayload('1番目', '09:00'), null, storage);
      enqueueSparkItem(makePayload('2番目', '09:05'), null, storage);

      const sentOrder: string[] = [];
      const transport = vi.fn().mockImplementation(async (payload: SparkPayload) => {
        sentOrder.push(payload.content);
        return jsonResponse(
          {
            data: {
              id: `srv-${sentOrder.length}`,
              ...payload,
            },
          },
          201,
        );
      });

      const result = await flushSparkQueue({
        isOnline: true,
        storage,
        transport,
      });

      expect(sentOrder).toEqual(['1番目', '2番目']);
      expect(result.synced).toHaveLength(2);
      expect(result.remainingCount).toBe(0);
      expect(loadSparkQueue(storage)).toEqual([]);
    });

    it('stops on retryable failure while keeping already-sent items removed', async () => {
      const storage = new MemoryStorage();
      enqueueSparkItem(makePayload('成功する1件目', '09:00'), null, storage);
      enqueueSparkItem(makePayload('失敗する2件目', '09:05'), null, storage);
      enqueueSparkItem(makePayload('後続の3件目', '09:10'), null, storage);

      let call = 0;
      const transport = vi.fn().mockImplementation(async (payload: SparkPayload) => {
        call += 1;
        if (call === 1) {
          return jsonResponse({ data: { id: 'srv-1', ...payload } }, 201);
        }
        throw new TypeError('Failed to fetch');
      });

      const result = await flushSparkQueue({
        isOnline: true,
        storage,
        transport,
      });

      expect(call).toBe(2);
      expect(result.synced).toHaveLength(1);
      expect(result.remainingCount).toBe(2);

      const remaining = loadSparkQueue(storage);
      expect(remaining.map((i) => i.content)).toEqual([
        '失敗する2件目',
        '後続の3件目',
      ]);
      expect(remaining[0].retryCount).toBe(1);
      expect(remaining[1].retryCount).toBe(0);
    });

    it('skips a 400 client-error item and still flushes newer valid items', async () => {
      const storage = new MemoryStorage();
      enqueueSparkItem(makePayload('壊れた1件目', '09:00'), null, storage);
      enqueueSparkItem(makePayload('正常な2件目', '09:05'), null, storage);

      const transport = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ message: 'Bad request' }, 400))
        .mockResolvedValueOnce(
          jsonResponse(
            {
              data: {
                id: 'srv-2',
                ...makePayload('正常な2件目', '09:05'),
              },
            },
            201,
          ),
        );

      const result = await flushSparkQueue({
        isOnline: true,
        storage,
        transport,
      });

      expect(result.synced).toHaveLength(1);
      expect(result.synced[0].queued.content).toBe('正常な2件目');
      expect(result.remainingCount).toBe(1);
      expect(loadSparkQueue(storage)[0].content).toBe('壊れた1件目');
    });
  });
});
