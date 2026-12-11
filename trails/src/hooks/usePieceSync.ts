// trails/src/hooks/usePieceSync.ts
import { useState, useCallback } from 'react';
import { LifeItem } from '@/types';
import { atlasFetch } from '@atlas/shared/api';
import { usePieceNotionSync } from '@atlas/shared/hooks/usePieceNotionSync';
import { mapApiPieceToLifeItem, type RawApiPiece } from '@/utils/piece';

export const usePieceSync = (
  isAuthenticated: boolean,
  onSyncStart: () => void,
  onSyncEnd: () => void,
) => {
  const [items, setItems] = useState<LifeItem[]>([]);
  const [events, setEvents] = useState<LifeItem[]>([]);
  const [tasks, setTasks] = useState<LifeItem[]>([]);
  const [notes, setNotes] = useState<LifeItem[]>([]);
  const [isPiecesLoading, setIsPiecesLoading] = useState(true);

  const { lastSyncTime, fetchLastSyncTime, handleNotionSync } =
    usePieceNotionSync({
      syncIntervalMinutes: 15,
      onSyncStart,
      onSyncEnd,
    });

  const fetchPieces = useCallback(
    async (isSilent = false) => {
      if (!isAuthenticated) return;
      if (!isSilent) setIsPiecesLoading(true);

      try {
        await fetchLastSyncTime();
        const res = await atlasFetch(
          '/pieces?area=Life&excludeStatus=Canceled',
          { method: 'GET' },
        );

        if (!res.ok) return;

        const data = (await res.json()) as { pieces?: RawApiPiece[] };
        const pieces = Array.isArray(data.pieces) ? data.pieces : [];

        const mappedItems: LifeItem[] = pieces
          .filter((p) => p.area === 'Life')
          .map((p) => mapApiPieceToLifeItem(p));

        setItems(mappedItems);
        setEvents(mappedItems.filter((i) => i.type === 'Event'));
        setTasks(mappedItems.filter((i) => i.type === 'Task'));
        setNotes(mappedItems.filter((i) => i.type === 'Note'));
      } finally {
        setIsPiecesLoading(false);
      }
    },
    [isAuthenticated, fetchLastSyncTime],
  );

  return {
    items,
    events,
    tasks,
    notes,
    isPiecesLoading,
    lastSyncTime,
    fetchPieces,
    handleNotionSync,
  };
};
