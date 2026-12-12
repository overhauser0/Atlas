// gleis/src/components/panels/ActionPanel.tsx

'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  Bell,
  X,
  Sun,
  Moon,
  RefreshCw,
  QrCode,
  Mic,
  Zap,
  AlertTriangle,
  Clock,
  CalendarDays,
  Activity,
  ServerCrash,
  Check,
  FileStack,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { AppNotification, SettingsTab, Task } from '@/types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  isWakeLockActive: boolean;
  onOpenSetting: (settingsTab: SettingsTab) => void;
  notifications: AppNotification[];
  onOpenVoiceCapture: () => void;
  lastSyncTime: number | null | undefined;
  overdueTasks?: Task[];
  onRescheduleOverdue?: () => Promise<void>;
  onSyncStart: () => void;
  onSyncEnd: () => void;
  onNotionSync: () => void;
  onPaperlessSync: () => Promise<void>;
  onMarkAsRead: (id: string) => void;
  wsStatus?: 'connected' | 'connecting' | 'disconnected';
  connectedDevicesCount?: number;
}

export default function ActionPanel({
  isOpen,
  onClose,
  isWakeLockActive,
  onOpenSetting,
  notifications = [],
  onOpenVoiceCapture,
  lastSyncTime,
  overdueTasks = [],
  onRescheduleOverdue,
  onSyncStart,
  onSyncEnd,
  onNotionSync,
  onPaperlessSync,
  onMarkAsRead,
  wsStatus = 'connecting',
  connectedDevicesCount = 0,
}: Props) {
  const [isRendered, setIsRendered] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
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

  useEffect(() => {
    if (isOpen) {
      setIsRendered(true);
      setTimeout(() => setIsVisible(true), 10);
    } else {
      setIsVisible(false);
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
          {/* システムステータス（Wake Lock & Remote Sync）省略せずに残しています */}
          <div className="grid grid-cols-2 gap-3">
            <div
              className={`p-3 rounded-xl border flex items-center gap-3 transition-colors ${
                isWakeLockActive
                  ? 'bg-amber-500/10 border-amber-500/20'
                  : 'bg-surface-subtle border-line'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  isWakeLockActive
                    ? 'bg-amber-500/20 text-status-warning'
                    : 'bg-surface-subtle text-fg-subtle'
                }`}
              >
                {isWakeLockActive ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-fg-subtle uppercase tracking-wider truncate">
                  Wake Lock
                </p>
                <p
                  className={`text-xs font-bold truncate ${isWakeLockActive ? 'text-status-warning' : 'text-fg-secondary'}`}
                >
                  {isWakeLockActive ? 'Active' : 'Standby'}
                </p>
              </div>
            </div>

            <div
              className={`p-3 rounded-xl border flex items-center gap-3 transition-colors ${
                wsStatus === 'connected'
                  ? 'bg-green-500/10 border-green-500/20'
                  : wsStatus === 'connecting'
                    ? 'bg-yellow-500/10 border-yellow-500/20'
                    : 'bg-red-500/10 border-red-500/20'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  wsStatus === 'connected'
                    ? 'bg-green-500/20 text-status-success'
                    : wsStatus === 'connecting'
                      ? 'bg-yellow-500/20 text-status-warning'
                      : 'bg-red-500/20 text-status-danger'
                }`}
              >
                {wsStatus === 'connected' && <Activity className="w-4 h-4" />}
                {wsStatus === 'connecting' && (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                )}
                {wsStatus === 'disconnected' && (
                  <ServerCrash className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-fg-subtle uppercase tracking-wider truncate">
                  Remote Sync
                </p>
                <p
                  className={`text-xs font-bold truncate ${
                    wsStatus === 'connected'
                      ? 'text-status-success'
                      : wsStatus === 'connecting'
                        ? 'text-status-warning'
                        : 'text-status-danger'
                  }`}
                >
                  {wsStatus === 'connected'
                    ? `${connectedDevicesCount} Devices`
                    : wsStatus === 'connecting'
                      ? 'Connecting...'
                      : 'Offline'}
                </p>
              </div>
            </div>
          </div>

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
                          className="relative flex gap-4 items-center group"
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
                    className="py-2 flex flex-col items-center justify-center text-fg-subtle"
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

          <section>
            <h3 className="text-xs font-bold text-fg-subtle uppercase tracking-widest mb-3 px-1">
              Actions
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <button className="bg-surface-subtle border border-line p-4 rounded-2xl flex flex-col items-center justify-center gap-3 hover:bg-surface-hover transition-all active:scale-95 group">
                <div className="w-12 h-12 bg-surface-hover text-fg-secondary rounded-full flex items-center justify-center group-hover:bg-primary-500 group-hover:text-fg transition-colors">
                  <QrCode className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold text-fg-secondary">Scan QR</span>
              </button>
              <button
                onClick={() => {
                  onClose();
                  onOpenVoiceCapture();
                }}
                className="bg-surface-subtle border border-line p-4 rounded-2xl flex flex-col items-center justify-center gap-3 hover:bg-surface-hover transition-all active:scale-95 group"
              >
                <div className="w-12 h-12 bg-surface-hover text-fg-secondary rounded-full flex items-center justify-center group-hover:bg-primary-500 group-hover:text-fg transition-colors">
                  <Mic className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold text-fg-secondary">
                  Voice Note
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
