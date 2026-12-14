export const PIECE_STATUSES = [
  'INBOX',
  'Waiting',
  'Going',
  'Wrapper',
  'Canceled',
  'Done',
] as const;

export type PieceStatus = (typeof PIECE_STATUSES)[number];

export const PIECE_SOURCES = ['NOTION', 'LOCAL'] as const;

export type PieceSource = (typeof PIECE_SOURCES)[number];

export const PIECE_NOTE_MAX_LENGTH = 1000;

export type AtlasWsBroadcastType =
  | 'REFRESH_PIECES'
  | 'REFRESH_SPARKS'
  | 'REFRESH_DOCUMENTS'
  | 'REFRESH_REVIEWS'
  | 'REFRESH_PEOPLE'
  | 'REFRESH_NOTIFICATIONS'
  | 'REFRESH_DIARIES'
  | 'REFRESH_NOTES'
  | 'REFRESH_CALENDAR';

export interface AtlasWsBroadcastEvent {
  type: AtlasWsBroadcastType;
}

export interface PieceBodyParagraphInput {
  timestamp?: string;
  content: string;
}

/** 段落配列（タイムスタンプ任意）を Markdown 本文断片へ変換する。 */
export const formatParagraphsAsMarkdown = (
  paragraphs: PieceBodyParagraphInput[],
): string =>
  paragraphs
    .map(({ timestamp, content }) => {
      const trimmedContent = content.trim();
      if (!trimmedContent) return '';
      const trimmedTimestamp = timestamp?.trim();
      return trimmedTimestamp
        ? `**${trimmedTimestamp}** ${trimmedContent}`
        : trimmedContent;
    })
    .filter(Boolean)
    .join('\n\n');

/** 既存の Markdown 本文の末尾へ新しい断片を空行区切りで結合する。 */
export const appendMarkdownBody = (
  existingBody: string,
  addition: string,
): string => {
  const normalizedAddition = addition.trim();
  if (!normalizedAddition) return existingBody;
  const trimmedExisting = existingBody.trimEnd();
  if (!trimmedExisting) return normalizedAddition;
  return `${trimmedExisting}\n\n${normalizedAddition}`;
};
