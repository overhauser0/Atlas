'use client';
import React from 'react';
import {
  Monitor,
  RefreshCw,
  Bell,
  Clock,
  Zap,
  Info,
  PanelLeft,
  PanelLeftClose,
  PanelLeftDashed,
  Check,
  Palette,
} from 'lucide-react';
import type { AppSettings, SidebarMode } from '@/types';
import { THEMES } from '@/lib/themes';
import ToggleSwitch from '@/components/ui/ToggleSwitch';
import packageJson from '../../../../package.json';

const SIDEBAR_MODE_OPTIONS: {
  id: SidebarMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'drawer', label: 'Drawer', icon: PanelLeftDashed },
  { id: 'compact', label: 'Icons', icon: PanelLeftClose },
  { id: 'full', label: 'Full', icon: PanelLeft },
];

interface Props {
  appSettings: AppSettings;
  setAppSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
}

export default function GeneralSettings({
  appSettings,
  setAppSettings,
}: Props) {
  const updateAlarm = (time: string) => {
    setAppSettings((s) => ({ ...s, alarmTime: time }));
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* Display & Appearance */}
      <section className="flex flex-col gap-4">
        <h2 className="flex items-center gap-2 px-1 noir-label">
          <Monitor className="w-3.5 h-3.5" />
          Display & Appearance
        </h2>
        <div className="noir-glass rounded-2xl divide-y divide-line-subtle overflow-hidden">
          <div className="flex flex-col gap-3 p-5 hover:bg-surface-faint transition-colors">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-medium text-fg-secondary">
                  <Palette className="w-3.5 h-3.5 text-neon" />
                  Theme
                </div>
                <p className="text-xs text-fg-subtle mt-1">
                  Switch the color palette and surface style across the
                  workspace.
                </p>
              </div>
            </div>
            <div
              role="radiogroup"
              aria-label="Theme"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
            >
              {THEMES.map((theme) => {
                const isSelected = appSettings.theme === theme.id;
                const { preview } = theme;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() =>
                      setAppSettings((s) => ({
                        ...s,
                        theme: theme.id,
                      }))
                    }
                    className={`group flex flex-col gap-2.5 rounded-xl border p-3 text-left transition-all ${
                      isSelected
                        ? 'border-neon bg-neon/10 shadow-card-active'
                        : 'border-line bg-inset-subtle hover:border-line-strong hover:bg-surface-subtle'
                    }`}
                  >
                    {/* Mini Theme Preview */}
                    <div
                      className="w-full h-16 rounded-lg p-2 flex gap-1.5 overflow-hidden border"
                      style={{
                        backgroundColor: preview.canvas,
                        borderColor: preview.border,
                      }}
                      aria-hidden="true"
                    >
                      <div
                        className="w-5 h-full rounded-md border flex flex-col items-center py-1.5 gap-1.5 shrink-0"
                        style={{
                          backgroundColor: preview.surface,
                          borderColor: preview.border,
                        }}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded"
                          style={{ backgroundColor: preview.accent }}
                        />
                        <span
                          className="w-2 h-0.5 rounded-full opacity-50"
                          style={{ backgroundColor: preview.muted }}
                        />
                        <span
                          className="w-2 h-0.5 rounded-full opacity-35"
                          style={{ backgroundColor: preview.muted }}
                        />
                      </div>
                      <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                        <div className="flex items-center justify-between">
                          <span
                            className="h-1.5 w-10 rounded-full opacity-80"
                            style={{ backgroundColor: preview.text }}
                          />
                          <span
                            className="h-1.5 w-4 rounded-full"
                            style={{ backgroundColor: preview.accent }}
                          />
                        </div>
                        <div
                          className="flex-1 rounded-md border p-1.5 flex flex-col justify-between"
                          style={{
                            backgroundColor: preview.surface,
                            borderColor: preview.border,
                          }}
                        >
                          <span
                            className="h-1.5 w-14 rounded-full opacity-75"
                            style={{ backgroundColor: preview.text }}
                          />
                          <div className="flex items-center gap-1">
                            <span
                              className="h-1 w-8 rounded-full opacity-45"
                              style={{ backgroundColor: preview.muted }}
                            />
                            <span
                              className="h-1 w-3 rounded-full ml-auto"
                              style={{ backgroundColor: preview.accent }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-fg truncate">
                            {theme.name}
                          </span>
                          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-surface-subtle text-fg-subtle border border-line-subtle">
                            {theme.colorScheme}
                          </span>
                        </div>
                        <p className="text-[11px] text-fg-subtle mt-0.5 line-clamp-2 leading-snug">
                          {theme.description}
                        </p>
                      </div>
                      <span
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          isSelected
                            ? 'border-neon bg-neon text-on-accent'
                            : 'border-line-strong text-transparent'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-3 p-5 hover:bg-surface-faint transition-colors">
            <div>
              <div className="text-sm font-medium text-fg-secondary">
                Sidebar Layout
              </div>
              <p className="text-xs text-fg-subtle mt-1">
                Choose the sidebar style on tablet and desktop. Mobile always
                uses the drawer menu.
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label="Sidebar Layout"
              className="grid grid-cols-3 gap-1 rounded-xl bg-inset border border-line p-1"
            >
              {SIDEBAR_MODE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const isSelected = appSettings.sidebarMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() =>
                      setAppSettings((s) => ({
                        ...s,
                        sidebarMode: option.id,
                      }))
                    }
                    className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-all ${
                      isSelected
                        ? 'bg-surface-hover text-fg shadow-sm'
                        : 'text-fg-muted hover:text-fg-secondary hover:bg-surface-subtle'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isSelected ? 'text-neon' : ''
                      }`}
                    />
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center justify-between p-5 hover:bg-surface-faint transition-colors">
            <div className="pr-4">
              <div className="text-sm font-medium text-fg-secondary">
                Shrink empty past days
              </div>
              <p className="text-xs text-fg-subtle mt-1">
                Automatically reduce the width of past columns to 40% if they
                contain no tasks.
              </p>
            </div>
            <ToggleSwitch
              checked={appSettings.shrinkEmptyPastDays}
              onChange={() =>
                setAppSettings((s) => ({
                  ...s,
                  shrinkEmptyPastDays: !s.shrinkEmptyPastDays,
                }))
              }
            />
          </div>
          <div className="flex items-center justify-between p-5 hover:bg-surface-faint transition-colors">
            <div className="pr-4">
              <div className="text-sm font-medium text-fg-secondary">
                Keep Screen On
              </div>
              <p className="text-xs text-fg-subtle mt-1">
                Prevent the device from sleeping while the app is open.
              </p>
            </div>
            <ToggleSwitch
              checked={appSettings.wakeLockEnabled !== false}
              onChange={() =>
                setAppSettings((s) => ({
                  ...s,
                  wakeLockEnabled: !s.wakeLockEnabled,
                }))
              }
            />
          </div>
          <div className="flex items-center justify-between p-5 hover:bg-surface-faint transition-colors">
            <div className="pr-4">
              <div className="text-sm font-medium text-fg-secondary">
                Show Completed Task
              </div>
              <p className="text-xs text-fg-subtle mt-1">
                Show Completed Task in Calendar View.
              </p>
            </div>
            <ToggleSwitch
              checked={appSettings.showCompletedInCalendar}
              onChange={() =>
                setAppSettings((s) => ({
                  ...s,
                  showCompletedInCalendar: !s.showCompletedInCalendar,
                }))
              }
            />
          </div>
        </div>
      </section>

      {/* Automation & Alerts (右カラムにまとめる) */}
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-4">
          <h2 className="noir-label px-1 flex items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5" /> Automation
          </h2>
          <div className="noir-glass rounded-2xl p-5 flex items-center justify-between">
            <div className="pr-4">
              <div className="text-sm font-medium text-fg-secondary">
                Task Sync Interval
              </div>
              <p className="text-xs text-fg-subtle mt-1">
                Interval in minutes (0 to disable).
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="number"
                min="0"
                value={appSettings.syncInterval}
                onChange={(e) =>
                  setAppSettings((s) => ({
                    ...s,
                    syncInterval: parseInt(e.target.value) || 0,
                  }))
                }
                className="w-16 noir-input p-2! text-center"
              />
              <span className="text-xs text-fg-subtle font-medium">min</span>
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="flex items-center gap-2 px-1 noir-label">
            <Bell className="w-3.5 h-3.5" /> Alerts
          </h2>
          <div className="noir-glass rounded-2xl p-5 flex items-center justify-between">
            <div className="pr-4">
              <div className="text-sm font-medium text-fg-secondary">
                Simple Alarm
              </div>
              <p className="text-xs text-fg-subtle mt-1">
                One-time notification.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="relative">
                <Clock className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-fg-subtle" />
                <input
                  type="time"
                  value={appSettings.alarmTime || ''}
                  onChange={(e) => updateAlarm(e.target.value)}
                  className="bg-inset border border-line rounded-lg py-2 pl-8 pr-3 text-fg text-sm focus:border-neon focus:outline-none"
                />
              </div>
              {appSettings.alarmTime && (
                <button
                  onClick={() => updateAlarm('')}
                  className="p-2 text-fg-subtle hover:text-status-danger transition-colors"
                >
                  <Zap className="w-4 h-4 fill-current" />
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <h2 className="flex items-center gap-2 px-1 noir-label">
            <Info className="w-3.5 h-3.5" /> About
          </h2>
          <div className="noir-glass rounded-2xl p-5 flex items-center justify-between">
            <div className="text-sm font-medium text-fg-secondary">Version</div>
            <span className="text-sm font-mono text-fg-muted">
              {packageJson.version}
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
