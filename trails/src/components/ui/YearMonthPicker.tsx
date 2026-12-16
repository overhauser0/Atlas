'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { buildYearOptions, MONTH_LABELS } from '@/utils/yearMonth';

interface YearMonthPickerProps {
  year: number;
  month: number; // 0-indexed (0..11)
  onChange: (year: number, month: number) => void;
  onOpenChange?: (isOpen: boolean) => void;
  todayLabel?: string;
}

export default function YearMonthPicker({
  year,
  month,
  onChange,
  onOpenChange,
  todayLabel = '今月',
}: YearMonthPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [draftYear, setDraftYear] = useState(year);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const now = new Date();
  const todayYear = now.getFullYear();
  const todayMonth = now.getMonth();
  const isCurrentMonth = year === todayYear && month === todayMonth;

  const setOpen = useCallback(
    (nextOpen: boolean) => {
      setIsOpen(nextOpen);
      onOpenChange?.(nextOpen);
    },
    [onOpenChange],
  );

  useEffect(() => {
    setDraftYear(year);
  }, [year]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (target && containerRef.current && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, setOpen]);

  const yearOptions = useMemo(
    () => buildYearOptions(todayYear, year, draftYear),
    [todayYear, year, draftYear],
  );

  const handleToggle = () => {
    if (!isOpen) {
      setDraftYear(year);
    }
    setOpen(!isOpen);
  };

  const handleSelectMonth = (targetYear: number, targetMonth: number) => {
    onChange(targetYear, targetMonth);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleToggle}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label="年月を選択"
        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-semibold tabular-nums transition-colors sm:text-sm ${
          isOpen
            ? 'border-primary-400 bg-primary-50 text-primary-700'
            : 'border-gray-200/80 bg-white text-gray-600 shadow-2xs hover:border-primary-300 hover:bg-primary-50/50 hover:text-primary-700'
        }`}
      >
        <span>
          {year}年{month + 1}月
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-gray-400 transition-transform ${
            isOpen ? 'rotate-180 text-primary-600' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="年月セレクタ"
          className="absolute -left-12 top-full z-40 mt-2 w-68 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-gray-100 bg-white p-3 shadow-xl sm:left-0"
        >
          {/* 年ナビゲーション + ドロップダウン */}
          <div className="mb-3 flex items-center justify-between gap-1.5">
            <button
              type="button"
              aria-label="前の年"
              onClick={() => setDraftYear((current) => current - 1)}
              className="trails-nav-icon-btn shrink-0"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <select
              aria-label="年を選択"
              value={draftYear}
              onChange={(event) => setDraftYear(Number(event.target.value))}
              className="min-w-0 flex-1 cursor-pointer rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-center text-sm font-bold text-gray-900 tabular-nums transition-colors focus:border-primary-400 focus:bg-white focus:outline-none"
            >
              {yearOptions.map((optionYear) => (
                <option key={optionYear} value={optionYear}>
                  {optionYear}年
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-label="次の年"
              onClick={() => setDraftYear((current) => current + 1)}
              className="trails-nav-icon-btn shrink-0"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* 1〜12月グリッド */}
          <div className="grid grid-cols-3 gap-1.5">
            {MONTH_LABELS.map((label, monthIndex) => {
              const isSelected =
                draftYear === year && monthIndex === month;
              const isRealCurrentMonth =
                draftYear === todayYear && monthIndex === todayMonth;

              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectMonth(draftYear, monthIndex)}
                  className={`rounded-xl py-2 text-xs font-bold tabular-nums transition-colors ${
                    isSelected
                      ? 'bg-primary-500 text-white shadow-xs'
                      : isRealCurrentMonth
                        ? 'border border-primary-300 bg-primary-50/70 text-primary-700 hover:bg-primary-100/70'
                        : 'bg-gray-50/80 text-gray-700 hover:bg-primary-50 hover:text-primary-700'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* クイックジャンプ */}
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5">
            <button
              type="button"
              onClick={() => handleSelectMonth(year - 1, month)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              1年前
            </button>

            <button
              type="button"
              disabled={isCurrentMonth}
              onClick={() => handleSelectMonth(todayYear, todayMonth)}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-primary-600 transition-colors hover:bg-primary-50 disabled:cursor-default disabled:text-gray-300 disabled:hover:bg-transparent"
            >
              {todayLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
