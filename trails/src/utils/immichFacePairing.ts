import type { Asset } from '../components/ui/AssetGrid';
import type { LifeItem, Person } from '../types';
import { comparePeopleByRuby } from './person';

export interface MatchingFaceEvent {
  event: LifeItem;
  matchedPhotoCount: number;
}

const DATE_PREFIX_REGEX = /^(\d{4}-\d{2}-\d{2})/;

const extractAssetDateKey = (localDateTime?: string): string | null => {
  if (!localDateTime) return null;
  const match = localDateTime.match(DATE_PREFIX_REGEX);
  return match ? match[1] : null;
};

/**
 * 顔が写っている写真の撮影日と重なる Trails のイベント（Piece）を抽出し、
 * 新しいイベント順（同日なら一致枚数順）で返す。
 */
export const extractMatchingEventsFromAssets = (
  assets: Pick<Asset, 'localDateTime'>[],
  events: LifeItem[],
  limit = 6,
): MatchingFaceEvent[] => {
  const countsByDate = new Map<string, number>();
  for (const asset of assets) {
    const dateKey = extractAssetDateKey(asset.localDateTime);
    if (!dateKey) continue;
    countsByDate.set(dateKey, (countsByDate.get(dateKey) ?? 0) + 1);
  }

  if (countsByDate.size === 0 || events.length === 0) return [];

  const dates = Array.from(countsByDate.entries());
  const matched: MatchingFaceEvent[] = [];

  for (const event of events) {
    const startKey = event.start_date?.slice(0, 10);
    if (!startKey) continue;
    const rawEnd = event.end_date?.slice(0, 10);
    const endKey = rawEnd && rawEnd >= startKey ? rawEnd : startKey;

    let matchedPhotoCount = 0;
    for (const [dateKey, count] of dates) {
      if (dateKey >= startKey && dateKey <= endKey) {
        matchedPhotoCount += count;
      }
    }

    if (matchedPhotoCount > 0) {
      matched.push({ event, matchedPhotoCount });
    }
  }

  return matched
    .sort((a, b) => {
      const aDate = a.event.start_date?.slice(0, 10) ?? '';
      const bDate = b.event.start_date?.slice(0, 10) ?? '';
      return (
        bDate.localeCompare(aDate) ||
        b.matchedPhotoCount - a.matchedPhotoCount
      );
    })
    .slice(0, limit);
};

/** 名前・ふりがな・タグで Atlas の人物一覧を検索する。 */
export const filterPeopleForPairing = (
  people: Person[],
  query: string,
  limit = 30,
): Person[] => {
  const normalized = query.trim().toLocaleLowerCase('ja');
  const sorted = [...people].sort(comparePeopleByRuby);
  if (!normalized) return sorted.slice(0, limit);

  return sorted
    .filter((person) => {
      const haystack = [
        person.family_name,
        person.given_name,
        person.ruby_family_name,
        person.ruby_given_name,
        ...(person.tags ?? []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('ja');
      return haystack.includes(normalized);
    })
    .slice(0, limit);
};

/** カンマ・読点・スペース区切りのタグ入力を重複除去して配列化する。 */
export const parseTagsInput = (raw: string): string[] => {
  const parts = raw
    .split(/[,、\s]+/)
    .map((part) => part.trim())
    .filter(Boolean);
  return Array.from(new Set(parts));
};
