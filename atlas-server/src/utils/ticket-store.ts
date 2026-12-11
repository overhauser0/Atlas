import crypto from 'crypto';

export interface OneTimeTicketStoreOptions {
  ttlMs: number;
  maxTickets?: number;
  generateId?: () => string;
}

export interface OneTimeTicketStore<T> {
  issue: (payload: T, now?: number) => string;
  consume: (ticket: string | null | undefined, now?: number) => T | null;
  clear: () => void;
}

/** 有効期限と上限件数を備えたインメモリ・ワンタイムチケットストアを生成する。 */
export const createOneTimeTicketStore = <T>({
  ttlMs,
  maxTickets = 1000,
  generateId = () => crypto.randomBytes(32).toString('hex'),
}: OneTimeTicketStoreOptions): OneTimeTicketStore<T> => {
  const entries = new Map<string, { payload: T; expiresAt: number }>();

  const pruneExpired = (now: number) => {
    for (const [ticket, entry] of entries.entries()) {
      if (now >= entry.expiresAt) {
        entries.delete(ticket);
      }
    }
  };

  const issue = (payload: T, now: number = Date.now()): string => {
    pruneExpired(now);

    if (entries.size >= maxTickets) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey) entries.delete(oldestKey);
    }

    const ticket = generateId();
    entries.set(ticket, { payload, expiresAt: now + ttlMs });
    return ticket;
  };

  const consume = (
    ticket: string | null | undefined,
    now: number = Date.now(),
  ): T | null => {
    pruneExpired(now);
    if (!ticket || typeof ticket !== 'string') return null;

    const entry = entries.get(ticket);
    if (!entry) return null;

    entries.delete(ticket);
    return now < entry.expiresAt ? entry.payload : null;
  };

  const clear = () => {
    entries.clear();
  };

  return { issue, consume, clear };
};
