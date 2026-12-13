'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown } from 'lucide-react';
import type { AppSettings } from '@/types';
import type { DashboardData } from '@/utils/dashboard';
import { getEffectiveAlarmTarget } from '@/utils/alarm';
import Card from '@/components/ui/Card';
import {
  DASHBOARD_WIDGETS,
  getDashboardWidgetDefinition,
  type DashboardWidgetId,
} from './widgets/registry';
import DailyMomentumWidget from './widgets/DailyMomentumWidget';
import ClockWidget from './widgets/ClockWidget';
import CountdownTimerWidget from './widgets/CountdownTimerWidget';
import CalculatorWidget from './widgets/CalculatorWidget';

interface DashboardWidgetCardProps {
  activeWidgetId: DashboardWidgetId;
  onChangeWidgetId: (widgetId: DashboardWidgetId) => void;
  now: Date;
  data: DashboardData;
  overdueCount: number;
  appSettings: AppSettings;
  setAppSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  onOpenStats: (date: Date) => void;
}

export default function DashboardWidgetCard({
  activeWidgetId,
  onChangeWidgetId,
  now,
  data,
  overdueCount,
  appSettings,
  setAppSettings,
  onOpenStats,
}: DashboardWidgetCardProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [calculatorExpression, setCalculatorExpression] = useState('');
  const menuRef = useRef<HTMLDivElement | null>(null);

  const activeWidget = getDashboardWidgetDefinition(activeWidgetId);
  const ActiveIcon = activeWidget.icon;
  const hasActiveAlarm = getEffectiveAlarmTarget(appSettings, now) !== null;

  useEffect(() => {
    if (!isMenuOpen) return;

    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMenuOpen]);

  const handleSelectWidget = (id: DashboardWidgetId) => {
    onChangeWidgetId(id);
    setIsMenuOpen(false);
  };

  return (
    <Card
      size="lg"
      className={`md:col-span-5 flex flex-col justify-between gap-4 min-h-[228px] ${
        isMenuOpen ? 'z-20' : ''
      }`}
    >
      {/* Header with Widget Dropdown Switcher */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            className="group inline-flex items-center gap-2 rounded-lg px-1.5 py-1 -ml-1.5 text-xs font-bold uppercase tracking-[0.18em] text-fg-muted transition-colors hover:bg-surface-subtle hover:text-fg"
          >
            <ActiveIcon className="h-3.5 w-3.5 text-neon shrink-0" />
            <span>{activeWidget.label}</span>
            {hasActiveAlarm && activeWidgetId !== 'timer' && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse"
                title="カウントダウン実行中"
              />
            )}
            <ChevronDown
              className={`h-3.5 w-3.5 text-fg-faint transition-transform duration-150 group-hover:text-fg-secondary ${
                isMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isMenuOpen && (
            <div
              role="menu"
              className="noir-subglass absolute left-0 top-full mt-2 z-30 w-64 rounded-2xl border border-line-strong p-1.5 shadow-2xl animate-in fade-in zoom-in-95 duration-150"
            >
              {DASHBOARD_WIDGETS.map((widget) => {
                const Icon = widget.icon;
                const isSelected = widget.id === activeWidgetId;
                const showRunningDot = widget.id === 'timer' && hasActiveAlarm;

                return (
                  <button
                    key={widget.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => handleSelectWidget(widget.id)}
                    className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-neon/15 text-fg'
                        : 'text-fg-secondary hover:bg-surface-hover hover:text-fg'
                    }`}
                  >
                    <div
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                        isSelected
                          ? 'border-neon/35 bg-neon/15 text-neon'
                          : 'border-line-subtle bg-inset-subtle text-fg-muted'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <span className="truncate">{widget.label}</span>
                        {showRunningDot && (
                          <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                        )}
                      </div>
                      <div className="truncate text-[10px] text-fg-subtle">
                        {widget.description}
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 text-neon shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Contextual Header Action */}
        {activeWidgetId === 'momentum' && (
          <button
            type="button"
            onClick={() => onOpenStats(now)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-fg-muted transition-colors hover:text-neon shrink-0"
          >
            <span>Today&apos;s Log</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        )}

        {activeWidgetId === 'calculator' && calculatorExpression.length > 0 && (
          <button
            type="button"
            onClick={() => setCalculatorExpression('')}
            className="text-[11px] font-medium text-fg-muted transition-colors hover:text-status-danger shrink-0"
          >
            Clear
          </button>
        )}
      </div>

      {/* Widget Content */}
      {activeWidgetId === 'momentum' && (
        <DailyMomentumWidget
          data={data}
          overdueCount={overdueCount}
          onOpenStats={onOpenStats}
        />
      )}
      {activeWidgetId === 'clock' && <ClockWidget now={now} />}
      {activeWidgetId === 'timer' && (
        <CountdownTimerWidget
          now={now}
          appSettings={appSettings}
          setAppSettings={setAppSettings}
        />
      )}
      {activeWidgetId === 'calculator' && (
        <CalculatorWidget
          expression={calculatorExpression}
          onChangeExpression={setCalculatorExpression}
        />
      )}
    </Card>
  );
}
