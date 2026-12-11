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
