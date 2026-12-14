import type { LifeItem } from '@/types';
import type { GoogleEvent } from '@/hooks/useGoogleCalendar';

export interface RawApiPiece {
  id: string;
  title: string;
  status?: string | null;
  start_date?: string | null;
  start_time?: string | null;
  end_date?: string | null;
  end_time?: string | null;
  area?: string | null;
  type?: string | null;
  topics?: string[] | null;
  flags?: string[] | null;
  fkw?: string[] | null;
  note?: string | null;
  body?: string | null;
  has_body?: boolean;
  url?: string | null;
  prefs?: string[] | null;
  imageUrl?: string | null;
  source?: string | null;
}

export const sortByStartDate = <T extends { start_date?: string | null }>(
  items: T[],
  order: 'asc' | 'desc' = 'asc',
  missingDateOrder: 'first' | 'last' = 'last',
): T[] =>
  [...items].sort((a, b) => {
    const dateA = a.start_date ? Date.parse(a.start_date) : NaN;
    const dateB = b.start_date ? Date.parse(b.start_date) : NaN;
    const hasDateA = !Number.isNaN(dateA);
    const hasDateB = !Number.isNaN(dateB);

    if (!hasDateA || !hasDateB) {
      if (hasDateA === hasDateB) return 0;
      if (missingDateOrder === 'first') return hasDateA ? 1 : -1;
      return hasDateA ? -1 : 1;
    }

    return order === 'asc' ? dateA - dateB : dateB - dateA;
  });

export const groupItemsByYear = (items: LifeItem[]) => {
  const grouped: Record<string, LifeItem[]> = {};
  const sortedItems = sortByStartDate(items, 'desc', 'first');

  sortedItems.forEach((item) => {
    const key = item.start_date ? item.start_date.substring(0, 4) : 'PLAN';
    if (!grouped[key]) {
      grouped[key] = [];
    }
    grouped[key].push(item);
  });

  return grouped;
};

export const markCategory = (item: LifeItem): string[] => {
  const categories: string[] = [];
  if (item.flags?.includes('Bucket')) categories.push('Bucket');
  if (item.topics?.includes('Travel')) categories.push('Travel');
  return categories;
};

export const judgeDefaultIcon = (item: LifeItem): string => {
  if (item.type === 'Task') return 'CheckSquare';
  if (item.topics?.includes('Travel')) return 'Plane';
  if (item.flags?.includes('Bucket')) {
    return item.status === 'Done' ? 'BadgeCheck' : 'Archive';
  }
  if (item.topics?.includes('Article')) return 'Newspaper';
  if (item.topics?.includes('Drinking')) return 'Beer';
  if (item.topics?.includes('Golf')) return 'LandPlot';
  if (item.topics?.includes('R-Escape')) return 'Lightbulb';
  if (item.topics?.includes('Climbing')) return 'Mountain';
  if (item.topics?.includes('Liqueur')) return 'Wine';

  return 'Leaf';
};

/** Atlas API の Piece レスポンスを Trails の LifeItem へ変換する */
export const mapApiPieceToLifeItem = (
  piece: RawApiPiece,
  fallback?: { area?: string | null; source?: string },
): LifeItem => {
  const baseItem: LifeItem = {
    id: piece.id,
    title: piece.title,
    status: piece.status || 'INBOX',
    start_date: piece.start_date ?? null,
    start_time: piece.start_time ?? null,
    end_date: piece.end_date ?? null,
    end_time: piece.end_time ?? null,
    area: piece.area ?? fallback?.area ?? null,
    type: piece.type ?? null,
    topics: piece.topics || [],
    flags: piece.flags || [],
    fkw: piece.fkw || [],
    note: piece.note || '',
    ...(typeof piece.body === 'string' ? { body: piece.body } : {}),
    ...(typeof piece.has_body === 'boolean'
      ? { has_body: piece.has_body }
      : {}),
    url: piece.url || '',
    prefs: piece.prefs || [],
    imageUrl: piece.imageUrl || '',
    iconType: '',
    source: piece.source || fallback?.source || 'NOTION',
  };
  return {
    ...baseItem,
    iconType: judgeDefaultIcon(baseItem),
    category: markCategory(baseItem),
  };
};

/** Google Calendar イベントを Trails の読み取り専用 LifeItem へ変換する */
export const googleEventToLifeItem = (
  event: GoogleEvent,
  options?: { status?: string },
): LifeItem => ({
  id: event.id,
  title: event.title,
  note: event.note || '',
  start_date: event.start_date,
  start_time: event.start_time,
  end_date: event.end_date,
  end_time: event.end_time,
  type: 'Event',
  url: event.url || '',
  status: options?.status ?? '',
  area: null,
  topics: [],
  flags: [],
  fkw: [],
  prefs: [],
  imageUrl: '',
  iconType: 'Calendar',
  category: [],
  source: 'GCAL',
});

export const getStatusColor = (status: string): string => {
  if (status === 'INBOX') return 'bg-red-500';
  if (status === 'Waiting') return 'bg-orange-500';
  if (status === 'Going') return 'bg-purple-500';
  if (status === 'Done') return 'bg-green-500';
  return 'bg-gray-500';
};

export { getNotionLinkById } from '@atlas/shared/notion';
