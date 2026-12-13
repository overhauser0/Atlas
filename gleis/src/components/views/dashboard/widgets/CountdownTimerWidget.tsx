'use client';

import React, { useState } from 'react';
import { Clock, Play, Plus, X } from 'lucide-react';
import type { AppSettings } from '@/types';
import {
  clearAlarmPayload,
  createAlarmFromDuration,
  createAlarmFromTime,
  extendAlarmTarget,
  formatAlarmTimeFromDate,
  formatCountdownRemaining,
  getEffectiveAlarmTarget,
} from '@/utils/alarm';

const DURATION_PRESETS = [3, 5, 10, 15, 30] as const;

interface CountdownTimerWidgetProps {
  now: Date;
  appSettings: AppSettings;
  setAppSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
}

export default function CountdownTimerWidget({
  now,
  appSettings,
  setAppSettings,
}: CountdownTimerWidgetProps) {
  const [customMinutes, setCustomMinutes] = useState('');
  const [targetTimeInput, setTargetTimeInput] = useState('');

  const effectiveTarget = getEffectiveAlarmTarget(appSettings, now);
  const remaining = effectiveTarget
    ? formatCountdownRemaining(effectiveTarget, now.getTime())
    : null;

  const targetClockLabel = effectiveTarget
    ? formatAlarmTimeFromDate(new Date(effectiveTarget))
    : appSettings.alarmTime || '';

  const startDuration = (minutes: number) => {
    const payload = createAlarmFromDuration(minutes, new Date());
    if (!payload.alarmTargetTimestamp) return;
    setAppSettings((prev) => ({
      ...prev,
      ...payload,
    }));
  };

  const handleStartCustomMinutes = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(customMinutes);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    startDuration(parsed);
    setCustomMinutes('');
  };

  const handleStartTargetTime = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetTimeInput) return;
    const payload = createAlarmFromTime(targetTimeInput, new Date());
    if (!payload.alarmTargetTimestamp) return;
    setAppSettings((prev) => ({
      ...prev,
      ...payload,
    }));
    setTargetTimeInput('');
  };

  const handleExtend = (minutes: number) => {
    const payload = extendAlarmTarget(effectiveTarget, minutes, new Date());
    setAppSettings((prev) => ({
      ...prev,
      ...payload,
    }));
  };

  const handleClear = () => {
    setAppSettings((prev) => ({
      ...prev,
      ...clearAlarmPayload(),
    }));
  };

  if (remaining) {
    const isUrgent = remaining.totalSeconds <= 60;

    return (
      <div className="flex-1 flex flex-col justify-between gap-3">
        <div className="flex-1 flex flex-col items-center justify-center gap-1.5 py-1">
          <div
            className={`font-mono text-4xl sm:text-5xl font-bold tabular-nums tracking-tight leading-none transition-colors ${
              isUrgent ? 'text-status-danger' : 'text-fg'
            }`}
          >
            {remaining.formatted}
          </div>
          {targetClockLabel && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-line bg-inset-subtle px-2.5 py-0.5 font-mono text-[11px] text-fg-muted">
              <Clock className="h-3 w-3 text-status-danger" />
              <span>{targetClockLabel} まで</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => handleExtend(1)}
            className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface-subtle px-3 py-1.5 font-mono text-xs font-semibold text-fg-secondary transition-colors hover:border-line-strong hover:bg-surface-hover hover:text-fg active:scale-95"
          >
            <Plus className="h-3 w-3" />
            <span>1m</span>
          </button>
          <button
            type="button"
            onClick={() => handleExtend(5)}
            className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface-subtle px-3 py-1.5 font-mono text-xs font-semibold text-fg-secondary transition-colors hover:border-line-strong hover:bg-surface-hover hover:text-fg active:scale-95"
          >
            <Plus className="h-3 w-3" />
            <span>5m</span>
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-status-danger transition-colors hover:bg-red-500/20 active:scale-95"
          >
            <X className="h-3.5 w-3.5" />
            <span>解除</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-disable-view-shortcuts="true"
      className="flex-1 flex flex-col justify-between gap-3"
    >
      {/* Quick Presets */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
          Quick Start
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {DURATION_PRESETS.map((minutes) => (
            <button
              key={minutes}
              type="button"
              onClick={() => startDuration(minutes)}
              className="rounded-xl border border-line bg-inset-subtle py-2 font-mono text-xs font-semibold text-fg-secondary transition-all hover:border-neon/40 hover:bg-neon/10 hover:text-neon active:scale-95"
            >
              {minutes}m
            </button>
          ))}
        </div>
      </div>

      {/* Custom Minutes & Target Clock Time */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <form
          onSubmit={handleStartCustomMinutes}
          className="flex items-center gap-1.5 rounded-xl border border-line-subtle bg-inset-subtle p-1.5 focus-within:border-neon/40 transition-colors"
        >
          <input
            type="number"
            min={1}
            max={720}
            step={1}
            value={customMinutes}
            onChange={(e) => setCustomMinutes(e.target.value)}
            placeholder="分数 (例: 20)"
            aria-label="カウントダウン分数"
            className="w-full min-w-0 bg-transparent px-1.5 py-1 font-mono text-xs text-fg placeholder:text-fg-faint focus:outline-none"
          />
          <button
            type="submit"
            disabled={!customMinutes || Number(customMinutes) <= 0}
            className="inline-flex items-center gap-1 shrink-0 rounded-lg bg-neon px-2.5 py-1 text-[11px] font-semibold text-on-accent transition-all hover:brightness-110 active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
          >
            <Play className="h-3 w-3 fill-current" />
            <span>開始</span>
          </button>
        </form>

        <form
          onSubmit={handleStartTargetTime}
          className="flex items-center gap-1.5 rounded-xl border border-line-subtle bg-inset-subtle p-1.5 focus-within:border-neon/40 transition-colors"
        >
          <input
            type="time"
            value={targetTimeInput}
            onChange={(e) => setTargetTimeInput(e.target.value)}
            aria-label="終了時刻指定"
            className="w-full min-w-0 bg-transparent px-1.5 py-1 font-mono text-xs text-fg focus:outline-none"
          />
          <button
            type="submit"
            disabled={!targetTimeInput}
            className="inline-flex items-center gap-1 shrink-0 rounded-lg border border-line bg-surface-subtle px-2.5 py-1 text-[11px] font-semibold text-fg-secondary transition-colors hover:border-neon/40 hover:text-neon active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
          >
            <Clock className="h-3 w-3" />
            <span>時刻</span>
          </button>
        </form>
      </div>
    </div>
  );
}
