import { describe, it, expect } from 'vitest';
import { resolvePrefectureFromExifState } from '../../../../utils/prefecture';
import {
  buildDefaultAlbumName,
  buildImmichRangeLabel,
  extractImmichAlbumIdFromUrl,
  extractSuggestedPrefectures,
  filterUnlinkedMatchedPeople,
} from '../immichUtils';

describe('resolvePrefectureFromExifState', () => {
  it('resolves Japanese prefecture names with or without suffixes', () => {
    expect(resolvePrefectureFromExifState('東京都')).toBe('東京');
    expect(resolvePrefectureFromExifState('京都府')).toBe('京都');
    expect(resolvePrefectureFromExifState('北海道')).toBe('北海道');
    expect(resolvePrefectureFromExifState('神奈川県')).toBe('神奈川');
    expect(resolvePrefectureFromExifState('大阪')).toBe('大阪');
  });

  it('resolves English and romaji prefecture names including macrons', () => {
    expect(resolvePrefectureFromExifState('Tokyo')).toBe('東京');
    expect(resolvePrefectureFromExifState('Kyoto Prefecture')).toBe('京都');
    expect(resolvePrefectureFromExifState('Hokkaidō')).toBe('北海道');
    expect(resolvePrefectureFromExifState('Hyōgo-ken')).toBe('兵庫');
    expect(resolvePrefectureFromExifState('Osaka')).toBe('大阪');
  });

  it('returns null for non-Japanese regions or empty strings', () => {
    expect(resolvePrefectureFromExifState('California')).toBeNull();
    expect(resolvePrefectureFromExifState('')).toBeNull();
    expect(resolvePrefectureFromExifState(null)).toBeNull();
  });
});

describe('DetailModal immichUtils', () => {
  const sampleUuid = '123e4567-e89b-12d3-a456-426614174000';

  describe('extractImmichAlbumIdFromUrl', () => {
    it('extracts album UUID from matching Immich album URL', () => {
      expect(
        extractImmichAlbumIdFromUrl(
          `https://photos.example.com/albums/${sampleUuid}`,
          'https://photos.example.com',
        ),
      ).toBe(sampleUuid);
    });

    it('returns null when origin does not match configured immichBaseUrl', () => {
      expect(
        extractImmichAlbumIdFromUrl(
          `https://other.example.com/albums/${sampleUuid}`,
          'https://photos.example.com',
        ),
      ).toBeNull();
    });

    it('returns null for non-album URLs or invalid URLs', () => {
      expect(
        extractImmichAlbumIdFromUrl(
          `https://photos.example.com/photos/${sampleUuid}`,
          'https://photos.example.com',
        ),
      ).toBeNull();
      expect(extractImmichAlbumIdFromUrl('not-a-url')).toBeNull();
    });
  });

  describe('buildDefaultAlbumName & buildImmichRangeLabel', () => {
    it('uses title when provided, otherwise date range', () => {
      expect(buildDefaultAlbumName('京都旅行', '2026-05-01', '2026-05-03')).toBe(
        '京都旅行',
      );
      expect(buildDefaultAlbumName('  ', '2026-05-01', '2026-05-03')).toBe(
        '2026-05-01〜2026-05-03',
      );
      expect(buildDefaultAlbumName('', '2026-05-01', null)).toBe('2026-05-01');
    });

    it('formats range labels with optional times', () => {
      expect(
        buildImmichRangeLabel({
          startDate: '2026-05-01',
          endDate: '2026-05-03',
        }),
      ).toBe('5/1〜5/3');
      expect(
        buildImmichRangeLabel({
          startDate: '2026-05-01',
          startTime: '19:00:00',
          endTime: '22:00:00',
        }),
      ).toBe('5/1 19:00〜22:00');
    });
  });

  describe('extractSuggestedPrefectures', () => {
    it('ranks unlinked Japanese prefectures by frequency and excludes existing prefs', () => {
      const suggested = extractSuggestedPrefectures(
        [
          { id: '1', exif: { state: '京都府' } },
          { id: '2', exif: { state: 'Osaka Prefecture' } },
          { id: '3', exif: { state: 'Kyoto' } },
          { id: '4', exif: { state: '東京都' } },
          { id: '5', exif: { state: 'California' } },
        ],
        ['東京'],
      );
      expect(suggested).toEqual(['京都', '大阪']);
    });
  });

  describe('filterUnlinkedMatchedPeople', () => {
    it('filters out people already linked to the piece', () => {
      const result = filterUnlinkedMatchedPeople(
        [
          {
            id: 'p1',
            family_name: '山田',
            given_name: '太郎',
            immich_person_id: 'ip1',
            photoCount: 5,
          },
          {
            id: 'p2',
            family_name: '佐藤',
            given_name: '花子',
            immich_person_id: 'ip2',
            photoCount: 2,
          },
        ],
        [{ id: 'p1' }],
      );
      expect(result.map((p) => p.id)).toEqual(['p2']);
    });
  });
});
