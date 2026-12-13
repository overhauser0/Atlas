'use client';
import React from 'react';
import type { AppSettings } from '@/types';
import { clearAlarmPayload, createAlarmFromTime } from '@/utils/alarm';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  appSettings: AppSettings;
  setAppSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
}

export default function QuickAlarmModal({
  isOpen,
  onClose,
  appSettings,
  setAppSettings,
}: Props) {
  if (!isOpen) return null;

  // appSettings から現在の値を取得
  const currentAlarm = appSettings.alarmTime || '';

  const handleUpdate = (time: string) => {
    const nextAlarm = createAlarmFromTime(time);
    setAppSettings((s) => ({
      ...s,
      ...nextAlarm,
    }));
  };

  const handleClear = () => {
    setAppSettings((s) => ({
      ...s,
      ...clearAlarmPayload(),
    }));
    onClose();
  };

  return (
    <>
      {/* 背後をクリックで閉じる（透明なレイヤー） */}
      <div className="fixed inset-0 z-70" onClick={onClose} />

      {/* ポップオーバー本体 */}
      <div className="absolute top-0 right-0 z-80 animate-in fade-in zoom-in-95 duration-200">
        <div className="noir-glass p-2 rounded-xl border border-line-strong shadow-2xl flex items-center gap-2">
          <input
            type="time"
            value={currentAlarm}
            autoFocus
            onChange={(e) => handleUpdate(e.target.value)}
            className="bg-inset border border-line rounded-lg p-2 text-fg text-lg font-mono focus:border-neon focus:outline-none"
          />

          {currentAlarm && (
            <button
              onClick={handleClear}
              className="text-[10px] text-fg-subtle hover:text-status-danger font-bold px-2 tracking-tighter transition-colors"
            >
              CLEAR
            </button>
          )}
        </div>
      </div>
    </>
  );
}
