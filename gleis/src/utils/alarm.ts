export interface AlarmScheduleState {
  alarmTime: string;
  alarmTargetTimestamp?: number | null;
}

export interface AlarmUpdatePayload {
  alarmTime: string;
  alarmTargetTimestamp: number | null;
}

export interface ClockDisplayParts {
  hm: string;
  seconds: string;
}

export interface CountdownRemainingInfo {
  remainingMs: number;
  totalSeconds: number;
  hours: number;
  minutes: number;
  seconds: number;
  formatted: string;
  isDue: boolean;
}

const pad2 = (value: number): string => String(value).padStart(2, '0');

export const formatAlarmTimeFromDate = (date: Date): string => {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

export const formatClockParts = (date: Date): ClockDisplayParts => {
  return {
    hm: `${pad2(date.getHours())}:${pad2(date.getMinutes())}`,
    seconds: pad2(date.getSeconds()),
  };
};

export const resolveTargetTimestampFromAlarmTime = (
  alarmTime: string,
  now: Date = new Date(),
): number | null => {
  const match = /^(\d{2}):(\d{2})$/.exec(alarmTime.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }

  const target = new Date(now.getTime());
  target.setHours(hours, minutes, 0, 0);

  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }

  return target.getTime();
};

export const getEffectiveAlarmTarget = (
  state: AlarmScheduleState,
  now: Date = new Date(),
): number | null => {
  if (
    typeof state.alarmTargetTimestamp === 'number' &&
    Number.isFinite(state.alarmTargetTimestamp) &&
    state.alarmTargetTimestamp > 0
  ) {
    return state.alarmTargetTimestamp;
  }

  if (state.alarmTime) {
    return resolveTargetTimestampFromAlarmTime(state.alarmTime, now);
  }

  return null;
};

export const createAlarmFromTime = (
  alarmTime: string,
  now: Date = new Date(),
): AlarmUpdatePayload => {
  const trimmed = alarmTime.trim();
  if (!trimmed) {
    return { alarmTime: '', alarmTargetTimestamp: null };
  }

  const target = resolveTargetTimestampFromAlarmTime(trimmed, now);
  if (target === null) {
    return { alarmTime: '', alarmTargetTimestamp: null };
  }

  return {
    alarmTime: trimmed,
    alarmTargetTimestamp: target,
  };
};

export const createAlarmFromDuration = (
  minutes: number,
  now: Date = new Date(),
): AlarmUpdatePayload => {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return { alarmTime: '', alarmTargetTimestamp: null };
  }

  const targetMs = now.getTime() + Math.round(minutes * 60_000);
  return {
    alarmTime: formatAlarmTimeFromDate(new Date(targetMs)),
    alarmTargetTimestamp: targetMs,
  };
};

export const extendAlarmTarget = (
  currentTargetMs: number | null,
  addMinutes: number,
  now: Date = new Date(),
): AlarmUpdatePayload => {
  if (!Number.isFinite(addMinutes) || addMinutes <= 0) {
    if (currentTargetMs && currentTargetMs > 0) {
      return {
        alarmTime: formatAlarmTimeFromDate(new Date(currentTargetMs)),
        alarmTargetTimestamp: currentTargetMs,
      };
    }
    return { alarmTime: '', alarmTargetTimestamp: null };
  }

  const baseMs = Math.max(currentTargetMs ?? now.getTime(), now.getTime());
  const nextTargetMs = baseMs + Math.round(addMinutes * 60_000);
  return {
    alarmTime: formatAlarmTimeFromDate(new Date(nextTargetMs)),
    alarmTargetTimestamp: nextTargetMs,
  };
};

export const clearAlarmPayload = (): AlarmUpdatePayload => ({
  alarmTime: '',
  alarmTargetTimestamp: null,
});

export const formatCountdownRemaining = (
  targetTimestamp: number,
  nowMs: number,
): CountdownRemainingInfo => {
  const rawDiff = targetTimestamp - nowMs;
  const remainingMs = Math.max(0, rawDiff);
  const totalSeconds = remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const formatted =
    hours > 0
      ? `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`
      : `${pad2(minutes)}:${pad2(seconds)}`;

  return {
    remainingMs,
    totalSeconds,
    hours,
    minutes,
    seconds,
    formatted,
    isDue: rawDiff <= 0,
  };
};

export const shouldTriggerAlarm = (
  state: AlarmScheduleState,
  now: Date = new Date(),
): boolean => {
  if (
    typeof state.alarmTargetTimestamp === 'number' &&
    Number.isFinite(state.alarmTargetTimestamp) &&
    state.alarmTargetTimestamp > 0
  ) {
    return now.getTime() >= state.alarmTargetTimestamp;
  }

  if (!state.alarmTime) return false;
  return formatAlarmTimeFromDate(now) === state.alarmTime;
};
