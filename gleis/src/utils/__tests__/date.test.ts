import { describe, it, expect, vi, afterEach } from 'vitest';
import { getThisWeekMonday, isOverdue, isPastDate } from '../date';

describe('gleis/utils/date', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('evaluates isOverdue and isPastDate relative to JST today', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-28T10:00:00+09:00')); // Wed, Monday is 2026-01-26

    expect(isOverdue(null)).toBe(true);
    expect(isOverdue('2026-01-25')).toBe(true);
    expect(isOverdue('2026-01-26')).toBe(false);

    expect(isPastDate(null)).toBe(false);
    expect(isPastDate('2026-01-27')).toBe(true);
    expect(isPastDate('2026-01-28')).toBe(false);
  });

  it('returns Monday 00:00:00 local time for getThisWeekMonday', () => {
    const sunday = new Date(2026, 0, 25, 15, 30, 0);
    const monday = getThisWeekMonday(sunday);
    expect(monday.getFullYear()).toBe(2026);
    expect(monday.getMonth()).toBe(0);
    expect(monday.getDate()).toBe(19);
    expect(monday.getHours()).toBe(0);
  });
});
