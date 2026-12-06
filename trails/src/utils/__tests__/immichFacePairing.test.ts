import { describe, it, expect } from 'vitest';
import type { LifeItem, Person } from '../../types';
import {
  extractMatchingEventsFromAssets,
  filterPeopleForPairing,
  parseTagsInput,
} from '../immichFacePairing';

const makeEvent = (overrides: Partial<LifeItem> = {}): LifeItem => ({
  id: 'ev-1',
  title: '軽井沢旅行',
  status: 'Done',
  start_date: '2025-08-10',
  start_time: null,
  end_date: '2025-08-12',
  end_time: null,
  area: 'Life',
  type: 'Event',
  topics: ['Travel'],
  flags: [],
  note: '',
  url: '',
  fkw: [],
  prefs: ['長野'],
  imageUrl: '',
  iconType: 'Plane',
  source: 'NOTION',
  ...overrides,
});

const makePerson = (overrides: Partial<Person> = {}): Person => ({
  id: 'p-1',
  family_name: '山田',
  given_name: '太郎',
  ruby_family_name: 'やまだ',
  ruby_given_name: 'たろう',
  tags: ['大学', '同期'],
  immich_person_id: null,
  google_contact_id: null,
  birthday: null,
  blood_type: null,
  notes: null,
  ...overrides,
});

describe('immichFacePairing utilities', () => {
  describe('extractMatchingEventsFromAssets', () => {
    it('matches asset capture dates against single-day and multi-day events sorted by date desc', () => {
      const events: LifeItem[] = [
        makeEvent({
          id: 'trip',
          title: '軽井沢旅行',
          start_date: '2025-08-10',
          end_date: '2025-08-12',
        }),
        makeEvent({
          id: 'party',
          title: '忘年会',
          start_date: '2025-12-20',
          end_date: null,
        }),
        makeEvent({
          id: 'unrelated',
          title: '関係ないイベント',
          start_date: '2025-01-01',
          end_date: null,
        }),
      ];

      const assets = [
        { localDateTime: '2025-08-11T10:00:00.000Z' },
        { localDateTime: '2025-08-11T15:30:00.000Z' },
        { localDateTime: '2025-08-12T09:00:00.000Z' },
        { localDateTime: '2025-12-20T19:00:00.000Z' },
      ];

      const result = extractMatchingEventsFromAssets(assets, events);
      expect(
        result.map((item) => ({
          id: item.event.id,
          count: item.matchedPhotoCount,
        })),
      ).toEqual([
        { id: 'party', count: 1 },
        { id: 'trip', count: 3 },
      ]);
    });
  });

  describe('filterPeopleForPairing', () => {
    const people: Person[] = [
      makePerson({
        id: 'p1',
        family_name: '山田',
        given_name: '太郎',
        ruby_family_name: 'やまだ',
        ruby_given_name: 'たろう',
        tags: ['大学'],
      }),
      makePerson({
        id: 'p2',
        family_name: '佐藤',
        given_name: '花子',
        ruby_family_name: 'さとう',
        ruby_given_name: 'はなこ',
        tags: ['職場', 'ゴルフ'],
      }),
    ];

    it('matches by kanji name, ruby furigana, and tags', () => {
      expect(filterPeopleForPairing(people, '山田').map((p) => p.id)).toEqual([
        'p1',
      ]);
      expect(filterPeopleForPairing(people, 'はなこ').map((p) => p.id)).toEqual([
        'p2',
      ]);
      expect(filterPeopleForPairing(people, 'ゴルフ').map((p) => p.id)).toEqual([
        'p2',
      ]);
    });
  });

  describe('parseTagsInput', () => {
    it('splits by comma, Japanese comma, and whitespace while deduplicating', () => {
      expect(parseTagsInput('大学, 同期、ゴルフ 大学')).toEqual([
        '大学',
        '同期',
        'ゴルフ',
      ]);
      expect(parseTagsInput('   ')).toEqual([]);
    });
  });
});
