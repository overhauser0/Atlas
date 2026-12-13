'use client';

import React, { useMemo } from 'react';
import { toLocalDate } from '@atlas/shared/date';
import type { DashboardData } from '@/utils/dashboard';
import Tooltip from '@/components/ui/Tooltip';

interface DailyMomentumWidgetProps {
  data: DashboardData;
  overdueCount: number;
  onOpenStats: (date: Date) => void;
}

export default function DailyMomentumWidget({
  data,
  overdueCount,
  onOpenStats,
}: DailyMomentumWidgetProps) {
  const maxSparkCount = useMemo(
    () => Math.max(...data.last7DaysCompleted.map((d) => d.count), 1),
    [data.last7DaysCompleted],
  );

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (data.todayCompletionRate / 100) * ringCircumference;

  return (
    <div className="flex flex-col xl:flex-row items-center gap-4 xl:gap-5">
      {/* Circular Progress Ring */}
      <div className="relative h-28 w-28 shrink-0 flex items-center justify-center">
        <svg
          className="h-full w-full -rotate-90"
          viewBox="0 0 100 100"
          aria-hidden="true"
        >
          <circle
            cx="50"
            cy="50"
            r={ringRadius}
            fill="none"
            stroke="var(--theme-chart-grid)"
            strokeWidth="8"
          />
          <circle
            cx="50"
            cy="50"
            r={ringRadius}
            fill="none"
            stroke="var(--theme-accent)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={ringCircumference}
            strokeDashoffset={ringOffset}
            className="transition-all duration-700 ease-out"
            style={{
              filter: 'var(--theme-accent-drop-shadow)',
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-2xl font-black text-fg tabular-nums leading-none">
            {data.todayCompletionRate}%
          </span>
          <span className="mt-1 font-mono text-[10px] text-fg-muted">
            {data.todayCompletedTasks.length}/{data.todayTotalCount}
          </span>
        </div>
      </div>

      {/* Side KPI Mini Grid */}
      <div className="grid grid-cols-2 gap-2.5 w-full flex-1 min-w-0">
        <div className="rounded-xl border border-line-subtle bg-inset-subtle p-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
            Remaining
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-fg tabular-nums">
            {data.todayActiveTasks.length}
          </div>
        </div>

        <div
          className={`rounded-xl border p-3 ${
            overdueCount > 0
              ? 'border-amber-500/30 bg-amber-500/10'
              : 'border-line-subtle bg-inset-subtle'
          }`}
        >
          <div
            className={`text-[10px] font-bold uppercase tracking-wider ${
              overdueCount > 0 ? 'text-status-warning' : 'text-fg-subtle'
            }`}
          >
            Overdue
          </div>
          <div
            className={`mt-1 font-mono text-xl font-bold tabular-nums ${
              overdueCount > 0 ? 'text-status-warning' : 'text-status-success'
            }`}
          >
            {overdueCount}
          </div>
        </div>

        {/* 7-Day Mini Spark Bars */}
        <div className="col-span-2 rounded-xl border border-line-subtle bg-inset-subtle px-3 py-2.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
              7-Day Cleared
            </span>
            <span className="font-mono text-[11px] font-semibold text-fg-secondary tabular-nums">
              {data.last7DaysTotal} tasks
            </span>
          </div>
          <div className="grid grid-cols-7 gap-1.5 items-end h-10">
            {data.last7DaysCompleted.map((point) => {
              const heightPct =
                point.count === 0
                  ? 14
                  : Math.max(
                      22,
                      Math.round((point.count / maxSparkCount) * 100),
                    );
              const dateObj = toLocalDate(point.dateKey);
              return (
                <Tooltip
                  key={point.dateKey}
                  content={`${point.shortDate} (${point.weekday}): ${point.count} done`}
                >
                  <button
                    type="button"
                    onClick={() => dateObj && onOpenStats(dateObj)}
                    className="group flex flex-col items-center justify-end gap-1 h-10 w-full"
                  >
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-sm transition-all duration-300 ${
                          point.isToday
                            ? 'bg-neon shadow-accent-sm'
                            : point.count > 0
                              ? 'bg-surface-strong group-hover:bg-neon/70'
                              : point.isFuture
                                ? 'bg-surface-faint group-hover:bg-surface-hover'
                                : 'bg-surface-subtle group-hover:bg-surface-strong'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span
                      className={`font-mono text-[9px] leading-none ${
                        point.isToday
                          ? 'text-neon font-bold'
                          : 'text-fg-faint'
                      }`}
                    >
                      {point.weekday.slice(0, 1)}
                    </span>
                  </button>
                </Tooltip>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
