// gleis/src/components/panels/ActionPanel.tsx

'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  Bell,
  X,
  RefreshCw,
  Zap,
  AlertTriangle,
  Clock,
  CalendarDays,
  Check,
  FileStack,
  RotateCcw,
  Loader2,
  CornerDownRight,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Trash2,
  History,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { AppNotification, SettingsTab, Task } from '@/types';
import type {
  UndoActionLogEntry,
  UndoActionLogKind,
} from '@/utils/undoActionLog';

const DEFAULT_VISIBLE_ACTIONS = 4;

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onOpenSetting: (settingsTab: SettingsTab) => void;
  notifications: AppNotification[];
  lastSyncTime: number | null | undefined;
  overdueTasks?: Task[];
  onRescheduleOverdue?: () => Promise<void>;
  onSyncStart: () => void;
  onSyncEnd: () => void;
  onNotionSync: () => void;
  onPaperlessSync: () => Promise<void>;
  onMarkAsRead: (id: string) => void;
  actionLogs: UndoActionLogEntry[];
  undoingActionIds: Record<string, boolean>;
  onUndoAction: (entryId: string) => Promise<boolean>;
  onClearActionLogs: () => void;
}

export default function ActionPanel({
  isOpen,
  onClose,
  onOpenSetting,
  notifications = [],
  lastSyncTime,
  overdueTasks = [],
  onRescheduleOverdue,
  onSyncStart,
  onSyncEnd,
  onNotionSync,
  onPaperlessSync,
  onMarkAsRead,
  actionLogs = [],
  undoingActionIds = {},
  onUndoAction,
  onClearActionLogs,
}: Props) {
  const [isRendered, setIsRendered] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isActionsExpanded, setIsActionsExpanded] = useState(false);
  const { addToast } = useToast();

  const recentUnreadNotifications = useMemo(() => {
    return [...notifications]
      .filter((n) => !n.is_read)
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      )
      .slice(0, 2);
  }, [notifications]);

  const visibleActionLogs = useMemo(() => {
    if (isActionsExpanded) return actionLogs;
    return actionLogs.slice(0, DEFAULT_VISIBLE_ACTIONS);
  }, [actionLogs, isActionsExpanded]);

  const hiddenActionCount = Math.max(
    0,
    actionLogs.length - DEFAULT_VISIBLE_ACTIONS,
  );

  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
      setTimeout(() => setIsVisible(true), 10);
    } else {
      setIsVisible(false);
      setIsActionsExpanded(false);
      const timer = setTimeout(() => setIsRendered(false), 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleRescheduleClick = async () => {
    if (!onRescheduleOverdue) return;
    onSyncStart();
    onClose();
    try {
      await onRescheduleOverdue();
      addToast(
        `${overdueTasks.length} Overdue tasks have been moved to today.`,
        'info',
      );
    } catch (error) {
      console.error('Failed to reschedule:', error);
      addToast('タスクの移動に失敗しました', 'info');
    } finally {
      onSyncEnd();
    }
  };

  const handleNotionSync = async () => {
    onNotionSync();
    onClose();
  };

  // Paperlessの強制同期ハンドラー
  const handlePaperlessSync = async () => {
    onSyncStart();
    onClose();
    try {
      await onPaperlessSync();
      addToast('Paperless Documents Synced.', 'info');
    } catch (error) {
      console.error('Failed to sync paperless:', error);
      addToast('ドキュメントの同期に失敗しました', 'info');
    } finally {
      onSyncEnd();
    }
  };

  const formatSyncTime = (dateStr?: number | null | undefined) => {
    if (!dateStr) return 'Never synced';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'Unknown';
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'Asia/Tokyo',
    });
  };

  const formatActionTime = (isoStr: string) => {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString('ja-JP', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Tokyo',
    });
  };

  const renderActionIcon = (kind: UndoActionLogKind) => {
    switch (kind) {
      case 'nest':
        return <CornerDownRight className="w-3.5 h-3.5 text-status-violet" />;
      case 'move-date':
        return <CalendarDays className="w-3.5 h-3.5 text-status-info" />;
      case 'status':
        return <ArrowRightLeft className="w-3.5 h-3.5 text-status-warning" />;
      case 'complete':
        return <CheckCircle2 className="w-3.5 h-3.5 text-status-success" />;
    }
  };

  if (!isRendered) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden pointer-events-none">
      <div
        className={`absolute inset-0 bg-backdrop backdrop-blur-sm transition-opacity duration-400 pointer-events-auto ${
          isVisible ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
      />

      <div
        className={`noir-glass border-none! absolute top-0 right-0 h-full w-full max-w-sm flex flex-col transition-transform duration-400 ease-[cubic-bezier(0.32,0.72,0,1)] pointer-events-auto ${
          isVisible ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between p-6 pb-4">
          <div className="flex items-center gap-2 text-fg">
            <Zap className="w-5 h-5 text-primary-500 fill-primary-500" />
            <h2 className="text-xl font-black tracking-tight">
              Control Center
            </h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center bg-surface-subtle hover:bg-surface-hover rounded-full text-fg-muted transition-colors border border-line-subtle"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 pt-2 space-y-6 noir-scrollbar">
          {/* Latest Update (Sync & Unread Notifications) */}
          <section>
            <div className="flex items-center justify-between mb-3 px-1">
              <h3 className="text-xs font-bold text-fg-subtle uppercase tracking-widest">
                Latest Update
              </h3>
            </div>

            <div className="flex flex-col gap-3">
              <div className="bg-surface-subtle border border-line rounded-3xl p-5 shadow-sm flex flex-col gap-4 relative overflow-hidden">
                {/* 1. Notion Sync */}
                <div className="flex items-center justify-between">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <RefreshCw className="w-4 h-4 text-fg-muted" />
                      <span className="text-sm font-bold text-fg-secondary">
                        Notion Sync
                      </span>
                    </div>
                    <p className="text-[10px] text-fg-subtle font-medium pl-6">
                      Last: {formatSyncTime(lastSyncTime)}
                    </p>
                  </div>
                  <button
                    onClick={handleNotionSync}
                    className="bg-surface-subtle hover:bg-surface-hover border border-line text-fg-secondary px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 active:scale-95"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Sync Now</span>
                  </button>
                </div>

                {/* 2. Paperless Sync */}
                <div className="h-px w-full bg-surface-hover" />
                <div className="flex items-center justify-between">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <FileStack className="w-4 h-4 text-fg-muted" />
                      <span className="text-sm font-bold text-fg-secondary">
                        Paperless Sync
                      </span>
                    </div>
                    <p className="text-[10px] text-fg-subtle font-medium pl-6">
                      Sync all documents & tags
                    </p>
                  </div>
                  <button
                    onClick={handlePaperlessSync}
                    className="bg-surface-subtle hover:bg-surface-hover border border-line text-fg-secondary px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 active:scale-95"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Sync Now</span>
                  </button>
                </div>

                {overdueTasks.length > 0 && (
                  <>
                    <div className="h-px w-full bg-surface-hover" />
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-status-warning">
                        <AlertTriangle className="w-4 h-4" />
                        <span className="text-sm font-bold">
                          {overdueTasks.length} Overdue Tasks
                        </span>
                      </div>
                      <button
                        onClick={handleRescheduleClick}
                        className="bg-amber-500/20 text-status-warning hover:bg-amber-500/30 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 active:scale-95"
                      >
                        <CalendarDays className="w-3 h-3" />
                        <span>Move to Today</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* 通知リスト */}
              <div className="bg-surface-subtle border border-line rounded-3xl p-5 shadow-sm relative overflow-hidden flex flex-col gap-4">
                {recentUnreadNotifications.length > 0 ? (
                  <div className="flex flex-col gap-5">
                    {recentUnreadNotifications.map((n) => {
                      const isAlert = n.category === 'ALERT';
                      return (
                        <div
                          key={n.id}
                          className="relative flex gap-4 items-center group cursor-pointer"
                          onClick={() => {
                            onClose();
                            onOpenSetting('notifications');
                          }}
                        >
                          <div
                            className={`absolute -left-5 top-0 w-1 h-full rounded-r-md ${isAlert ? 'bg-red-500' : 'bg-blue-500'}`}
                          />
                          <div
                            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${isAlert ? 'bg-red-500/20 text-status-danger' : 'bg-blue-500/20 text-status-info'}`}
                          >
                            {isAlert ? (
                              <AlertTriangle className="w-5 h-5" />
                            ) : (
                              <Bell className="w-5 h-5" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="text-sm font-bold text-fg mb-1 truncate">
                              {n.title}
                            </h4>
                            <p className="text-xs text-fg-muted leading-relaxed line-clamp-2">
                              {n.content}
                            </p>
                            <div className="flex items-center gap-1.5 text-[10px] font-bold text-fg-faint mt-2">
                              <Clock className="w-3 h-3" />
                              {new Date(n.created_at).toLocaleString('ja-JP', {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 ml-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onMarkAsRead(n.id);
                              }}
                              className="w-8 h-8 flex items-center justify-center rounded-full bg-surface-subtle hover:bg-emerald-500/20 text-fg-muted hover:text-status-success border border-line-subtle transition-colors"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className="py-2 flex flex-col items-center justify-center text-fg-subtle cursor-pointer"
                    onClick={() => {
                      onClose();
                      onOpenSetting('notifications');
                    }}
                  >
                    <Bell className="w-6 h-6 mb-2 opacity-20" />
                    <p className="text-xs font-bold">You're all caught up!</p>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Recent Actions (Undo Action Log) */}
          <section>
            <div className="flex items-center justify-between mb-3 px-1">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-fg-subtle uppercase tracking-widest">
                  Recent Actions
                </h3>
                {actionLogs.length > 0 && (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-surface-hover text-fg-muted">
                    {actionLogs.length}
                  </span>
                )}
              </div>
              {actionLogs.length > 0 && (
                <button
                  type="button"
                  onClick={onClearActionLogs}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-fg-subtle hover:text-status-danger transition-colors"
                  title="操作ログをすべて削除"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div className="bg-surface-subtle border border-line rounded-3xl p-4 shadow-sm flex flex-col gap-2.5">
              {actionLogs.length === 0 ? (
                <div className="py-3 flex flex-col items-center justify-center text-center text-fg-subtle gap-1">
                  <History className="w-5 h-5 mb-1 opacity-25" />
                  <p className="text-xs font-bold">No recent actions</p>
                  <p className="text-[10px] text-fg-faint">
                    D&amp;D やクイック完了の履歴がここに残ります（Cmd/Ctrl + Z でも戻せます）
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-col divide-y divide-line-subtle">
                    {visibleActionLogs.map((entry) => {
                      const isUndoing = Boolean(undoingActionIds[entry.id]);
                      return (
                        <div
                          key={entry.id}
                          className="flex items-center gap-2.5 py-2.5 first:pt-0 last:pb-0"
                        >
                          <div className="w-7 h-7 rounded-xl bg-surface-hover/70 border border-line-subtle flex items-center justify-center shrink-0">
                            {renderActionIcon(entry.kind)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-fg-secondary leading-snug line-clamp-2">
                              {entry.summary}
                            </p>
                            <div className="flex items-center gap-1 text-[10px] font-mono text-fg-faint mt-1">
                              <Clock className="w-2.5 h-2.5" />
                              <span>{formatActionTime(entry.createdAt)}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={isUndoing}
                            onClick={() => void onUndoAction(entry.id)}
                            className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-violet-400/35 bg-violet-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-status-violet transition-colors hover:bg-violet-500/25 hover:text-fg disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
                          >
                            {isUndoing ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RotateCcw className="w-3 h-3" />
                            )}
                            <span>元に戻す</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {hiddenActionCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsActionsExpanded((prev) => !prev)}
                      className="mt-1 w-full flex items-center justify-center gap-1 rounded-xl border border-line-subtle bg-surface-faint hover:bg-surface-hover py-1.5 text-[11px] font-semibold text-fg-muted hover:text-fg transition-colors"
                    >
                      {isActionsExpanded ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5" />
                          <span>折りたたむ</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5" />
                          <span>さらに表示 (+{hiddenActionCount}件)</span>
                        </>
                      )}
                    </button>
                  )}
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
