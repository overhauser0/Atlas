'use client';

import { useCallback } from 'react';
import {
  useAtlasWebSocket as useSharedAtlasWebSocket,
  type AtlasWsMessage,
  type OpenPieceModalPayload,
} from '@atlas/shared/hooks/useAtlasWebSocket';

export function useAtlasWebSocket(
  onRefreshPieces: (force: boolean) => void,
  onRefreshNotifications: () => void,
  enabled = true,
  onOpenPieceModal?: (payload: OpenPieceModalPayload) => void,
  onRefreshDocuments?: () => void,
) {
  const handleMessage = useCallback(
    (data: AtlasWsMessage) => {
      if (data.type === 'REFRESH_PIECES') {
        onRefreshPieces(true);
      } else if (data.type === 'REFRESH_NOTIFICATIONS') {
        onRefreshNotifications();
      } else if (data.type === 'REFRESH_DOCUMENTS') {
        onRefreshDocuments?.();
      } else if (data.type === 'REFRESH_NOTES') {
        window.dispatchEvent(new Event('refresh_notes'));
      } else if (data.type === 'REFRESH_REVIEWS') {
        window.dispatchEvent(new Event('refresh_reviews'));
      }
    },
    [onRefreshPieces, onRefreshNotifications, onRefreshDocuments],
  );

  return useSharedAtlasWebSocket({
    clientType: 'gleis',
    deviceIdStorageKey: 'gleis_device_id',
    enabled,
    initialStatus: 'connecting',
    onMessage: handleMessage,
    onOpenPieceModal,
  });
}
