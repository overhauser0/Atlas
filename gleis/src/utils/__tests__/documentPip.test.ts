import { describe, expect, it } from 'vitest';
import {
  clampPipWindowSize,
  DEFAULT_PIP_WINDOW_SIZE,
  hasNonBodyTaskChanges,
  isDocumentPipSupported,
  loadPipWindowSize,
  PIP_WINDOW_MAX_HEIGHT,
  PIP_WINDOW_MAX_WIDTH,
  PIP_WINDOW_MIN_HEIGHT,
  PIP_WINDOW_MIN_WIDTH,
  PIP_WINDOW_SIZE_STORAGE_KEY,
  savePipWindowSize,
} from '../documentPip';

describe('documentPip utilities', () => {
  describe('isDocumentPipSupported', () => {
    it('returns true when documentPictureInPicture.requestWindow exists', () => {
      const fakeWindow = {
        documentPictureInPicture: {
          requestWindow: async () => ({}) as Window,
          window: null,
        },
      } as unknown as Window;

      expect(isDocumentPipSupported(fakeWindow)).toBe(true);
    });

    it('returns false when documentPictureInPicture is absent', () => {
      expect(isDocumentPipSupported({} as Window)).toBe(false);
    });
  });

  describe('clampPipWindowSize', () => {
    it('falls back to default size for missing or non-finite values', () => {
      expect(clampPipWindowSize({})).toEqual(DEFAULT_PIP_WINDOW_SIZE);
      expect(
        clampPipWindowSize({ width: Number.NaN, height: Number.POSITIVE_INFINITY }),
      ).toEqual(DEFAULT_PIP_WINDOW_SIZE);
    });

    it('clamps dimensions within allowed min and max bounds', () => {
      expect(clampPipWindowSize({ width: 100, height: 120 })).toEqual({
        width: PIP_WINDOW_MIN_WIDTH,
        height: PIP_WINDOW_MIN_HEIGHT,
      });
      expect(clampPipWindowSize({ width: 3000, height: 2500 })).toEqual({
        width: PIP_WINDOW_MAX_WIDTH,
        height: PIP_WINDOW_MAX_HEIGHT,
      });
    });

    it('rounds fractional pixel sizes', () => {
      expect(clampPipWindowSize({ width: 419.6, height: 540.4 })).toEqual({
        width: 420,
        height: 540,
      });
    });
  });

  describe('loadPipWindowSize / savePipWindowSize', () => {
    it('persists clamped size and loads it back', () => {
      const store = new Map<string, string>();
      const fakeStorage = {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
      };

      expect(loadPipWindowSize(fakeStorage)).toEqual(DEFAULT_PIP_WINDOW_SIZE);

      const saved = savePipWindowSize({ width: 480, height: 610 }, fakeStorage);
      expect(saved).toEqual({ width: 480, height: 610 });
      expect(loadPipWindowSize(fakeStorage)).toEqual({ width: 480, height: 610 });
    });

    it('returns default size when stored JSON is malformed', () => {
      const fakeStorage = {
        getItem: (key: string) =>
          key === PIP_WINDOW_SIZE_STORAGE_KEY ? '{broken' : null,
      };
      expect(loadPipWindowSize(fakeStorage)).toEqual(DEFAULT_PIP_WINDOW_SIZE);
    });
  });

  describe('hasNonBodyTaskChanges', () => {
    const baseTask = {
      title: '設計メモ',
      area: 'Work',
      status: 'Going',
      start_date: '2026-12-21T00:00:00.000Z',
      start_time: '10:00',
      end_date: '2026-12-21',
      end_time: '11:00',
      type: 'Note',
      topics: ['atlas'],
      fkw: ['pip'],
      note: '短いメモ',
      url: 'https://example.com',
      parent_id: 'parent-1',
      duration_minutes: 30,
    };

    const matchingForm = {
      title: '設計メモ',
      area: 'Work',
      status: 'Going',
      start_date: '2026-12-21',
      start_time: '10:00',
      end_date: '2026-12-21',
      end_time: '11:00',
      type: 'Note',
      topics: ['atlas'],
      fkw: ['pip'],
      note: '短いメモ',
      url: 'https://example.com',
      parent_id: 'parent-1',
      duration_minutes: 30,
    };

    it('returns false when all non-body fields match', () => {
      expect(hasNonBodyTaskChanges(baseTask, matchingForm)).toBe(false);
    });

    it('returns true when original task is missing', () => {
      expect(hasNonBodyTaskChanges(null, matchingForm)).toBe(true);
    });

    it('detects changes in title, note, status, schedule, and duration', () => {
      expect(
        hasNonBodyTaskChanges(baseTask, { ...matchingForm, title: '変更後' }),
      ).toBe(true);
      expect(
        hasNonBodyTaskChanges(baseTask, { ...matchingForm, note: '追記' }),
      ).toBe(true);
      expect(
        hasNonBodyTaskChanges(baseTask, { ...matchingForm, status: 'Done' }),
      ).toBe(true);
      expect(
        hasNonBodyTaskChanges(baseTask, {
          ...matchingForm,
          start_date: '2026-12-22',
        }),
      ).toBe(true);
      expect(
        hasNonBodyTaskChanges(baseTask, {
          ...matchingForm,
          duration_minutes: 45,
        }),
      ).toBe(true);
    });
  });
});
