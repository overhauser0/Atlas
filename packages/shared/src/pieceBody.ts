import { atlasFetch } from './api';
import type { PieceBodyParagraphInput } from './domain';

export {
  appendMarkdownBody,
  formatParagraphsAsMarkdown,
  type PieceBodyParagraphInput,
} from './domain';

export type AppendPieceBodyPayload =
  | { markdown: string }
  | { paragraphs: PieceBodyParagraphInput[] };

/** LOCAL Piece の本文を GET /pieces/:id から取得する。 */
export const fetchLocalPieceBody = async (
  pieceId: string,
  options?: { signal?: AbortSignal },
): Promise<string> => {
  if (!pieceId) return '';
  const response = await atlasFetch(
    `/pieces/${encodeURIComponent(pieceId)}`,
    {
      method: 'GET',
      signal: options?.signal,
    },
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch local piece body (${response.status})`);
  }
  const data = (await response.json()) as {
    piece?: { body?: unknown };
  };
  return typeof data.piece?.body === 'string' ? data.piece.body : '';
};

/** LOCAL Piece の本文末尾へ Markdown または段落配列を追記し、更新後の本文を返す。 */
export const appendLocalPieceBody = async (
  pieceId: string,
  payload: AppendPieceBodyPayload,
): Promise<string> => {
  const response = await atlasFetch(
    `/pieces/${encodeURIComponent(pieceId)}/body/append`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  if (!response.ok) {
    const errorBody = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new Error(
      errorBody?.message || `Failed to append piece body (${response.status})`,
    );
  }
  const data = (await response.json()) as {
    body?: unknown;
    piece?: { body?: unknown };
  };
  if (typeof data.body === 'string') return data.body;
  if (typeof data.piece?.body === 'string') return data.piece.body;
  return '';
};
