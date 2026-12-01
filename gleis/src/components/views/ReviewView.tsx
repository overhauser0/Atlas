'use client';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Edit2, RefreshCw } from 'lucide-react';
import { atlasFetch } from '@atlas/shared/api';
import EditReviewModal from '@/components/modals/EditReviewModal';
import MonthSelector from '@/components/ui/MonthSelector';

const formatYearMonth = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

const formatLocalDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const formatWeekTitle = (weekKey: string): string =>
  weekKey.split('-')[1] ?? weekKey;

const formatWeekDateRange = (startDate: string, endDate: string): string => {
  if (!endDate) return startDate;
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
  const formattedEnd = sameYear ? endDate.slice(5) : endDate;
  return `${startDate} 〜 ${formattedEnd}`;
};

type MonthlyField = 'business' | 'life' | 'summary';

interface MonthlyReview {
  id: string | null;
  yearMonth: string;
  startDate: string;
  business: string;
  life: string;
  summary: string;
  updatedAt: string | null;
}

interface WeeklyReview {
  id: string | null;
  weekKey: string;
  startDate: string;
  endDate: string;
  summary: string;
  updatedAt: string | null;
}

interface ReviewData {
  monthly: MonthlyReview;
  weekly: WeeklyReview[];
}

type EditingTarget =
  | {
      isOpen: false;
    }
  | {
      isOpen: true;
      scope: 'monthly';
      yearMonth: string;
      field: MonthlyField;
      title: string;
      subtitle: string;
      value: string;
    }
  | {
      isOpen: true;
      scope: 'weekly';
      weekKey: string;
      title: string;
      subtitle: string;
      value: string;
    };

interface ReviewViewProps {
  onSyncStart?: () => void;
  onSyncEnd?: () => void;
}

export default function ReviewView({
  onSyncStart,
  onSyncEnd,
}: ReviewViewProps) {
  const [targetDate, setTargetDate] = useState(() => new Date());
  const [data, setData] = useState<ReviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditingTarget>({ isOpen: false });

  const targetYearMonth = useMemo(
    () => formatYearMonth(targetDate),
    [targetDate],
  );

  const todayStr = formatLocalDate(new Date());

  const isCurrentWeek = (startDate: string, endDate: string) =>
    todayStr >= startDate && todayStr <= endDate;

  const fetchReviews = useCallback(
    async (yearMonth: string, options?: { silent?: boolean; signal?: AbortSignal }) => {
      if (!options?.silent) {
        setLoading(true);
      }
      setErrorMessage(null);
      onSyncStart?.();

      try {
        const res = await atlasFetch(`/reviews?month=${yearMonth}`, {
          method: 'GET',
          signal: options?.signal,
        });
        if (!res.ok) {
          throw new Error(`Failed to fetch reviews (${res.status})`);
        }
        const json = (await res.json()) as ReviewData;
        if (!options?.signal?.aborted) {
          setData(json);
        }
      } catch (error) {
        if (options?.signal?.aborted) return;
        console.error('Failed to fetch reviews:', error);
        setErrorMessage('振り返りデータの取得に失敗しました。');
      } finally {
        if (!options?.signal?.aborted) {
          setLoading(false);
        }
        onSyncEnd?.();
      }
    },
    [onSyncStart, onSyncEnd],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchReviews(targetYearMonth, { signal: controller.signal });
    return () => controller.abort();
  }, [targetYearMonth, fetchReviews]);

  useEffect(() => {
    const handleRefreshReviews = () => {
      void fetchReviews(targetYearMonth, { silent: true });
    };
    window.addEventListener('refresh_reviews', handleRefreshReviews);
    return () => {
      window.removeEventListener('refresh_reviews', handleRefreshReviews);
    };
  }, [targetYearMonth, fetchReviews]);

  const handleSave = async (newValue: string) => {
    if (!editing.isOpen) return;

    onSyncStart?.();
    try {
      if (editing.scope === 'monthly') {
        const res = await atlasFetch(`/reviews/monthly/${editing.yearMonth}`, {
          method: 'PATCH',
          body: JSON.stringify({ [editing.field]: newValue }),
        });
        if (!res.ok) {
          throw new Error(`Failed to update monthly review (${res.status})`);
        }
        const json = (await res.json()) as { monthly: MonthlyReview };
        setData((prev) =>
          prev ? { ...prev, monthly: json.monthly } : prev,
        );
      } else {
        const res = await atlasFetch(`/reviews/weekly/${editing.weekKey}`, {
          method: 'PATCH',
          body: JSON.stringify({ summary: newValue }),
        });
        if (!res.ok) {
          throw new Error(`Failed to update weekly review (${res.status})`);
        }
        const json = (await res.json()) as { weekly: WeeklyReview };
        setData((prev) =>
          prev
            ? {
                ...prev,
                weekly: prev.weekly.map((week) =>
                  week.weekKey === json.weekly.weekKey ? json.weekly : week,
                ),
              }
            : prev,
        );
      }
    } finally {
      onSyncEnd?.();
    }
  };

  const monthlyItems: {
    field: MonthlyField;
    label: string;
    modalTitle: string;
    value: string;
    accent?: boolean;
  }[] = data
    ? [
        {
          field: 'business',
          label: 'Business Goal',
          modalTitle: 'Business Goal',
          value: data.monthly.business,
        },
        {
          field: 'life',
          label: 'Life Goal',
          modalTitle: 'Life Goal',
          value: data.monthly.life,
        },
        {
          field: 'summary',
          label: 'Summary',
          modalTitle: 'Monthly Summary',
          value: data.monthly.summary,
          accent: true,
        },
      ]
    : [];

  return (
    <div className="h-full w-full flex flex-col overflow-hidden">
      {/* header */}
      <div className="shrink-0 flex items-center justify-between mb-6 px-2 mx-auto w-full max-w-4xl">
        <MonthSelector currentDate={targetDate} onChange={setTargetDate} />
      </div>

      {/* body */}
      <div className="flex-1 overflow-y-auto noir-scrollbar w-full">
        <div className="p-4 md:p-6 max-w-4xl mx-auto w-full space-y-6">
          {loading ? (
            <div className="p-8 text-center text-gray-500 text-sm">
              Loading...
            </div>
          ) : errorMessage ? (
            <div className="noir-glass rounded-2xl border border-white/10 p-8 text-center space-y-4">
              <p className="text-sm text-red-400">{errorMessage}</p>
              <button
                type="button"
                onClick={() => void fetchReviews(targetYearMonth)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-gray-200 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                再読み込み
              </button>
            </div>
          ) : !data ? (
            <div className="p-8 text-center text-gray-500 text-sm">
              No data found.
            </div>
          ) : (
            <div className="space-y-6">
              {/* Monthly Focus */}
              <section className="noir-glass rounded-2xl border border-white/10 overflow-hidden">
                <div className="px-6 py-4 border-b border-white/10 bg-white/2 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Monthly Focus
                  </h3>
                  <span className="text-[11px] font-mono text-gray-600">
                    {data.monthly.yearMonth}
                  </span>
                </div>
                <div className="divide-y divide-white/5">
                  {monthlyItems.map((item) => (
                    <button
                      key={item.field}
                      type="button"
                      onClick={() =>
                        setEditing({
                          isOpen: true,
                          scope: 'monthly',
                          yearMonth: data.monthly.yearMonth,
                          field: item.field,
                          title: item.modalTitle,
                          subtitle: data.monthly.yearMonth,
                          value: item.value,
                        })
                      }
                      aria-label={`Edit ${item.modalTitle}`}
                      className="w-full text-left p-6 flex gap-4 transition-all group hover:bg-white/3 focus:outline-none focus-visible:bg-white/5 cursor-pointer"
                    >
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <h4
                          className={`text-[10px] font-bold uppercase tracking-wider ${
                            item.accent ? 'text-neon' : 'text-gray-500'
                          }`}
                        >
                          {item.label}
                        </h4>
                        <div className="flex items-start justify-between gap-3">
                          <p
                            className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${
                              item.value
                                ? 'text-gray-200'
                                : 'text-gray-600'
                            }`}
                          >
                            {item.value || '未入力'}
                          </p>
                          <span className="shrink-0 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-visible:opacity-100 transition-opacity text-gray-500 group-hover:text-neon mt-0.5">
                            <Edit2 className="w-4 h-4" />
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              {/* Weekly Log */}
              <section className="noir-glass rounded-2xl border border-white/10 overflow-hidden">
                <div className="px-6 py-4 border-b border-white/10 bg-white/2">
                  <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Weekly Log
                  </h3>
                </div>
                <div className="divide-y divide-white/5">
                  {data.weekly.map((week) => {
                    const current = isCurrentWeek(week.startDate, week.endDate);
                    const dateRange = formatWeekDateRange(
                      week.startDate,
                      week.endDate,
                    );
                    return (
                      <button
                        key={week.weekKey}
                        type="button"
                        onClick={() =>
                          setEditing({
                            isOpen: true,
                            scope: 'weekly',
                            weekKey: week.weekKey,
                            title: 'Weekly Summary',
                            subtitle: `${formatWeekTitle(week.weekKey)} (${dateRange})`,
                            value: week.summary,
                          })
                        }
                        aria-label={`Edit Weekly Summary for ${week.weekKey}`}
                        className={`w-full text-left p-6 flex gap-4 transition-all group focus:outline-none focus-visible:bg-white/5 cursor-pointer ${
                          current
                            ? 'bg-neon/4 border-l-2 border-l-neon hover:bg-neon/8'
                            : 'hover:bg-white/3'
                        }`}
                      >
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-xs font-bold text-neon font-mono">
                              {formatWeekTitle(week.weekKey)}
                            </span>
                            <span className="text-[11px] text-gray-500 font-mono">
                              {dateRange}
                            </span>
                            {current && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded-full border border-neon/40 text-neon bg-neon/10 uppercase tracking-wider">
                                This Week
                              </span>
                            )}
                          </div>
                          <div className="flex items-start justify-between gap-3">
                            <p
                              className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${
                                week.summary
                                  ? 'text-gray-200'
                                  : 'text-gray-600'
                              }`}
                            >
                              {week.summary || '未入力'}
                            </p>
                            <span className="shrink-0 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-visible:opacity-100 transition-opacity text-gray-500 group-hover:text-neon mt-0.5">
                              <Edit2 className="w-4 h-4" />
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>

      <EditReviewModal
        isOpen={editing.isOpen}
        onClose={() => setEditing({ isOpen: false })}
        title={editing.isOpen ? editing.title : ''}
        subtitle={editing.isOpen ? editing.subtitle : undefined}
        initialValue={editing.isOpen ? editing.value : ''}
        onSave={handleSave}
      />
    </div>
  );
}
