'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Clock,
  CloudOff,
  Loader2,
  Mic,
  Plus,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  WifiOff,
  Zap,
} from 'lucide-react';
import type { SparkItem } from '@/types';
import AuthTab from '@/components/tabs/AuthTab';
import { useToast } from '@/components/ui/Toast';
import { ATLAS_UNAUTHORIZED_EVENT, atlasFetch } from '@atlas/shared/api';
import { formatTimeFromIso } from '@atlas/shared/date';
import {
  mergeVoiceTranscript,
  useVoiceRecognition,
} from '@atlas/shared/hooks/useVoiceRecognition';
import { useSparkOfflineQueue } from '@/hooks/useSparkOfflineQueue';
import { getNowDateAndTime, toLocalIsoWithOffset } from '@/utils/spark';
import {
  SPARK_SESSION_TIMEOUT_MS,
  getHadSparkSession,
  isRetryableSparkHttpStatus,
  setHadSparkSession,
  type QueuedSpark,
  type SyncedSparkResult,
} from '@/utils/sparkQueue';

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
  const voiceBaseContentRef = useRef('');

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

  // セッション確認（オフライン／通信不安定時は前回の認証済みヒントでローカル記録を許可）
  useEffect(() => {
    let active = true;
    const verifySession = async () => {
      const hadSession = getHadSparkSession();

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (active) {
          setIsAuthenticated(hadSession);
          setIsAuthChecking(false);
        }
        return;
      }

      const controller = new AbortController();
      const timer = window.setTimeout(
        () => controller.abort(),
        SPARK_SESSION_TIMEOUT_MS,
      );

      try {
        const res = await fetch('/api/auth/session', {
          method: 'GET',
          credentials: 'same-origin',
          signal: controller.signal,
        });
        if (!active) return;

        if (res.ok) {
          const data = (await res.json()) as { authenticated?: boolean };
          const authenticated = Boolean(data.authenticated);
          setHadSparkSession(authenticated);
          setIsAuthenticated(authenticated);
        } else if (res.status === 401 || res.status === 403) {
          setHadSparkSession(false);
          setIsAuthenticated(false);
        } else if (isRetryableSparkHttpStatus(res.status)) {
          setIsAuthenticated(hadSession);
        } else {
          setIsAuthenticated(false);
        }
      } catch {
        if (active) {
          setIsAuthenticated(hadSession);
        }
      } finally {
        window.clearTimeout(timer);
        if (active) setIsAuthChecking(false);
      }
    };
    void verifySession();

    const handleUnauthorized = () => {
      setHadSparkSession(false);
      setIsAuthenticated(false);
    };
    window.addEventListener(ATLAS_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => {
      active = false;
      window.removeEventListener(ATLAS_UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, []);

  const handleQueueSynced = useCallback(
    (synced: SyncedSparkResult[]) => {
      if (synced.length === 0) return;
      setSavedSparks((prev) => {
        const existingIds = new Set(prev.map((entry) => entry.id));
        const additions: SavedSparkEntry[] = [];
        for (let i = synced.length - 1; i >= 0; i--) {
          const { created, queued } = synced[i];
          const entryId = created?.id ?? `synced-${queued.localId}`;
          if (existingIds.has(entryId)) continue;
          existingIds.add(entryId);
          additions.push({
            id: entryId,
            content: created?.content ?? queued.content,
            recorded_at: created?.recorded_at ?? queued.recorded_at,
            target_date: created?.target_date ?? queued.target_date,
            persistedId: created?.id ?? null,
          });
        }
        return [...additions, ...prev].slice(0, 10);
      });
      addToast(
        synced.length === 1
          ? 'キャッシュしていたSparkを送信しました'
          : `キャッシュしていたSpark ${synced.length}件を送信しました`,
      );
    },
    [addToast],
  );

  const {
    queuedSparks,
    isOnline,
    isFlushing,
    submitSpark,
    flushQueue,
    removeQueued,
  } = useSparkOfflineQueue({
    enabled: isAuthenticated && !isAuthChecking,
    onSynced: handleQueueSynced,
  });

  const {
    isSupported: isVoiceSupported,
    isListening,
    startListening,
    stopListening,
  } = useVoiceRecognition({
    onTranscriptChange: ({ transcript }) => {
      setContent(mergeVoiceTranscript(voiceBaseContentRef.current, transcript));
    },
    onError: (message) => {
      addToast(message, 'alert');
    },
  });

  const handleToggleVoice = useCallback(() => {
    if (isListening) {
      stopListening();
      return;
    }
    voiceBaseContentRef.current = contentRef.current;
    startListening();
  }, [isListening, startListening, stopListening]);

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
    if (isListening) {
      stopListening();
    }

    const trimmed = content.trim();
    if (!trimmed || isSubmitting) return;

    const current = isTimeManuallyEdited
      ? { date: date || getNowDateAndTime().date, time: time || '00:00' }
      : getNowDateAndTime();

    const recordedAt = toLocalIsoWithOffset(current.date, current.time);

    setIsSubmitting(true);
    try {
      const result = await submitSpark({
        content: trimmed,
        recorded_at: recordedAt,
        target_date: current.date,
      });

      if (result.status === 'sent') {
        const created: SparkItem | null = result.spark;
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
        return;
      }

      if (result.status === 'queued') {
        setContent('');
        syncToNow();
        addToast(
          result.reason === 'offline'
            ? 'オフラインのためローカルに保存しました（復帰時に自動送信）'
            : '電波が不安定なためローカルに保存しました（復帰時に自動送信）',
        );
        window.setTimeout(() => {
          textareaRef.current?.focus();
        }, 0);
        return;
      }

      if (result.status === 'unauthorized') {
        setContent('');
        syncToNow();
        addToast('ローカルに保存しました。再ログイン後に自動送信されます');
        return;
      }

      addToast(result.message, 'alert');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualFlush = async () => {
    if (isFlushing) return;
    if (!isOnline) {
      addToast('オフラインのため再送信できません', 'alert');
      return;
    }
    const result = await flushQueue();
    if (result.synced.length === 0 && result.lastError && !result.unauthorized) {
      addToast(`再送信に失敗しました: ${result.lastError}`, 'alert');
    }
  };

  const handleRemoveQueued = (entry: QueuedSpark) => {
    removeQueued(entry.localId);
    addToast('ローカルキャッシュから削除しました');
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
    return (
      <AuthTab
        onLogin={() => {
          setHadSparkSession(true);
          setIsAuthenticated(true);
        }}
      />
    );
  }

  const displayQueuedSparks = [...queuedSparks].reverse();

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
              <div className="flex items-center gap-2">
                <h1 className="truncate text-lg font-bold tracking-tight text-gray-900">
                  Spark
                </h1>
                {!isOnline && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    <WifiOff className="h-3 w-3" />
                    オフライン
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] font-medium text-gray-400">
                {isOnline
                  ? 'Quick Capture'
                  : 'ローカルキャッシュモード（復帰時に自動送信）'}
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
          <div className="space-y-2">
            <textarea
              ref={textareaRef}
              autoFocus
              rows={5}
              value={content}
              onChange={(e) => {
                if (isListening) {
                  stopListening();
                }
                setContent(e.target.value);
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder={
                isListening
                  ? '聞き取り中... 話しかけてください'
                  : '思いつきやメモをすぐ入力...'
              }
              aria-label="Sparkの内容"
              className={`trails-input min-h-[140px] resize-y text-base leading-relaxed sm:text-sm ${
                isListening
                  ? 'border-red-300 bg-red-50/30 focus:border-red-400'
                  : ''
              }`}
            />

            {isListening && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                <span className="flex items-center gap-2">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                  音声認識中… 話しかけてください
                </span>
                <button
                  type="button"
                  onClick={stopListening}
                  className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-red-600 shadow-2xs transition-colors hover:bg-red-100"
                >
                  停止
                </button>
              </div>
            )}
          </div>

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

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleVoice}
              disabled={isSubmitting}
              aria-label={isListening ? '音声入力を停止' : '音声入力を開始'}
              aria-pressed={isListening}
              title={
                isListening
                  ? '音声入力を停止'
                  : isVoiceSupported
                    ? '音声入力'
                    : 'このブラウザは音声認識に対応していません'
              }
              className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-sm font-bold transition-all disabled:opacity-50 ${
                isListening
                  ? 'bg-red-500 text-white shadow-xs ring-4 ring-red-100 hover:bg-red-600'
                  : isVoiceSupported
                    ? 'border border-gray-200 bg-white text-gray-700 shadow-2xs hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700'
                    : 'border border-gray-200 bg-gray-50 text-gray-400'
              }`}
            >
              {isListening ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  <span>停止</span>
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  <span>音声</span>
                </>
              )}
            </button>

            <button
              type="submit"
              disabled={!content.trim() || isSubmitting}
              className="trails-btn-primary flex-1 py-3 text-sm shadow-xs"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : !isOnline ? (
                <CloudOff className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {isSubmitting
                ? '送信中...'
                : !isOnline
                  ? 'ローカルに保存'
                  : 'Sparkを追加'}
            </button>
          </div>

          <p className="hidden text-center text-[11px] text-gray-400 sm:block">
            Cmd / Ctrl + Enter ですぐ追加できます
          </p>
        </form>

        {/* 未送信のローカルキャッシュ（電波が悪い・オフライン時に保存されたSpark） */}
        {displayQueuedSparks.length > 0 && (
          <section className="mt-5 space-y-2">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="trails-section-label flex items-center gap-1.5 text-amber-700">
                <CloudOff className="h-3.5 w-3.5 text-amber-500" />
                未送信キャッシュ ({displayQueuedSparks.length})
              </h2>

              <button
                type="button"
                disabled={!isOnline || isFlushing}
                onClick={() => void handleManualFlush()}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 transition-colors hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isFlushing ? 'animate-spin' : ''}`}
                />
                {isFlushing ? '再送信中...' : '今すぐ再送信'}
              </button>
            </div>

            <div className="overflow-hidden rounded-3xl border border-amber-200/80 bg-amber-50/40 shadow-sm divide-y divide-amber-100">
              {displayQueuedSparks.map((entry) => {
                const timeLabel = formatTimeFromIso(entry.recorded_at);
                return (
                  <article
                    key={entry.localId}
                    className="flex items-start gap-2.5 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-amber-700/80">
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100/80 px-1.5 py-0.5 font-mono font-semibold text-amber-800">
                          <Clock className="h-3 w-3 text-amber-600" />
                          {timeLabel || '--:--'}
                        </span>
                        <span>{entry.target_date}</span>
                        <span className="rounded-md bg-amber-200/70 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                          送信待ち
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-800">
                        {entry.content}
                      </p>
                      {entry.lastError && (
                        <p className="mt-1 text-[11px] text-amber-700/80">
                          {entry.lastError}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={isFlushing}
                      onClick={() => handleRemoveQueued(entry)}
                      aria-label="キャッシュから削除"
                      title="キャッシュから削除"
                      className="mt-0.5 shrink-0 rounded-lg p-1.5 text-amber-600/70 transition-colors hover:bg-red-50 hover:text-red-500 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}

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
