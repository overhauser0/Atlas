import { describe, it, expect } from 'vitest';
import {
  addCalendarDays,
  expandDateTemplate,
  getCalendarDateKey,
  getDateFullString,
  getDateShortString,
  getIsoWeekNumber,
  getScheduleRangeValidation,
  getThisWeekMondayDateKey,
  normalizeScheduleForApi,
  normalizeTimeForApi,
  normalizeTimeForInput,
  toDateKey,
  toLocalDate,
} from '../src/date';

describe('@atlas/shared/date', () => {
  it('converts ISO timestamps into JST calendar date keys', () => {
    expect(getCalendarDateKey('2026-01-25T15:30:00Z')).toBe('2026-01-26');
    expect(getCalendarDateKey('2026-01-26')).toBe('2026-01-26');
    expect(getCalendarDateKey(null)).toBeNull();
    expect(getCalendarDateKey('invalid-date')).toBeNull();
  });

  it('adds calendar days across month and leap-year boundaries', () => {
    expect(addCalendarDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addCalendarDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addCalendarDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addCalendarDays('2026-11-30', 1)).toBe('2026-12-01');
  });

  it('calculates Monday date key for any day of the week in JST', () => {
    expect(getThisWeekMondayDateKey(new Date('2026-01-25T12:00:00+09:00'))).toBe(
      '2026-01-19',
    );
    expect(getThisWeekMondayDateKey(new Date('2026-01-26T00:30:00+09:00'))).toBe(
      '2026-01-26',
    );
  });

  it('parses local date keys cleanly', () => {
    const parsed = toLocalDate('2026-11-22');
    expect(parsed).not.toBeNull();
    expect(toDateKey(parsed!)).toBe('2026-11-22');
  });

  it('formats dates in JST with separator variants', () => {
    const instant = new Date('2026-05-03T15:00:00Z'); // 2026-05-04 00:00 JST
    expect(getDateFullString(instant, 'slash')).toBe('2026/05/04');
    expect(getDateFullString(instant, 'hyphen')).toBe('2026-05-04');
    expect(getDateFullString(instant, 'none')).toBe('20260504');
    expect(getDateShortString(instant, 'hyphen')).toBe('05-04');
  });

  it('normalizes time strings for input and API', () => {
    expect(normalizeTimeForInput('14:30:00')).toBe('14:30');
    expect(normalizeTimeForInput('09:05')).toBe('09:05');
    expect(normalizeTimeForInput(null)).toBe('');
    expect(normalizeTimeForInput('invalid')).toBe('');

    expect(normalizeTimeForApi('14:30')).toBe('14:30:00');
    expect(normalizeTimeForApi('14:30:45')).toBe('14:30:45');
    expect(normalizeTimeForApi('')).toBeNull();
    expect(normalizeTimeForApi(null)).toBeNull();
  });

  it('validates schedule date and time ranges', () => {
    expect(
      getScheduleRangeValidation({
        start_date: '2026-12-02',
        end_date: '2026-12-01',
      }),
    ).toEqual({
      isDateRangeInvalid: true,
      isTimeRangeInvalid: false,
      isInvalid: true,
    });

    expect(
      getScheduleRangeValidation({
        start_date: '2026-12-02',
        start_time: '14:00',
        end_date: '2026-12-02',
        end_time: '13:30',
      }),
    ).toEqual({
      isDateRangeInvalid: false,
      isTimeRangeInvalid: true,
      isInvalid: true,
    });

    expect(
      getScheduleRangeValidation({
        start_date: '2026-12-02',
        start_time: '14:00',
        end_date: '2026-12-03',
        end_time: '09:00',
      }),
    ).toEqual({
      isDateRangeInvalid: false,
      isTimeRangeInvalid: false,
      isInvalid: false,
    });
  });

  it('normalizes schedule fields for API submission', () => {
    expect(
      normalizeScheduleForApi({
        start_date: null,
        start_time: '10:00',
        end_date: '2026-12-02',
        end_time: '11:00',
      }),
    ).toEqual({
      start_date: null,
      start_time: null,
      end_date: null,
      end_time: null,
    });

    expect(
      normalizeScheduleForApi({
        start_date: '2026-12-01T00:00:00Z',
        start_time: '09:30',
        end_date: null,
        end_time: '11:00',
      }),
    ).toEqual({
      start_date: '2026-12-01',
      start_time: '09:30:00',
      end_date: '2026-12-01',
      end_time: '11:00:00',
    });
  });

  it('computes ISO 8601 week numbers including year boundaries and 53-week years', () => {
    expect(getIsoWeekNumber(2025, 12, 29)).toBe(1); // 2026-W01 Mon
    expect(getIsoWeekNumber(2026, 1, 1)).toBe(1); // 2026-W01 Thu
    expect(getIsoWeekNumber(2026, 1, 4)).toBe(1); // 2026-W01 Sun
    expect(getIsoWeekNumber(2026, 1, 5)).toBe(2); // 2026-W02 Mon
    expect(getIsoWeekNumber(2026, 12, 13)).toBe(50); // 2026-W50 Sun
    expect(getIsoWeekNumber(2026, 12, 28)).toBe(53); // 2026-W53 Mon
    expect(getIsoWeekNumber(2027, 1, 3)).toBe(53); // 2026-W53 Sun
    expect(getIsoWeekNumber(2027, 1, 4)).toBe(1); // 2027-W01 Mon
  });

  it('expands date template placeholders including 2-digit and 1-digit week numbers', () => {
    expect(
      expandDateTemplate('W{ ww } / 第{ w }週 ({ WW }-{ W }) { unknown }', {
        year: 2026,
        month: 1,
        day: 5,
      }),
    ).toBe('W02 / 第2週 (02-2) { unknown }');

    expect(
      expandDateTemplate('週次レビュー W{ww} / 第{w}週 ({yyyy-mm-dd})', {
        year: 2026,
        month: 12,
        day: 13,
      }),
    ).toBe('週次レビュー W50 / 第50週 (2026-12-13)');
  });
});
