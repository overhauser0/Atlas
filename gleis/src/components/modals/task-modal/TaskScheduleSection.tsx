'use client';

import { Calendar, Clock, X } from 'lucide-react';
import {
  getScheduleRangeValidation,
  normalizeTimeForInput,
} from '@atlas/shared/date';

interface TaskScheduleSectionProps {
  startDate: string | null;
  startTime: string | null;
  endDate: string | null;
  endTime: string | null;
  embedded?: boolean;
  onChange: (updates: {
    start_date?: string | null;
    start_time?: string | null;
    end_date?: string | null;
    end_time?: string | null;
  }) => void;
}

export default function TaskScheduleSection({
  startDate,
  startTime,
  endDate,
  endTime,
  embedded = false,
  onChange,
}: TaskScheduleSectionProps) {
  const startDateValue = startDate?.slice(0, 10) || '';
  const endDateValue = endDate?.slice(0, 10) || '';
  const startTimeValue = normalizeTimeForInput(startTime);
  const endTimeValue = normalizeTimeForInput(endTime);

  const { isDateRangeInvalid, isTimeRangeInvalid } =
    getScheduleRangeValidation({
      start_date: startDateValue,
      start_time: startTimeValue,
      end_date: endDateValue,
      end_time: endTimeValue,
    });

  const handleStartDateChange = (nextStart: string) => {
    if (!nextStart) {
      onChange({
        start_date: null,
        start_time: null,
        end_date: null,
        end_time: null,
      });
      return;
    }
    onChange({ start_date: nextStart });
  };

  const handleEndDateChange = (nextEnd: string) => {
    if (!nextEnd) {
      onChange({ end_date: null, end_time: null });
      return;
    }
    onChange({ end_date: nextEnd });
  };

  const handleEndTimeChange = (nextEndTime: string) => {
    if (!nextEndTime) {
      onChange({ end_time: null });
      return;
    }
    onChange({
      end_date: endDateValue || startDateValue || null,
      end_time: nextEndTime,
    });
  };

  const Container = embedded ? 'div' : 'section';
  const containerClassName = embedded
    ? 'space-y-3'
    : 'rounded-2xl border border-line bg-surface-faint p-5 space-y-3.5';

  return (
    <Container className={containerClassName}>
      {!embedded && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-neon" />
            <span className="noir-label">Schedule</span>
          </div>
          {startDateValue && (
            <button
              type="button"
              onClick={() => handleStartDateChange('')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors"
            >
              <X className="w-3 h-3" />
              クリア
            </button>
          )}
        </div>
      )}

      {/* Start Date & Time */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold text-fg-muted">開始</span>
          {embedded && startDateValue && (
            <button
              type="button"
              onClick={() => handleStartDateChange('')}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors"
            >
              <X className="w-3 h-3" />
              クリア
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="relative min-w-0">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
            <input
              aria-label="Start Date"
              type="date"
              value={startDateValue}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className="noir-input py-2.5 pl-9 pr-2.5 box-border appearance-none min-w-0"
            />
          </div>
          <div className="relative min-w-0">
            <Clock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
            <input
              aria-label="Start Time"
              type="time"
              value={startTimeValue}
              disabled={!startDateValue}
              onChange={(e) =>
                onChange({ start_time: e.target.value || null })
              }
              className="noir-input py-2.5 pl-9 pr-2.5 box-border appearance-none min-w-0 disabled:opacity-40"
            />
          </div>
        </div>
      </div>

      {/* End Date & Time */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold text-fg-muted">終了</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="relative min-w-0">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
            <input
              aria-label="End Date"
              type="date"
              min={startDateValue || undefined}
              value={endDateValue}
              disabled={!startDateValue}
              onChange={(e) => handleEndDateChange(e.target.value)}
              className="noir-input py-2.5 pl-9 pr-2.5 box-border appearance-none min-w-0 disabled:opacity-40"
            />
          </div>
          <div className="relative min-w-0">
            <Clock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
            <input
              aria-label="End Time"
              type="time"
              value={endTimeValue}
              disabled={!startDateValue}
              onChange={(e) => handleEndTimeChange(e.target.value)}
              className="noir-input py-2.5 pl-9 pr-2.5 box-border appearance-none min-w-0 disabled:opacity-40"
            />
          </div>
        </div>
      </div>

      {isDateRangeInvalid && (
        <p role="alert" className="text-xs font-medium text-status-danger">
          終了日は開始日以降を指定してください
        </p>
      )}
      {!isDateRangeInvalid && isTimeRangeInvalid && (
        <p role="alert" className="text-xs font-medium text-status-danger">
          終了時刻は開始時刻以降を指定してください
        </p>
      )}
    </Container>
  );
}
