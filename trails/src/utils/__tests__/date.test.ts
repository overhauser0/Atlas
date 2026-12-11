import { describe, it, expect } from 'vitest';
import {
  addDays,
  formatJaDateWithWeekday,
  getMonthIndexFromDate,
  getYearFromDate,
} from '../date';

describe('trails/utils/date', () => {
  it('extracts year and 0-based month index from YYYY-MM-DD', () => {
    expect(getYearFromDate('2026-11-22')).toBe(2026);
    expect(getMonthIndexFromDate('2026-11-22')).toBe(10);
    expect(getMonthIndexFromDate('2026-13-01')).toBeNull();
  });

  it('formats dates with Japanese weekday labels', () => {
    expect(formatJaDateWithWeekday('2026-11-22', 'long')).toBe(
      '2026年11月22日 (日)',
    );
    expect(formatJaDateWithWeekday('2026-11-22', 'short')).toBe('11/22 (日)');
  });

  it('adds days to a Date without mutating input', () => {
    const base = new Date(2026, 10, 30);
    const next = addDays(base, 1);
    expect(base.getDate()).toBe(30);
    expect(next.getMonth()).toBe(11);
    expect(next.getDate()).toBe(1);
  });
});
