'use client';

import { useCallback } from 'react';
import {
  useAtlasWebSocket as useSharedAtlasWebSocket,
  type AtlasWsMessage,
  type OpenPieceModalPayload,
} from '@atlas/shared/hooks/useAtlasWebSocket';

export function useAtlasWebSocket(
  onRefreshPieces: () => void,
  onRefreshDiaries: () => void,
  enabled = true,
  onOpenPieceModal?: (payload: OpenPieceModalPayload) => void,
) {
  const handleMessage = useCallback(
    (data: AtlasWsMessage) => {
      if (data.type === 'REFRESH_PIECES') {
        onRefreshPieces();
      } else if (data.type === 'REFRESH_DIARIES') {
        onRefreshDiaries();
        window.dispatchEvent(new Event('refresh_diaries'));
      } else if (data.type === 'REFRESH_PEOPLE') {
        window.dispatchEvent(new Event('refresh_people'));
      } else if (data.type === 'REFRESH_SPARKS') {
        window.dispatchEvent(new Event('refresh_sparks'));
      }
    },
    [onRefreshPieces, onRefreshDiaries],
  );

  const {
    wsStatus,
    connectedDevices,
    ownDeviceId,
    hasExtension,
    otherAppDevices,
    sendOpenUrlOnPc,
    sendOpenPieceModal,
  } = useSharedAtlasWebSocket({
    clientType: 'trails',
    deviceIdStorageKey: 'trails_device_id',
    enabled,
    initialStatus: 'disconnected',
    onMessage: handleMessage,
    onOpenPieceModal,
  });

  return {
    wsStatus,
    connectedDevices,
    ownDeviceId,
    hasExtension,
    otherAppDevices,
    sendOpenUrlOnPc,
    sendOpenPieceModal,
  };
}
