import { describe, expect, it } from 'vitest';
import {
  countFootprintPrefs,
  filterFootprintItemsByPref,
  isFootprintItem,
} from '../prefecture';

describe('footprint prefecture helpers', () => {
  const sampleItems = [
    {
      id: 'travel-done-1',
      topics: ['Travel'],
      status: 'Done',
      prefs: ['東京都', '京都府'],
    },
    {
      id: 'travel-done-multi-topic',
      topics: ['Drinking', 'Travel'],
      status: 'Done',
      prefs: ['東京', '北海道'],
    },
    {
      id: 'travel-going',
      topics: ['Travel'],
      status: 'Going',
      prefs: ['沖縄県'],
    },
    {
      id: 'travel-waiting',
      topics: ['Travel'],
      status: 'Waiting',
      prefs: ['大阪府'],
    },
    {
      id: 'travel-inbox',
      topics: ['Travel'],
      status: 'INBOX',
      prefs: ['福岡県'],
    },
    {
      id: 'non-travel-done',
      topics: ['Drinking'],
      status: 'Done',
      prefs: ['東京都', '長野県'],
    },
    {
      id: 'no-topics-done',
      topics: [],
      status: 'Done',
      prefs: ['神奈川県'],
    },
  ];

  it('matches only items with Travel topic and Done status', () => {
    expect(isFootprintItem({ topics: ['Travel'], status: 'Done' })).toBe(true);
    expect(
      isFootprintItem({ topics: ['Climbing', 'Travel'], status: 'Done' }),
    ).toBe(true);
    expect(isFootprintItem({ topics: ['Travel'], status: 'Going' })).toBe(
      false,
    );
    expect(isFootprintItem({ topics: ['Travel'], status: 'Waiting' })).toBe(
      false,
    );
    expect(isFootprintItem({ topics: ['Drinking'], status: 'Done' })).toBe(
      false,
    );
    expect(isFootprintItem({ topics: [], status: 'Done' })).toBe(false);
    expect(isFootprintItem({ topics: null, status: 'Done' })).toBe(false);
  });

  it('counts normalized prefectures only for Travel and Done items', () => {
    expect(countFootprintPrefs(sampleItems)).toEqual({
      東京: 2,
      京都: 1,
      北海道: 1,
    });
  });

  it('filters prefecture modal items to only Travel and Done items', () => {
    const tokyoItems = filterFootprintItemsByPref(sampleItems, '東京');
    expect(tokyoItems.map((item) => item.id)).toEqual([
      'travel-done-1',
      'travel-done-multi-topic',
    ]);

    expect(filterFootprintItemsByPref(sampleItems, '沖縄')).toEqual([]);
    expect(filterFootprintItemsByPref(sampleItems, '長野')).toEqual([]);
  });
});
