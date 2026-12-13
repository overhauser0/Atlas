'use client';

import { Hourglass, Plus, X } from 'lucide-react';
import {
  formatDurationMinutes,
  parseDurationMinutesInput,
} from '@/utils/task';

const QUICK_ADD_MINUTES = [5, 15, 30] as const;

interface TaskDurationSectionProps {
  durationMinutes: number | null;
  onChange: (durationMinutes: number | null) => void;
}

export default function TaskDurationSection({
  durationMinutes,
  onChange,
}: TaskDurationSectionProps) {
  const inputValue = durationMinutes === null ? '' : String(durationMinutes);
  const formattedHours =
    durationMinutes !== null && durationMinutes >= 60
      ? formatDurationMinutes(durationMinutes)
      : '';

  const handleInputChange = (raw: string) => {
    if (raw.trim() === '') {
      onChange(null);
      return;
    }
    const parsed = parseDurationMinutesInput(raw);
    if (parsed !== null) {
      onChange(parsed);
    }
  };

  const handleQuickAdd = (delta: number) => {
    onChange((durationMinutes ?? 0) + delta);
  };

  return (
    <section className="rounded-2xl border border-line bg-surface-faint p-5 space-y-3.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Hourglass className="w-3.5 h-3.5 text-neon" />
          <span className="noir-label">Duration</span>
        </div>
        {durationMinutes !== null && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors"
          >
            <X className="w-3 h-3" />
            クリア
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <input
              aria-label="Duration (minutes)"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={inputValue}
              onChange={(e) => handleInputChange(e.target.value)}
              placeholder="未記録"
              className="noir-input py-2.5 pl-3.5 pr-10 box-border font-mono tabular-nums"
            />
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-fg-subtle">
              分
            </span>
          </div>

          {formattedHours && (
            <span className="shrink-0 rounded-lg border border-neon/25 bg-neon/10 px-2.5 py-2 font-mono text-xs font-semibold text-neon">
              {formattedHours}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {QUICK_ADD_MINUTES.map((minutes) => (
            <button
              key={minutes}
              type="button"
              onClick={() => handleQuickAdd(minutes)}
              className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-line bg-inset py-1.5 px-2 text-xs font-mono font-semibold text-fg-secondary hover:border-neon/40 hover:bg-surface-hover hover:text-fg active:scale-[0.98] transition-all"
            >
              <Plus className="w-3 h-3 text-neon" />
              <span>{minutes}m</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
