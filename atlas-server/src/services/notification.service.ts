// atlas-server/src/services/notification.service.ts

import { PushNotificationInput } from '../models/push.model';
import { Piece, PieceSchema } from '../models/piece.model';
import * as notificationRepo from '../repositories/notification.repository';
import * as pieceService from './piece.service';
import { getCalendarDateKey } from '@atlas/shared/date';
import { broadcastEvent } from '../utils/ws-events';

export interface GetNotificationHistoryParams {
  limit: number;
  offset: number;
  isRead?: boolean;
}

/** 外部通知を保存し、必要に応じて Piece も作成する。 */
export const handleExternalPush = async (data: PushNotificationInput) => {
  const todayDate = getCalendarDateKey(new Date()) ?? '';
  const archived = await notificationRepo.insertNotification(data);

  let pieceResult = null;
  if (data.storageTarget === 'NOTION') {
    const pieceData: Piece = PieceSchema.parse({
      title: data.title,
      note: data.note,
      status: 'INBOX',
      source: 'NOTION',
      area: 'Work',
      type: 'Task',
      topics: data.metadata?.topics || [],
      flags: data.metadata?.flags || [],
      date: todayDate,
    });
    pieceResult = await pieceService.createNewPiece(pieceData);
  }

  broadcastEvent('REFRESH_NOTIFICATIONS');

  return { archived, pieceResult };
};

/** 通知履歴を取得する。 */
export const getNotificationHistory = async (
  params: GetNotificationHistoryParams,
) => {
  const { limit, offset, isRead } = params;

  return await notificationRepo.getNotifications(limit, offset, isRead);
};

/** 指定した通知を既読にする。 */
export const markNotificationAsRead = async (id: string) => {
  const result = await notificationRepo.markNotificationAsRead(id);
  broadcastEvent('REFRESH_NOTIFICATIONS');
  return result;
};

/** 未読通知をすべて既読にする。 */
export const markAllNotificationsAsRead = async () => {
  const result = await notificationRepo.markAllNotificationsAsRead();
  broadcastEvent('REFRESH_NOTIFICATIONS');
  return result;
};

/** サーバーエラーを通知履歴に保存する。 */
export const archiveServerError = async (error: Error) => {
  return await notificationRepo.insertNotification({
    title: '🚫 System Internal Error',
    note: `A server-side error occurred: ${error.message}`,
    category: 'ALERT',
    url: '',
    storageTarget: '',
    metadata: null,
    timestamp: null,
  });
};
