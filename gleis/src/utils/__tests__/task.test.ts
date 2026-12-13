import { describe, expect, it } from 'vitest';
import {
  calculateElapsedMinutes,
  canAssignTaskParent,
  formatDurationMinutes,
  parseDurationMinutesInput,
} from '../task';

describe('canAssignTaskParent', () => {
  const tasks = [
    { id: 'root', parent_id: null },
    { id: 'mid', parent_id: 'root' },
    { id: 'leaf', parent_id: 'mid' },
    { id: 'other', parent_id: null },
  ];

  it('allows valid parent assignment', () => {
    expect(canAssignTaskParent('other', 'root', tasks)).toEqual({ ok: true });
    expect(canAssignTaskParent('leaf', 'other', tasks)).toEqual({ ok: true });
  });

  it('rejects assigning a task to itself', () => {
    expect(canAssignTaskParent('root', 'root', tasks)).toEqual({
      ok: false,
      reason: 'self',
    });
  });

  it('rejects assigning a task to its existing parent', () => {
    expect(canAssignTaskParent('mid', 'root', tasks)).toEqual({
      ok: false,
      reason: 'same-parent',
    });
  });

  it('rejects circular parenting (ancestor into descendant)', () => {
    expect(canAssignTaskParent('root', 'mid', tasks)).toEqual({
      ok: false,
      reason: 'cycle',
    });
    expect(canAssignTaskParent('root', 'leaf', tasks)).toEqual({
      ok: false,
      reason: 'cycle',
    });
  });

  it('rejects when either task is missing', () => {
    expect(canAssignTaskParent('unknown', 'root', tasks)).toEqual({
      ok: false,
      reason: 'missing',
    });
    expect(canAssignTaskParent('root', 'unknown', tasks)).toEqual({
      ok: false,
      reason: 'missing',
    });
  });
});

describe('duration helpers', () => {
  it('floors elapsed seconds to whole minutes', () => {
    expect(calculateElapsedMinutes(0)).toBe(0);
    expect(calculateElapsedMinutes(59)).toBe(0);
    expect(calculateElapsedMinutes(60)).toBe(1);
    expect(calculateElapsedMinutes(119)).toBe(1);
    expect(calculateElapsedMinutes(1500)).toBe(25);
    expect(calculateElapsedMinutes(-10)).toBe(0);
  });

  it('formats duration minutes into compact human-readable labels', () => {
    expect(formatDurationMinutes(null)).toBe('');
    expect(formatDurationMinutes(undefined)).toBe('');
    expect(formatDurationMinutes(0)).toBe('0m');
    expect(formatDurationMinutes(45)).toBe('45m');
    expect(formatDurationMinutes(60)).toBe('1h');
    expect(formatDurationMinutes(90)).toBe('1h 30m');
    expect(formatDurationMinutes(125)).toBe('2h 5m');
  });

  it('parses manual duration input strings safely', () => {
    expect(parseDurationMinutesInput('')).toBeNull();
    expect(parseDurationMinutesInput('   ')).toBeNull();
    expect(parseDurationMinutesInput('0')).toBe(0);
    expect(parseDurationMinutesInput('45')).toBe(45);
    expect(parseDurationMinutesInput('-5')).toBeNull();
    expect(parseDurationMinutesInput('12.5')).toBeNull();
    expect(parseDurationMinutesInput('abc')).toBeNull();
  });
});
