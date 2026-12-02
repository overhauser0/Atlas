'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Clock,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react';
import type { SparkItem } from '@/types';
import AuthTab from '@/components/tabs/AuthTab';
import { useToast } from '@/components/ui/Toast';
import { ATLAS_UNAUTHORIZED_EVENT, atlasFetch } from '@atlas/shared/api';
import { formatTimeFromIso } from '@atlas/shared/date';
import { getNowDateAndTime, toLocalIsoWithOffset } from '@/utils/spark';

interface SavedSparkEntry {
  id: string;
  content: string;
  recorded_at: string;
  target_date: string;
  persistedId: string | null;
}

export default function QuickSparkView() {
  const { addToast } = useToast();

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAuthChecking, setIsAuthChecking] = useState(true);

  const [content, setContent] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [isTimeManuallyEdited, setIsTimeManuallyEdited] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [savedSparks, setSavedSparks] = useState<SavedSparkEntry[]>([]);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const contentRef = useRef(content);
  const isTimeManuallyEditedRef = useRef(isTimeManuallyEdited);

  useEffect(() => {
    contentRef.current = content;
  }, [content]);

  useEffect(() => {
    isTimeManuallyEditedRef.current = isTimeManuallyEdited;
  }, [isTimeManuallyEdited]);

  const syncToNow = useCallback(() => {
    const now = getNowDateAndTime();
    setDate(now.date);
    setTime(now.time);
    setIsTimeManuallyEdited(false);
  }, []);

  // 初期時刻をクライアント側で設定（SSRとのタイムゾーン差分によるハイドレーション不一致を防止）
  useEffect(() => {
    syncToNow();
  }, [syncToNow]);

  // セッション確認と401ハンドリング
  useEffect(() => {
    let active = true;
    const verifySession = async () => {
      try {
        const res = await fetch('/api/auth/session', {
          method: 'GET',
          credentials: 'same-origin',
        });
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as { authenticated?: boolean };
          setIsAuthenticated(Boolean(data.authenticated));
        } else {
          setIsAuthenticated(false);
        }
      } catch {
        if (active) setIsAuthenticated(false);
      } finally {
        if (active) setIsAuthChecking(false);
      }
    };
    void verifySession();

    const handleUnauthorized = () => {
      setIsAuthenticated(false);
    };
    window.addEventListener(ATLAS_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => {
      active = false;
      window.removeEventListener(ATLAS_UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, []);

  // 認証完了時にテキストエリアへフォーカス
  useEffect(() => {
    if (!isAuthenticated || isAuthChecking) return;
    textareaRef.current?.focus();
  }, [isAuthenticated, isAuthChecking]);

  // PWAがバックグラウンドから復帰したとき、未入力かつ日時未変更なら現在時刻へ自動更新
  useEffect(() => {
    if (!isAuthenticated) return;
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (!isTimeManuallyEditedRef.current && !contentRef.current.trim()) {
        syncToNow();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAuthenticated, syncToNow]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = content.trim();
    if (!trimmed || isSubmitting) return;

    const current = isTimeManuallyEdited
      ? { date: date || getNowDateAndTime().date, time: time || '00:00' }
      : getNowDateAndTime();

    const recordedAt = toLocalIsoWithOffset(current.date, current.time);

    setIsSubmitting(true);
    try {
      const res = await atlasFetch('/sparks', {
        method: 'POST',
        body: JSON.stringify({
          content: trimmed,
          recorded_at: recordedAt,
          target_date: current.date,
        }),
      });
      if (!res.ok) {
        const errorBody = await res.json().catch(() => null);
        throw new Error(
          errorBody?.message || `Sparkの追加に失敗しました (${res.status})`,
        );
      }

      const json = (await res.json().catch(() => null)) as {
        data?: SparkItem | null;
      } | null;
      const created = json?.data ?? null;

      setSavedSparks((prev) => [
        {
          id: created?.id ?? `local-${Date.now()}`,
          content: created?.content ?? trimmed,
          recorded_at: created?.recorded_at ?? recordedAt,
          target_date: created?.target_date ?? current.date,
          persistedId: created?.id ?? null,
        },
        ...prev.slice(0, 9),
      ]);

      setContent('');
      syncToNow();
      addToast('Sparkを追加しました');
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 0);
    } catch (submitError) {
      console.error('Failed to create spark:', submitError);
      addToast(
        submitError instanceof Error
          ? submitError.message
          : 'Sparkの追加に失敗しました',
        'alert',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteSaved = async (entry: SavedSparkEntry) => {
    if (!entry.persistedId || deletingIds.has(entry.id)) return;
    setDeletingIds((prev) => new Set(prev).add(entry.id));
    try {
      const res = await atlasFetch(`/sparks/${entry.persistedId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const errorBody = await res.json().catch(() => null);
        throw new Error(
          errorBody?.message || `Sparkの削除に失敗しました (${res.status})`,
        );
      }
      setSavedSparks((prev) => prev.filter((item) => item.id !== entry.id));
      addToast('Sparkを取り消しました');
    } catch (deleteError) {
      console.error('Failed to delete spark:', deleteError);
      addToast(
        deleteError instanceof Error
          ? deleteError.message
          : 'Sparkの削除に失敗しました',
        'alert',
      );
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(entry.id);
        return next;
      });
    }
  };

  if (isAuthChecking) {
    return <div className="min-h-dvh bg-gray-100" />;
  }

  if (!isAuthenticated) {
    return <AuthTab onLogin={() => setIsAuthenticated(true)} />;
  }

  return (
    <div className="flex min-h-dvh flex-col bg-gray-100">
      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pt-5 pb-8 sm:px-6 sm:pt-8">
        {/* コンパクトヘッダー */}
        <header className="mb-4 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary-500 text-white shadow-sm">
              <Zap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold tracking-tight text-gray-900">
                Spark
              </h1>
              <p className="truncate text-[11px] font-medium text-gray-400">
                Quick Capture
              </p>
            </div>
          </div>

          <a
            href="/?tab=Sparks"
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-600 shadow-xs transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700"
          >
            Trailsで開く
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </header>

        {/* メイン入力フォーム */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="trails-card flex flex-col gap-3.5 p-4 sm:p-5"
        >
          <textarea
            ref={textareaRef}
            autoFocus
            rows={5}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder="思いつきやメモをすぐ入力..."
            aria-label="Sparkの内容"
            className="trails-input min-h-[140px] resize-y text-base leading-relaxed sm:text-sm"
          />

          <div className="flex items-center gap-2">
            <div className="grid flex-1 grid-cols-2 gap-2">
              <input
                type="date"
                aria-label="日付"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setIsTimeManuallyEdited(true);
                }}
                className="trails-input py-2 text-xs"
              />
              <input
                type="time"
                aria-label="時刻"
                value={time}
                onChange={(e) => {
                  setTime(e.target.value);
                  setIsTimeManuallyEdited(true);
                }}
                className="trails-input py-2 text-xs"
              />
            </div>

            {isTimeManuallyEdited && (
              <button
                type="button"
                onClick={syncToNow}
                title="現在時刻に戻す"
                aria-label="現在時刻に戻す"
                className="trails-nav-icon-btn shrink-0"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={!content.trim() || isSubmitting}
            className="trails-btn-primary w-full py-3 text-sm shadow-xs"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {isSubmitting ? '送信中...' : 'Sparkを追加'}
          </button>

          <p className="hidden text-center text-[11px] text-gray-400 sm:block">
            Cmd / Ctrl + Enter ですぐ追加できます
          </p>
        </form>

        {/* この画面で追加した直近のSpark（初回GETなし・ローカル保持のみ） */}
        {savedSparks.length > 0 && (
          <section className="mt-5 space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="trails-section-label flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-primary-500" />
                追加済み ({savedSparks.length})
              </h2>
            </div>

            <div className="trails-card divide-y divide-gray-100 overflow-hidden">
              {savedSparks.map((entry) => {
                const timeLabel = formatTimeFromIso(entry.recorded_at);
                const isDeleting = deletingIds.has(entry.id);
                return (
                  <article
                    key={entry.id}
                    className="flex items-start gap-2.5 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-gray-400">
                        <span className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-1.5 py-0.5 font-mono font-semibold text-gray-500">
                          <Clock className="h-3 w-3 text-gray-400" />
                          {timeLabel || '--:--'}
                        </span>
                        <span>{entry.target_date}</span>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-800">
                        {entry.content}
                      </p>
                    </div>

                    {entry.persistedId && (
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => void handleDeleteSaved(entry)}
                        aria-label="追加を取り消す"
                        title="追加を取り消す"
                        className="mt-0.5 shrink-0 rounded-lg p-1.5 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-500 disabled:opacity-50"
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
