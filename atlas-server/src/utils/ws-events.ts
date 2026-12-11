import type { AtlasWsBroadcastType } from '@atlas/shared/domain';
import { broadcast } from './websocket';

/** 型安全な WebSocket リフレッシュイベントを認証済みクライアントへ一斉送信する。 */
export const broadcastEvent = (type: AtlasWsBroadcastType): void => {
  broadcast(JSON.stringify({ type }));
};
