import { describe, it, expect } from 'vitest';
import { buildPieceShareActions, getOtherAppDevices } from '../src/share';
import type { AtlasDevice } from '../src/hooks/useAtlasWebSocket';

describe('share utilities', () => {
  const devices: AtlasDevice[] = [
    { deviceId: 'self-id', deviceName: 'iPhone', clientType: 'gleis' },
    { deviceId: 'pc-gleis', deviceName: 'Windows PC', clientType: 'gleis' },
    { deviceId: 'pc-gleis', deviceName: 'Windows PC', clientType: 'gleis' },
    { deviceId: 'ipad-gleis', deviceName: 'iPad', clientType: 'gleis' },
    { deviceId: 'pc-trails', deviceName: 'Windows PC', clientType: 'trails' },
    { deviceId: 'ext-1', deviceName: 'PC', clientType: 'extension' },
  ];

  it('filters other app devices by clientType, excludes self, and deduplicates by deviceId', () => {
    expect(getOtherAppDevices(devices, 'gleis', 'self-id')).toEqual([
      { deviceId: 'pc-gleis', deviceName: 'Windows PC', clientType: 'gleis' },
      { deviceId: 'ipad-gleis', deviceName: 'iPad', clientType: 'gleis' },
    ]);

    expect(getOtherAppDevices(devices, 'trails', 'self-id')).toEqual([
      { deviceId: 'pc-trails', deviceName: 'Windows PC', clientType: 'trails' },
    ]);
  });

  it('builds Notion, PC browser, and remote modal actions for NOTION pieces', () => {
    const actions = buildPieceShareActions({
      pieceId: '1234-5678-abcd',
      source: 'NOTION',
      hasExtension: true,
      otherDevices: [
        { deviceId: 'pc-gleis', deviceName: 'Windows PC', clientType: 'gleis' },
      ],
    });

    expect(actions).toEqual([
      {
        kind: 'notion',
        id: 'notion',
        label: 'Notionで開く',
        url: 'notion://notion.so/12345678abcd',
      },
      {
        kind: 'pc-browser',
        id: 'pc-browser',
        label: 'PCのブラウザでNotionを開く',
        url: 'https://notion.so/12345678abcd',
      },
      {
        kind: 'remote-modal',
        id: 'remote-pc-gleis',
        label: 'Windows PCでモーダルを開く',
        deviceId: 'pc-gleis',
        deviceName: 'Windows PC',
        pieceId: '1234-5678-abcd',
        source: 'NOTION',
      },
    ]);
  });

  it('omits PC browser option when extension is not connected', () => {
    const actions = buildPieceShareActions({
      pieceId: 'abc-123',
      source: 'NOTION',
      hasExtension: false,
      otherDevices: [],
    });

    expect(actions.map((a) => a.kind)).toEqual(['notion']);
  });

  it('builds only remote modal actions for LOCAL pieces', () => {
    const actions = buildPieceShareActions({
      pieceId: 'local-uuid',
      source: 'LOCAL',
      hasExtension: true,
      otherDevices: [
        { deviceId: 'ipad-1', deviceName: 'iPad', clientType: 'trails' },
      ],
    });

    expect(actions).toEqual([
      {
        kind: 'remote-modal',
        id: 'remote-ipad-1',
        label: 'iPadでモーダルを開く',
        deviceId: 'ipad-1',
        deviceName: 'iPad',
        pieceId: 'local-uuid',
        source: 'LOCAL',
      },
    ]);
  });

  it('returns empty array when pieceId is missing or source is unsupported (e.g. Google Calendar)', () => {
    expect(
      buildPieceShareActions({
        pieceId: '',
        source: 'NOTION',
        hasExtension: true,
        otherDevices: devices,
      }),
    ).toEqual([]);

    expect(
      buildPieceShareActions({
        pieceId: 'gcal-1',
        source: 'GOOGLE_CALENDAR',
        hasExtension: true,
        otherDevices: devices,
      }),
    ).toEqual([]);
  });
});
