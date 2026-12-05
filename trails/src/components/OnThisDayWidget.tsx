'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Camera,
  ChevronRight,
  Flag,
  History,
  Notebook,
  PenLine,
} from 'lucide-react';
import { formatJaDateWithWeekday } from '@atlas/shared/date';
import type { DiaryItem, LifeItem } from '@/types';
import { useOnThisDay } from '@/hooks/useOnThisDay';
import { buildOnThisDayEntries } from '@/utils/onThisDay';
import ListItem from './ui/ListItem';

interface OnThisDayWidgetProps {
  events: LifeItem[];
  onItemClick: (item: LifeItem) => void;
  onDiaryClick: (diary: DiaryItem) => void;
  onOpenDailyPhoto: (date: string) => void;
}

const formatMonthDayLabel = (dateKey: string): string => {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return '';
  return `${Number(parts[1])}月${Number(parts[2])}日`;
};

export default function OnThisDayWidget({
  events,
  onItemClick,
  onDiaryClick,
  onOpenDailyPhoto,
}: OnThisDayWidgetProps) {
  const { todayKey, diaries, dailyCounts } = useOnThisDay();

  const entries = useMemo(
    () =>
      buildOnThisDayEntries({
        targetDate: todayKey,
        diaries,
        events,
        dailyCounts,
      }),
    [todayKey, diaries, events, dailyCounts],
  );

  const [selectedYear, setSelectedYear] = useState<number | null>(null);

  useEffect(() => {
    if (entries.length === 0) {
      setSelectedYear(null);
      return;
    }
    if (!entries.some((entry) => entry.year === selectedYear)) {
      setSelectedYear(entries[0].year);
    }
  }, [entries, selectedYear]);

  if (entries.length === 0) return null;

  const activeEntry =
    entries.find((entry) => entry.year === selectedYear) ?? entries[0];
  const monthDayLabel = formatMonthDayLabel(todayKey);

  const handleOpenDiary = () => {
    onDiaryClick(
      activeEntry.diary ?? {
        date: activeEntry.date,
        rate: null,
        content: '',
        flag: false,
        piece_ids: [],
      },
    );
  };

  return (
    <section
      aria-label="On This Day"
      className="mb-6 bg-white rounded-3xl shadow-sm border border-gray-100 p-5 md:p-6 space-y-3.5"
    >
      {/* ヘッダー */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center shrink-0">
            <History className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest leading-none mb-1">
              On This Day
            </p>
            <h2 className="text-base md:text-lg font-bold text-gray-900 leading-none truncate">
              {monthDayLabel}の記憶
            </h2>
          </div>
        </div>

        <span className="text-xs font-medium text-gray-400 shrink-0">
          {formatJaDateWithWeekday(activeEntry.date, 'short')}
        </span>
      </div>

      {/* 年タブ切り替え（複数年）または単年バッジ */}
      {entries.length > 1 ? (
        <div
          role="tablist"
          aria-label="過去の年を選択"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        >
          {entries.map((entry) => {
            const isSelected = entry.year === activeEntry.year;
            return (
              <button
                key={entry.year}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedYear(entry.year)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-all shrink-0 border ${
                  isSelected
                    ? 'border-primary-200 bg-primary-50 text-primary-700 shadow-2xs'
                    : 'border-gray-100 bg-gray-50 text-gray-500 hover:bg-gray-100 hover:text-gray-700'
                }`}
              >
                <span>{entry.yearsAgo}年前</span>
                <span
                  className={`font-mono text-[11px] ${
                    isSelected ? 'text-primary-500' : 'text-gray-400'
                  }`}
                >
                  {entry.year}
                </span>
                <span className="flex items-center gap-0.5 ml-0.5">
                  {entry.diary && (
                    <span
                      title="日記あり"
                      className="w-1.5 h-1.5 rounded-full bg-amber-400"
                    />
                  )}
                  {entry.pieces.length > 0 && (
                    <span
                      title="イベントあり"
                      className="w-1.5 h-1.5 rounded-full bg-sky-400"
                    />
                  )}
                  {entry.photoCount > 0 && (
                    <span
                      title={`写真 ${entry.photoCount}枚`}
                      className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-primary-200 bg-primary-50 px-2.5 py-1 text-xs font-bold text-primary-700">
            <span>{activeEntry.yearsAgo}年前</span>
            <span className="font-mono text-[11px] text-primary-500">
              {activeEntry.year}
            </span>
          </span>
        </div>
      )}

      {/* 年バッジ直下：Diary Rate & 写真枚数（2カラム） */}
      <div className="grid grid-cols-2 gap-2.5">
        {/* Diary Rate カード（本文は露出せずクリックで DiaryModal を開く） */}
        <button
          type="button"
          onClick={handleOpenDiary}
          className="text-left rounded-2xl border border-gray-100 bg-gray-50/70 px-3.5 py-3 hover:border-primary-200 hover:bg-primary-50/30 transition-all flex flex-col justify-between gap-2 group min-w-0"
        >
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              {activeEntry.diary ? (
                <Notebook className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              ) : (
                <PenLine className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              )}
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest truncate">
                Diary
              </span>
              {activeEntry.diary?.flag && (
                <Flag
                  aria-label="Flagged"
                  className="w-3 h-3 fill-rose-500 text-rose-500 shrink-0"
                />
              )}
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-gray-300 group-hover:text-primary-500 group-hover:translate-x-0.5 transition-all shrink-0" />
          </div>

          <div className="flex items-baseline gap-1.5 min-w-0">
            {activeEntry.diary ? (
              activeEntry.diary.rate !== null ? (
                <>
                  <span className="text-sm leading-none tracking-tight text-amber-500 shrink-0">
                    {'★'.repeat(activeEntry.diary.rate)}
                    {'☆'.repeat(5 - activeEntry.diary.rate)}
                  </span>
                  <span className="text-xs font-bold text-gray-600 tabular-nums">
                    {activeEntry.diary.rate}/5
                  </span>
                </>
              ) : (
                <span className="text-xs font-semibold text-gray-500 truncate">
                  Rate 未設定
                </span>
              )
            ) : (
              <span className="text-xs font-medium text-gray-400 truncate">
                日記を書く
              </span>
            )}
          </div>
        </button>

        {/* 写真枚数カード（クリック時のみ DailyPhotoModal を開いて Immich 取得） */}
        {activeEntry.photoCount > 0 ? (
          <button
            type="button"
            onClick={() => onOpenDailyPhoto(activeEntry.date)}
            className="text-left rounded-2xl border border-emerald-100 bg-emerald-50/50 px-3.5 py-3 hover:border-emerald-200 hover:bg-emerald-50 transition-all flex flex-col justify-between gap-2 group min-w-0"
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <Camera className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-[10px] font-bold text-emerald-700/70 uppercase tracking-widest truncate">
                  Photos
                </span>
              </div>
              <ChevronRight className="w-3.5 h-3.5 text-emerald-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition-all shrink-0" />
            </div>

            <div className="flex items-baseline gap-1">
              <span className="text-base font-black text-gray-900 leading-none tabular-nums">
                {activeEntry.photoCount.toLocaleString()}
              </span>
              <span className="text-xs font-semibold text-gray-500">枚</span>
            </div>
          </button>
        ) : (
          <div className="rounded-2xl border border-gray-100 bg-gray-50/40 px-3.5 py-3 flex flex-col justify-between gap-2 min-w-0">
            <div className="flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-gray-300 shrink-0" />
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest truncate">
                Photos
              </span>
            </div>
            <div className="flex items-baseline gap-1">
              <span className="text-base font-bold text-gray-300 leading-none tabular-nums">
                0
              </span>
              <span className="text-xs font-medium text-gray-300">枚</span>
            </div>
          </div>
        )}
      </div>

      {/* Piece (Event) ブロック */}
      {activeEntry.pieces.length > 0 && (
        <div className="rounded-2xl border border-gray-100 bg-gray-50/50 px-3 py-2.5 space-y-1.5">
          <div className="flex items-center gap-1.5 px-1">
            <Calendar className="w-3.5 h-3.5 text-sky-500" />
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
              Events ({activeEntry.pieces.length})
            </span>
          </div>
          <div className="divide-y divide-gray-100 -mx-1">
            {activeEntry.pieces.map((piece) => (
              <ListItem
                key={piece.id}
                item={piece}
                slim
                onItemClick={() => onItemClick(piece)}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
