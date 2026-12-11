'use client';

import { useCallback, useState } from 'react';
import { atlasFetch } from '../api';

interface UsePieceNotionSyncOptions {
  syncIntervalMinutes: number;
  onSyncStart: () => void;
  onSyncEnd: () => void;
}

export function usePieceNotionSync({
  syncIntervalMinutes,
  onSyncStart,
  onSyncEnd,
}: UsePieceNotionSyncOptions) {
  const [lastSyncTime, setLastSyncTime] = useState<number | null>(null);

  const fetchLastSyncTime = useCallback(async (): Promise<number | null> => {
    try {
      const res = await atlasFetch('/pieces/sync', { method: 'GET' });
      if (!res.ok) return null;
      const syncInfo = (await res.json()) as { lastSyncTime?: string };
      if (!syncInfo.lastSyncTime) return null;
      const time = new Date(syncInfo.lastSyncTime).getTime();
      if (Number.isNaN(time)) return null;
      setLastSyncTime(time);
      return time;
    } catch (e) {
      console.warn(e);
      return null;
    }
  }, []);

  const handleNotionSync = useCallback(
    async (force = false) => {
      onSyncStart();
      try {
        const last = (await fetchLastSyncTime()) || 0;
        if (force || Date.now() - last >= syncIntervalMinutes * 60 * 1000) {
          await atlasFetch('/pieces/sync', { method: 'POST' });
        }
      } catch (e) {
        console.warn(e);
      } finally {
        onSyncEnd();
      }
    },
    [fetchLastSyncTime, onSyncStart, onSyncEnd, syncIntervalMinutes],
  );

  return {
    lastSyncTime,
    fetchLastSyncTime,
    handleNotionSync,
  };
}
