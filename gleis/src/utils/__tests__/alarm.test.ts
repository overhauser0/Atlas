import { describe, expect, it } from 'vitest';
import {
  clearAlarmPayload,
  createAlarmFromDuration,
  createAlarmFromTime,
  extendAlarmTarget,
  formatAlarmTimeFromDate,
  formatClockParts,
  formatCountdownRemaining,
  getEffectiveAlarmTarget,
  resolveTargetTimestampFromAlarmTime,
  shouldTriggerAlarm,
} from '../alarm';

describe('alarm utilities', () => {
  it('formats clock parts with zero padding', () => {
    const date = new Date(2026, 11, 13, 9, 5, 7);
    expect(formatClockParts(date)).toEqual({ hm: '09:05', seconds: '07' });
    expect(formatAlarmTimeFromDate(date)).toBe('09:05');
  });

  it('resolves alarmTime to today when in future and tomorrow when passed', () => {
    const now = new Date(2026, 11, 13, 19, 30, 15);
    const sameDay = resolveTargetTimestampFromAlarmTime('20:00', now);
    expect(sameDay).toBe(new Date(2026, 11, 13, 20, 0, 0, 0).getTime());

    const nextDay = resolveTargetTimestampFromAlarmTime('19:30', now);
    expect(nextDay).toBe(new Date(2026, 11, 14, 19, 30, 0, 0).getTime());

    expect(resolveTargetTimestampFromAlarmTime('25:00', now)).toBeNull();
    expect(resolveTargetTimestampFromAlarmTime('', now)).toBeNull();
  });

  it('creates synced alarm payloads from duration and time', () => {
    const now = new Date(2026, 11, 13, 14, 10, 30);

    const fromDuration = createAlarmFromDuration(5, now);
    expect(fromDuration.alarmTime).toBe('14:15');
    expect(fromDuration.alarmTargetTimestamp).toBe(now.getTime() + 5 * 60_000);

    const fromTime = createAlarmFromTime('15:00', now);
    expect(fromTime.alarmTime).toBe('15:00');
    expect(fromTime.alarmTargetTimestamp).toBe(
      new Date(2026, 11, 13, 15, 0, 0, 0).getTime(),
    );

    expect(clearAlarmPayload()).toEqual({
      alarmTime: '',
      alarmTargetTimestamp: null,
    });
  });

  it('extends an active target timestamp and syncs alarmTime', () => {
    const now = new Date(2026, 11, 13, 14, 10, 0);
    const current = now.getTime() + 3 * 60_000;
    const extended = extendAlarmTarget(current, 1, now);
    expect(extended.alarmTargetTimestamp).toBe(now.getTime() + 4 * 60_000);
    expect(extended.alarmTime).toBe('14:14');
  });

  it('formats countdown remaining time cleanly with ceiling semantics', () => {
    const base = 1_700_000_000_000;
    expect(formatCountdownRemaining(base + 5 * 60_000, base)).toMatchObject({
      formatted: '05:00',
      isDue: false,
    });
    expect(formatCountdownRemaining(base + 65_200, base)).toMatchObject({
      formatted: '01:06',
      isDue: false,
    });
    expect(formatCountdownRemaining(base + 3_661_000, base)).toMatchObject({
      formatted: '01:01:01',
      isDue: false,
    });
    expect(formatCountdownRemaining(base, base)).toMatchObject({
      formatted: '00:00',
      isDue: true,
    });
  });

  it('triggers alarm using timestamp precision or legacy HH:MM fallback', () => {
    const now = new Date(2026, 11, 13, 15, 0, 0);
    expect(
      shouldTriggerAlarm(
        { alarmTime: '15:00', alarmTargetTimestamp: now.getTime() + 1000 },
        now,
      ),
    ).toBe(false);
    expect(
      shouldTriggerAlarm(
        { alarmTime: '15:00', alarmTargetTimestamp: now.getTime() },
        now,
      ),
    ).toBe(true);
    expect(
      shouldTriggerAlarm({ alarmTime: '15:00', alarmTargetTimestamp: null }, now),
    ).toBe(true);
    expect(
      getEffectiveAlarmTarget({ alarmTime: '15:30', alarmTargetTimestamp: null }, now),
    ).toBe(new Date(2026, 11, 13, 15, 30, 0, 0).getTime());
  });
});
