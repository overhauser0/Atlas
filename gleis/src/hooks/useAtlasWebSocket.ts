'use client';

import { useCallback } from 'react';
import {
  useAtlasWebSocket as useSharedAtlasWebSocket,
  type AtlasWsMessage,
} from '@atlas/shared/hooks/useAtlasWebSocket';

export function useAtlasWebSocket(
  onRefreshPieces: (force: boolean) => void,
  onRefreshNotifications: () => void,
  enabled = true,
) {
  const handleMessage = useCallback(
    (data: AtlasWsMessage) => {
      if (data.type === 'REFRESH_PIECES') {
        onRefreshPieces(true);
      } else if (data.type === 'REFRESH_NOTIFICATIONS') {
        onRefreshNotifications();
      } else if (data.type === 'REFRESH_NOTES') {
        window.dispatchEvent(new Event('refresh_notes'));
      } else if (data.type === 'REFRESH_REVIEWS') {
        window.dispatchEvent(new Event('refresh_reviews'));
      }
    },
    [onRefreshPieces, onRefreshNotifications],
  );

  return useSharedAtlasWebSocket({
    clientType: 'gleis',
    deviceIdStorageKey: 'gleis_device_id',
    enabled,
    initialStatus: 'connecting',
    onMessage: handleMessage,
  });
}
