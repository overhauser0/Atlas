import { createOneTimeTicketStore } from './ticket-store';

export const WS_TICKET_TTL_MS = 30_000;
export const WS_TICKET_TTL_SEC = Math.floor(WS_TICKET_TTL_MS / 1000);

const wsTicketStore = createOneTimeTicketStore<true>({
  ttlMs: WS_TICKET_TTL_MS,
  maxTickets: 1000,
});

/** 30秒間有効・1回限りの WebSocket 認証チケットを発行する。 */
export const issueWsTicket = (now: number = Date.now()): string =>
  wsTicketStore.issue(true, now);

/** チケットを検証し、有効なら即座に消費（失効）して true を返す。 */
export const consumeWsTicket = (
  ticket: string | null | undefined,
  now: number = Date.now(),
): boolean => wsTicketStore.consume(ticket, now) === true;

/** テスト用: 保持中のチケットを全消去する。 */
export const clearWsTickets = () => {
  wsTicketStore.clear();
};
