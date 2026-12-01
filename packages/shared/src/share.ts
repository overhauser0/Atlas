import type { AtlasDevice } from './hooks/useAtlasWebSocket';
import { getNotionLinkById } from './notion';

export type PieceShareAction =
  | {
      kind: 'notion';
      id: 'notion';
      label: string;
      url: string;
    }
  | {
      kind: 'pc-browser';
      id: 'pc-browser';
      label: string;
      url: string;
    }
  | {
      kind: 'remote-modal';
      id: string;
      label: string;
      deviceId: string;
      deviceName: string;
      pieceId: string;
      source: 'NOTION' | 'LOCAL';
    };

export interface BuildPieceShareActionsParams {
  pieceId?: string | null;
  source?: string | null;
  hasExtension: boolean;
  otherDevices: AtlasDevice[];
}

export const getOtherAppDevices = (
  connectedDevices: AtlasDevice[],
  clientType: string,
  ownDeviceId: string,
): AtlasDevice[] => {
  const seen = new Set<string>();
  const result: AtlasDevice[] = [];

  for (const device of connectedDevices) {
    if (!device.deviceId || device.deviceId === ownDeviceId) continue;
    if (device.clientType !== clientType) continue;
    if (seen.has(device.deviceId)) continue;
    seen.add(device.deviceId);
    result.push(device);
  }

  return result;
};

export const buildPieceShareActions = ({
  pieceId,
  source,
  hasExtension,
  otherDevices,
}: BuildPieceShareActionsParams): PieceShareAction[] => {
  const trimmedId = typeof pieceId === 'string' ? pieceId.trim() : '';
  if (!trimmedId) return [];

  const isNotion = source === 'NOTION';
  const isLocal = source === 'LOCAL';
  if (!isNotion && !isLocal) return [];

  const actions: PieceShareAction[] = [];

  if (isNotion) {
    actions.push({
      kind: 'notion',
      id: 'notion',
      label: 'Notionで開く',
      url: getNotionLinkById(trimmedId, 'notion'),
    });

    if (hasExtension) {
      actions.push({
        kind: 'pc-browser',
        id: 'pc-browser',
        label: 'PCのブラウザでNotionを開く',
        url: getNotionLinkById(trimmedId, 'https'),
      });
    }
  }

  const seenDeviceIds = new Set<string>();
  for (const device of otherDevices) {
    if (!device.deviceId || seenDeviceIds.has(device.deviceId)) continue;
    seenDeviceIds.add(device.deviceId);
    const displayName = device.deviceName?.trim() || '他の端末';
    actions.push({
      kind: 'remote-modal',
      id: `remote-${device.deviceId}`,
      label: `${displayName}でモーダルを開く`,
      deviceId: device.deviceId,
      deviceName: displayName,
      pieceId: trimmedId,
      source: isNotion ? 'NOTION' : 'LOCAL',
    });
  }

  return actions;
};
