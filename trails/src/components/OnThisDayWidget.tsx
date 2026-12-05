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
  const isPhotoOnly =
    !activeEntry.diary &&
    activeEntry.pieces.length === 0 &&
    activeEntry.photoCount > 0;

  const handleOpenEmptyDiary = (date: string) => {
    onDiaryClick({
      date,
      rate: null,
      content: '',
      flag: false,
      piece_ids: [],
    });
  };

  return (
    <section
      aria-label="On This Day"
      className="mb-6 bg-white rounded-3xl shadow-sm border border-gray-100 p-5 md:p-6 space-y-4"
    >
      {/* ヘッダー */}
      <div className="flex flex-wrap items-center justify-between gap-3">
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

        {/* 選択年の写真枚数バッジ（クリック時のみ Immich から写真取得） */}
        {activeEntry.photoCount > 0 && (
          <button
            type="button"
            onClick={() => onOpenDailyPhoto(activeEntry.date)}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 transition-colors shrink-0"
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {activeEntry.photoCount.toLocaleString()}枚
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-emerald-500" />
          </button>
        )}
      </div>

      {/* 年タブ切り替え（複数年）または単年ラベル */}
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
          <span className="text-xs font-medium text-gray-400">
            {formatJaDateWithWeekday(activeEntry.date)}
          </span>
        </div>
      )}

      {/* 選択年のコンテンツ */}
      <div className="space-y-3">
        {entries.length > 1 && (
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="text-xs font-semibold text-gray-400">
              {formatJaDateWithWeekday(activeEntry.date)}
            </span>
            {!activeEntry.diary && !isPhotoOnly && (
              <button
                type="button"
                onClick={() => handleOpenEmptyDiary(activeEntry.date)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-400 hover:text-primary-600 transition-colors"
              >
                <PenLine className="w-3 h-3" />
                <span>日記を書く</span>
              </button>
            )}
          </div>
        )}

        {/* Diary ブロック */}
        {activeEntry.diary && (
          <button
            type="button"
            onClick={() => onDiaryClick(activeEntry.diary!)}
            className="w-full text-left rounded-2xl border border-gray-100 bg-gray-50/70 p-4 hover:border-primary-200 hover:bg-primary-50/30 transition-all space-y-2 group"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Notebook className="w-3.5 h-3.5 text-amber-500" />
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  Diary
                </span>
                {activeEntry.diary.rate !== null && (
                  <span className="text-xs font-bold text-amber-500">
                    {'★'.repeat(activeEntry.diary.rate)}
                  </span>
                )}
                {activeEntry.diary.flag && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 border border-rose-200 px-1.5 py-0.5 text-[10px] font-bold text-rose-600">
                    <Flag className="w-2.5 h-2.5 fill-rose-500 text-rose-500" />
                    Flagged
                  </span>
                )}
              </div>
              <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-primary-500 group-hover:translate-x-0.5 transition-all shrink-0" />
            </div>
            <p className="text-xs md:text-sm text-gray-700 line-clamp-3 whitespace-pre-wrap leading-relaxed">
              {activeEntry.diary.content.trim() || '（テキストなし）'}
            </p>
          </button>
        )}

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

        {/* 写真のみの年 */}
        {isPhotoOnly && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-gray-100 bg-gray-50/70 p-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Camera className="w-4 h-4" />
              </div>
              <p className="text-xs md:text-sm font-medium text-gray-700">
                この日は{' '}
                <span className="font-bold text-gray-900 tabular-nums">
                  {activeEntry.photoCount.toLocaleString()}枚
                </span>{' '}
                の写真を撮影しました
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onOpenDailyPhoto(activeEntry.date)}
                className="trails-btn-primary px-3.5 py-2 text-xs"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>写真を見る</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenEmptyDiary(activeEntry.date)}
                className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
              >
                <PenLine className="w-3.5 h-3.5" />
                <span>日記を書く</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
