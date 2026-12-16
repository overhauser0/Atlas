import { describe, expect, it } from 'vitest';
import {
  buildYearOptions,
  clampDateToYearMonth,
  shiftYearMonth,
} from '../yearMonth';

describe('buildYearOptions', () => {
  it('returns descending years covering default range', () => {
    const options = buildYearOptions(2026, 2026);
    expect(options[0]).toBe(2036);
    expect(options[options.length - 1]).toBe(1970);
    expect(options).toContain(2026);
    expect(options).toContain(2025);
  });

  it('expands lower and upper bounds to include selected and draft years', () => {
    const pastOptions = buildYearOptions(2026, 1965, 1960);
    expect(pastOptions[pastOptions.length - 1]).toBe(1960);
    expect(pastOptions).toContain(1965);

    const futureOptions = buildYearOptions(2026, 2040, 2045);
    expect(futureOptions[0]).toBe(2045);
    expect(futureOptions).toContain(2040);
  });
});

describe('shiftYearMonth', () => {
  it('handles year boundaries cleanly when moving backward and forward', () => {
    expect(shiftYearMonth(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
    expect(shiftYearMonth(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(shiftYearMonth(2026, 11, -12)).toEqual({ year: 2025, month: 11 });
  });
});

describe('clampDateToYearMonth', () => {
  it('clamps end-of-month dates to the target month length including leap years', () => {
    const jan31 = new Date(2026, 0, 31);

    const feb2026 = clampDateToYearMonth(jan31, 2026, 1);
    expect(feb2026.getFullYear()).toBe(2026);
    expect(feb2026.getMonth()).toBe(1);
    expect(feb2026.getDate()).toBe(28);

    const feb2024 = clampDateToYearMonth(jan31, 2024, 1);
    expect(feb2024.getFullYear()).toBe(2024);
    expect(feb2024.getMonth()).toBe(1);
    expect(feb2024.getDate()).toBe(29);
  });

  it('preserves valid days of the month', () => {
    const oct15 = new Date(2026, 9, 15);
    const mar2022 = clampDateToYearMonth(oct15, 2022, 2);
    expect(mar2022.getFullYear()).toBe(2022);
    expect(mar2022.getMonth()).toBe(2);
    expect(mar2022.getDate()).toBe(15);
  });
});
