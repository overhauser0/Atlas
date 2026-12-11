import { atlasFetch } from '@atlas/shared/api';
import { getDateFullString } from '@atlas/shared/date';
import type { NotionBlock } from '@atlas/shared/notion';
import type { SparkItem } from '@/types';

export interface AppendPieceParagraphInput {
  timestamp?: string;
  content: string;
}

export const getNowDateAndTime = (now: Date = new Date()) => {
  const date = getDateFullString(now, 'hyphen');
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes(),
  ).padStart(2, '0')}`;
  return { date, time };
};

export const toLocalIsoWithOffset = (
  dateStr: string,
  timeStr: string,
): string => {
  const safeTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '00:00';
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = safeTime.split(':').map(Number);
  const localDate = new Date(y, m - 1, d, hh, mm, 0, 0);
  if (Number.isNaN(localDate.getTime())) {
    return new Date().toISOString();
  }
  const offsetMin = -localDate.getTimezoneOffset();
  const sign = offsetMin >= 0 ? '+' : '-';
  const absMin = Math.abs(offsetMin);
  const offH = String(Math.floor(absMin / 60)).padStart(2, '0');
  const offM = String(absMin % 60).padStart(2, '0');
  return `${dateStr}T${safeTime}:00${sign}${offH}:${offM}`;
};

export const mergeVoiceTranscript = (
  baseText: string,
  dictatedText: string,
): string => {
  const spoken = dictatedText.trimStart();
  if (!spoken) return baseText;
  if (!baseText) return spoken;
  if (/[\s、。！？（「『【]$/.test(baseText)) {
    return `${baseText}${spoken}`;
  }
  return `${baseText} ${spoken}`;
};

/** API レスポンスから Spark 配列を取り出す */
export const extractSparks = (payload: unknown): SparkItem[] => {
  if (Array.isArray(payload)) return payload as SparkItem[];
  if (!payload || typeof payload !== 'object') return [];
  const data = payload as {
    sparks?: unknown;
    data?: { sparks?: unknown } | unknown;
  };
  if (Array.isArray(data.sparks)) return data.sparks as SparkItem[];
  if (
    data.data &&
    typeof data.data === 'object' &&
    Array.isArray((data.data as { sparks?: unknown }).sparks)
  ) {
    return (data.data as { sparks: SparkItem[] }).sparks;
  }
  if (Array.isArray(data.data)) return data.data as SparkItem[];
  return [];
};

/** Notion Piece 本文末尾にタイムスタンプ付き段落ブロックを追記する。 */
export const appendPieceBlocks = async (
  pieceId: string,
  paragraphs: AppendPieceParagraphInput[],
): Promise<NotionBlock[]> => {
  const response = await atlasFetch(
    `/pieces/${encodeURIComponent(pieceId)}/blocks`,
    {
      method: 'POST',
      body: JSON.stringify({ paragraphs }),
    },
  );
  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new Error(
      errorBody?.message ||
        `Failed to append Notion blocks (${response.status})`,
    );
  }
  const data = (await response.json()) as { blocks?: NotionBlock[] };
  return Array.isArray(data.blocks) ? data.blocks : [];
};
