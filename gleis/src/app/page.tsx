// src/app/page.tsx

'use client';
import { useEffect, useState, useCallback, useRef, useMemo } from 'react';

// --- Components ---
import AuthView from '@/components/views/AuthView';
import HeaderView from '@/components/views/HeaderView';
import GleisSidebar from '@/components/layout/GleisSidebar';
import DashboardView from '@/components/views/DashboardView';
import {
  DEFAULT_DASHBOARD_WIDGET_ID,
  type DashboardWidgetId,
} from '@/components/views/dashboard/widgets/registry';
import DailyView from '@/components/views/DailyView';
import WeeklyView from '@/components/views/WeeklyView';
import KanbanView from '@/components/views/KanbanView';
import CalendarView from '@/components/views/CalendarView';
import MeetingView from '@/components/views/MeetingView';
import ReviewView from '@/components/views/ReviewView';
import NoteView from '@/components/views/NoteView';
import StatsView from '@/components/views/StatsView';
import DocumentsView from '@/components/views/DocumentsView';
import SettingsView from '@/components/views/SettingsView';
import { ToastProvider, useToast } from '@/components/ui/Toast';
import AlarmHandler from '@/components/AlarmHandler';
import GleisModals, {
  GleisGlobalOverlays,
} from '@/components/layout/GleisModals';
import type { TaskSavePayload } from '@/components/modals/TaskModal';
import LiveActivityPill, {
  LiveActivityItem,
} from '@/components/ui/LiveActivityPill';

// --- Types & Utils & Hooks ---
import type {
  Task,
  TaskStatus,
  ViewType,
  SettingsTab,
  LocalNote,
  SidebarMode,
} from '@/types';
import { isViewType } from '@/types';
import { useAppSettings } from '@/hooks/useAppSettings';
import { useFocusSession, formatFocusTime } from '@/hooks/useFocusSession';
import {
  useWysiwygPipSession,
  type PipReturnPayload,
  type PipTargetType,
} from '@/hooks/useWysiwygPipSession';
import { useWakeLock } from '@/hooks/useWakeLock';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { useIosKeyboardFix } from '@/hooks/useIosKeyboardFix';
import { useTaskSync } from '@/hooks/useTaskSync';
import { useNoteSync } from '@/hooks/useNoteSync';
import { useNotificationSync } from '@/hooks/useNotificationSync';
import { usePaperless } from '@/hooks/usePaperless';
import { useAtlasWebSocket } from '@/hooks/useAtlasWebSocket';
import { useUndoActionLog } from '@/hooks/useUndoActionLog';
import type { OpenPieceModalPayload } from '@atlas/shared/hooks/useAtlasWebSocket';
import { useConfirm } from '@atlas/shared/hooks/useConfirm';
import { parseGleisLink } from '@/utils/scheme';
import { canAssignTaskParent, getPieceDateRangeUpdate } from '@/utils/task';
import type { QuickNotePayload } from '@/utils/dashboard';
import {
  clearAlarmPayload,
  getEffectiveAlarmTarget,
} from '@/utils/alarm';
import {
  formatPaperlessUploadToast,
  partitionPaperlessUploadFiles,
} from '@/utils/paperless';
import { ATLAS_UNAUTHORIZED_EVENT, atlasFetch } from '@atlas/shared/api';
import {
  getCalendarDateKey,
  getDateFullString,
  getDateShortString,
} from '@atlas/shared/date';

function HomeContent() {
  // ============================================================================
  // 1. Primitive States (基本状態)
  // ============================================================================

  // Auth & Settings
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const { appSettings, setAppSettings } = useAppSettings();

  // Global UI & View
  const [currentView, setCurrentView] = useState<ViewType>('dashboard');
  const [dashboardWidgetId, setDashboardWidgetId] = useState<DashboardWidgetId>(
    DEFAULT_DASHBOARD_WIDGET_ID,
  );
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState<Date | null>(null);
  const [selectedNote, setSelectedNote] = useState<LocalNote | null>(null);

  // Data Loading State
  const [activeRequests, setActiveRequests] = useState(0);

  // Modals & Panels
  const [isAgentOpen, setIsAgentOpen] = useState(false);
  const [isAgentSending, setIsAgentSending] = useState(false);
  const [isQuickAlarmOpen, setIsQuickAlarmOpen] = useState(false);
  const [isActionPanelOpen, setIsActionPanelOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [statsTargetDate, setStatsTargetDate] = useState<Date>(new Date());
  const [taskModalConfig, setTaskModalConfig] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    task: Partial<Task> | null;
    initialDetailMode?: boolean;
  }>({ isOpen: false, mode: 'create', task: null });
  const [pipBodySync, setPipBodySync] = useState<{
    pieceId: string;
    body: string;
    saved: boolean;
    version: number;
  } | null>(null);
  const [pipNoteSync, setPipNoteSync] = useState<{
    noteId: string;
    content: string;
    saved: boolean;
    version: number;
  } | null>(null);

  const [projectModalConfig, setProjectModalConfig] = useState<{
    isOpen: boolean;
    parentTask: Partial<Task> | null;
  }>({ isOpen: false, parentTask: null });

  // ============================================================================
  // 2. Custom Hooks (データ・同期・システム操作)
  // ============================================================================

  const { addToast } = useToast();
  const { confirm, confirmProps } = useConfirm();

  const { isWakeLockActive, isWakeLockSupported, requestWakeLock } =
    useWakeLock(isAuthenticated && (appSettings.wakeLockEnabled ?? true));

  const handleNoteError = useCallback(
    (msg: string) => addToast(msg, 'alert'),
    [addToast],
  );
  const { notes, setNotes, areNotesLoading, fetchNotes } =
    useNoteSync(handleNoteError);

  const incrementRequest = useCallback(
    () => setActiveRequests((prev) => prev + 1),
    [],
  );
  const decrementRequest = useCallback(
    () => setActiveRequests((prev) => Math.max(0, prev - 1)),
    [],
  );

  const {
    tasks,
    setTasks,
    completedTasks,
    setCompletedTasks,
    wrapperTasks,
    overdueTasks,
    meetingTasks,
    isTasksLoading,
    lastSyncTime,
    fetchTasks,
    handleNotionSync,
    handleRescheduleOverdue,
    saveTask,
    updateTaskDate,
  } = useTaskSync(
    isAuthenticated,
    incrementRequest,
    decrementRequest,
    appSettings.syncInterval,
  );

  const allTasks = useMemo(() => {
    const taskMap = new Map<string, Task>();
    for (const task of [...tasks, ...completedTasks, ...wrapperTasks]) {
      if (!taskMap.has(task.id)) {
        taskMap.set(task.id, task);
      }
    }
    return Array.from(taskMap.values());
  }, [tasks, completedTasks, wrapperTasks]);

  const handleFocusDurationCommitted = useCallback(() => {
    void fetchTasks(true);
  }, [fetchTasks]);

  const focusSession = useFocusSession(addToast, handleFocusDurationCommitted);

  const allTasksRef = useRef<Task[]>([]);
  allTasksRef.current = allTasks;
  const notesRef = useRef<LocalNote[]>([]);
  notesRef.current = notes;
  const taskModalConfigRef = useRef(taskModalConfig);
  taskModalConfigRef.current = taskModalConfig;

  const handlePipBodySaved = useCallback(
    (savedId: string, savedBody: string, targetType: PipTargetType) => {
      if (targetType === 'note') {
        setNotes((prev) =>
          prev.map((item) =>
            item.id === savedId ? { ...item, content: savedBody } : item,
          ),
        );
        return;
      }
      const updateList = (prev: Task[]) =>
        prev.map((item) =>
          item.id === savedId ? { ...item, body: savedBody } : item,
        );
      setTasks(updateList);
      setCompletedTasks(updateList);
    },
    [setNotes, setTasks, setCompletedTasks],
  );

  const handleReturnFromPip = useCallback(
    ({ pieceId, targetType, body, saved }: PipReturnPayload) => {
      const syncVersion = Date.now();
      if (targetType === 'note') {
        setPipNoteSync({
          noteId: pieceId,
          content: body,
          saved,
          version: syncVersion,
        });
        setNotes((prev) =>
          prev.map((item) =>
            item.id === pieceId ? { ...item, content: body } : item,
          ),
        );
        const targetNote = notesRef.current.find((n) => n.id === pieceId);
        setCurrentView('note');
        if (targetNote) {
          setSelectedNote({ ...targetNote, content: body });
        }
        return;
      }

      setPipBodySync({ pieceId, body, saved, version: syncVersion });

      const currentModal = taskModalConfigRef.current;
      if (currentModal.isOpen && currentModal.task?.id === pieceId) {
        return;
      }

      const targetTask = allTasksRef.current.find((t) => t.id === pieceId);
      setProjectModalConfig({ isOpen: false, parentTask: null });
      setTaskModalConfig({
        isOpen: true,
        mode: 'edit',
        task: targetTask
          ? { ...targetTask, body }
          : { id: pieceId, source: 'LOCAL', body },
        initialDetailMode: true,
      });
    },
    [setNotes],
  );

  const handlePipClosed = useCallback(
    ({
      pieceId,
      targetType,
      body,
    }: {
      pieceId: string;
      targetType: PipTargetType;
      body: string;
    }) => {
      const syncVersion = Date.now();
      if (targetType === 'note') {
        setPipNoteSync({
          noteId: pieceId,
          content: body,
          saved: true,
          version: syncVersion,
        });
        setNotes((prev) =>
          prev.map((item) =>
            item.id === pieceId ? { ...item, content: body } : item,
          ),
        );
        return;
      }
      setPipBodySync({ pieceId, body, saved: true, version: syncVersion });
      const updateList = (prev: Task[]) =>
        prev.map((item) =>
          item.id === pieceId ? { ...item, body } : item,
        );
      setTasks(updateList);
      setCompletedTasks(updateList);
    },
    [setNotes, setTasks, setCompletedTasks],
  );

  const wysiwygPipSession = useWysiwygPipSession({
    addToast,
    onBodySaved: handlePipBodySaved,
    onReturnToDetail: handleReturnFromPip,
    onPipClosed: handlePipClosed,
  });

  useEffect(() => {
    const pipId = wysiwygPipSession.pieceId;
    if (!pipId) return;
    if (wysiwygPipSession.targetType === 'note') {
      const latestNote = notes.find((n) => n.id === pipId);
      if (!latestNote) return;
      wysiwygPipSession.syncTitle(pipId, latestNote.title, 'note');
      return;
    }
    const latest = allTasks.find((t) => t.id === pipId);
    if (!latest) return;
    wysiwygPipSession.syncTitle(pipId, latest.title, 'piece');
  }, [
    allTasks,
    notes,
    wysiwygPipSession.pieceId,
    wysiwygPipSession.targetType,
    wysiwygPipSession.syncTitle,
  ]);

  useEffect(() => {
    const focusTaskId = focusSession.task?.id;
    if (!focusTaskId) return;
    const latest = allTasks.find((t) => t.id === focusTaskId);
    if (!latest) return;
    focusSession.syncTaskDuration(focusTaskId, latest.duration_minutes ?? null);
  }, [allTasks, focusSession.task?.id, focusSession.syncTaskDuration]);

  const {
    actionLogs,
    undoingIds: undoingActionIds,
    recordAction,
    executeUndo,
    undoLatest,
    clearActionLogs,
  } = useUndoActionLog({
    allTasks,
    setTasks,
    setCompletedTasks,
    fetchTasks,
    onSyncStart: incrementRequest,
    onSyncEnd: decrementRequest,
    addToast,
  });

  const subTaskMap = useMemo(() => {
    const map: Record<string, { total: number; done: number }> = {};

    allTasks.forEach((task) => {
      if (task.parent_id) {
        if (!map[task.parent_id]) {
          map[task.parent_id] = { total: 0, done: 0 };
        }

        map[task.parent_id].total += 1;
        if (task.status === 'Done') {
          map[task.parent_id].done += 1;
        }
      }
    });

    return map;
  }, [allTasks]);

  const currentSubTasks = useMemo(() => {
    if (!projectModalConfig.parentTask?.id) return [];
    return allTasks.filter(
      (t) => t.parent_id === projectModalConfig.parentTask!.id,
    );
  }, [allTasks, projectModalConfig.parentTask?.id]);

  const { notifications, markAsRead, fetchNotifications } =
    useNotificationSync(isAuthenticated);

  const {
    documents,
    isLoading: isDocumentsLoading,
    uploadProgress: documentsUploadProgress,
    fetchDocuments,
    syncDocuments,
    getDocumentViewUrl,
    openDocument,
    uploadDocuments,
  } = usePaperless();

  const handleSilentRefreshDocuments = useCallback(() => {
    void fetchDocuments({ silent: true });
  }, [fetchDocuments]);

  const handleUploadDocuments = useCallback(
    async (files: File[]) => {
      const { validFiles, skippedFiles } = partitionPaperlessUploadFiles(files);

      if (validFiles.length === 0) {
        addToast('PDF または画像ファイルのみアップロードできます', 'alert');
        return;
      }

      if (skippedFiles.length > 0) {
        addToast(
          `非対応ファイル ${skippedFiles.length}件 をスキップしました`,
          'alert',
        );
      }

      const result = await uploadDocuments(validFiles);
      if (result === null) {
        addToast('別のアップロードが進行中です', 'alert');
        return;
      }

      const toast = formatPaperlessUploadToast(result);
      if (toast) {
        addToast(toast.message, toast.type, { icon: toast.icon });
      }
    },
    [uploadDocuments, addToast],
  );

  const handleRemoteOpenPieceModal = useCallback(
    (payload: OpenPieceModalPayload) => {
      void (async () => {
        let targetTask: Task | null =
          allTasksRef.current.find((t) => t.id === payload.pieceId) ?? null;

        if (!targetTask) {
          try {
            const res = await atlasFetch(
              `/pieces/${encodeURIComponent(payload.pieceId)}`,
              { method: 'GET' },
            );
            if (res.ok) {
              const json = (await res.json()) as { piece?: Task };
              targetTask = json.piece ?? null;
            }
          } catch (e) {
            console.warn('Failed to fetch remote piece for modal:', e);
          }
        }

        if (!targetTask) {
          addToast('モーダルを開く対象のタスクが見つかりませんでした', 'alert');
          return;
        }

        setProjectModalConfig({ isOpen: false, parentTask: null });
        setTaskModalConfig({ isOpen: true, mode: 'edit', task: targetTask });
        addToast(
          `${payload.fromDeviceName || '別の端末'} からタスクを開きました`,
          'info',
          { icon: 'smartphone' },
        );
      })();
    },
    [addToast],
  );

  const {
    wsStatus,
    connectedDevices,
    ownDeviceId,
    hasExtension,
    otherAppDevices,
    sendOpenUrlOnPc,
    sendOpenPieceModal,
    reconnect: reconnectWs,
  } = useAtlasWebSocket(
    fetchTasks,
    fetchNotifications,
    isAuthenticated,
    handleRemoteOpenPieceModal,
    handleSilentRefreshDocuments,
  );

  // ============================================================================
  // 3. Derived State (派生データ)
  // ============================================================================

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const effectiveAlarmTarget = useMemo(
    () =>
      getEffectiveAlarmTarget(
        {
          alarmTime: appSettings.alarmTime,
          alarmTargetTimestamp: appSettings.alarmTargetTimestamp,
        },
        new Date(),
      ),
    [appSettings.alarmTime, appSettings.alarmTargetTimestamp],
  );

  const handleClearAlarm = useCallback(() => {
    setAppSettings((prev) => ({
      ...prev,
      ...clearAlarmPayload(),
    }));
  }, [setAppSettings]);

  const liveActivities = useMemo<LiveActivityItem[]>(() => {
    const list: LiveActivityItem[] = [];

    // 1. Focus Mode 最小化中（最優先）
    if (focusSession.isMinimized && focusSession.task) {
      list.push({
        id: 'focus-session',
        kind: 'focus',
        tone: 'amber',
        badge: formatFocusTime(focusSession.seconds),
        title: focusSession.task.title || 'Focus Mode',
        subtitle: focusSession.isActive
          ? focusSession.mode === 'pomodoro'
            ? 'ポモドーロ実行中'
            : 'ストップウォッチ計測中'
          : '一時停止中',
        isPulsing: focusSession.isActive,
        inlineAction: {
          ariaLabel: focusSession.isActive ? '一時停止' : '再開',
          icon: focusSession.isActive ? 'pause' : 'play',
          onClick: focusSession.toggleRunning,
        },
        primaryAction: {
          label: 'フルスクリーンで開く',
          icon: 'maximize',
          onClick: focusSession.restoreFocus,
        },
        secondaryAction: {
          label: '終了',
          variant: 'danger',
          onClick: focusSession.endFocus,
        },
      });
    }

    // 2. 最前面ミニウィンドウ (PiP) で Body 編集中
    if (wysiwygPipSession.isOpen && wysiwygPipSession.pieceId) {
      const pipBadge =
        wysiwygPipSession.saveStatus === 'saving'
          ? 'SAVING'
          : wysiwygPipSession.saveStatus === 'error'
            ? 'ERR'
            : wysiwygPipSession.saveStatus === 'dirty'
              ? 'EDIT'
              : 'PiP';
      const pipSubtitle =
        wysiwygPipSession.saveStatus === 'error'
          ? '保存失敗 — 小窓から再試行してください'
          : wysiwygPipSession.saveStatus === 'saving'
            ? '最前面ミニウィンドウ（保存中...）'
            : wysiwygPipSession.saveStatus === 'dirty'
              ? '最前面ミニウィンドウ（未保存の変更あり）'
              : '最前面ミニウィンドウで編集中（保存済み）';

      list.push({
        id: 'wysiwyg-pip-session',
        kind: 'pip',
        tone: wysiwygPipSession.saveStatus === 'error' ? 'red' : 'neon',
        badge: pipBadge,
        title: wysiwygPipSession.title || 'Mini Editor',
        subtitle: pipSubtitle,
        isSpinner: wysiwygPipSession.saveStatus === 'saving',
        isPulsing: wysiwygPipSession.saveStatus === 'dirty',
        primaryAction: {
          label: '詳細モーダルへ戻す',
          icon: 'maximize',
          onClick: () => void wysiwygPipSession.returnToDetail(),
        },
        secondaryAction: {
          label: '閉じる',
          variant: 'danger',
          onClick: () => void wysiwygPipSession.closePip(),
        },
        onDismiss: () => void wysiwygPipSession.closePip(),
      });
    }

    // 3. カウントダウン / QuickAlarm 実行中
    if (effectiveAlarmTarget !== null) {
      list.push({
        id: 'quick-alarm-countdown',
        kind: 'countdown',
        tone: 'red',
        title: appSettings.alarmTime
          ? `Timer (${appSettings.alarmTime})`
          : 'Countdown Timer',
        subtitle: 'QuickAlarm / カウントダウン連動中',
        targetTime: effectiveAlarmTarget,
        isPulsing: true,
        primaryAction: {
          label: 'タイマーを開く',
          onClick: () => {
            setDashboardWidgetId('timer');
            setCurrentView('dashboard');
            setIsMobileMenuOpen(false);
            setProjectModalConfig({ isOpen: false, parentTask: null });
            setTaskModalConfig((prev) => ({ ...prev, isOpen: false }));
          },
        },
        secondaryAction: {
          label: '解除',
          variant: 'danger',
          onClick: handleClearAlarm,
        },
        onDismiss: handleClearAlarm,
      });
    }

    // 2. バックグラウンド処理中（Paperless アップロード / Atlas 同期）
    // Document タブ表示中はオーバーレイと二重表示になるため、他タブ滞在時のみピル表示
    if (documentsUploadProgress && currentView !== 'documents') {
      list.push({
        id: 'paperless-upload',
        kind: 'processing',
        tone: 'neon',
        badge: `${documentsUploadProgress.completed}/${documentsUploadProgress.total}`,
        title: 'Paperless アップロード中',
        subtitle:
          documentsUploadProgress.currentFileName ?? '書類を取り込んでいます',
        progress: {
          current: documentsUploadProgress.completed,
          total: documentsUploadProgress.total,
          label: `${documentsUploadProgress.completed} / ${documentsUploadProgress.total} 件完了`,
        },
        isSpinner: true,
        primaryAction: {
          label: 'Document を開く',
          icon: 'documents',
          onClick: () => {
            setCurrentView('documents');
            setIsMobileMenuOpen(false);
            setProjectModalConfig({ isOpen: false, parentTask: null });
            setTaskModalConfig((prev) => ({ ...prev, isOpen: false }));
          },
        },
      });
    }

    if (activeRequests > 0) {
      list.push({
        id: 'atlas-sync',
        kind: 'processing',
        tone: 'neon',
        badge: 'SYNC',
        title: 'Atlas と同期中...',
        subtitle: `${activeRequests}件の処理を実行中`,
        isSpinner: true,
      });
    }

    // 3. WebSocket 切断アラート
    if (wsStatus === 'disconnected') {
      list.push({
        id: 'ws-offline',
        kind: 'alert',
        tone: 'red',
        badge: 'OFFLINE',
        title: 'Atlas サーバーから切断中',
        subtitle: '自動再接続を待機しています',
        isPulsing: true,
        primaryAction: {
          label: '今すぐ再接続',
          icon: 'refresh',
          onClick: () => {
            reconnectWs();
            addToast('Atlas サーバーへ再接続を試行しています', 'info');
          },
        },
      });
    }

    // 4. WakeLock OFF 復帰（1タップでON）
    if (
      appSettings.wakeLockEnabled &&
      isWakeLockSupported &&
      !isWakeLockActive
    ) {
      list.push({
        id: 'wakelock-off',
        kind: 'wakelock',
        tone: 'amber',
        badge: 'WakeLock OFF',
        title: 'タップで画面常時点灯をON',
        directAction: () => {
          void requestWakeLock().then((ok) => {
            if (ok) {
              addToast('WakeLock をONにしました', 'info', { icon: 'sun' });
            } else {
              addToast('WakeLock の有効化に失敗しました', 'alert');
            }
          });
        },
      });
    }

    return list;
  }, [
    focusSession.isMinimized,
    focusSession.task,
    focusSession.seconds,
    focusSession.isActive,
    focusSession.mode,
    focusSession.toggleRunning,
    focusSession.restoreFocus,
    focusSession.endFocus,
    wysiwygPipSession.isOpen,
    wysiwygPipSession.pieceId,
    wysiwygPipSession.title,
    wysiwygPipSession.saveStatus,
    wysiwygPipSession.returnToDetail,
    wysiwygPipSession.closePip,
    effectiveAlarmTarget,
    appSettings.alarmTime,
    handleClearAlarm,
    documentsUploadProgress,
    currentView,
    activeRequests,
    wsStatus,
    reconnectWs,
    appSettings.wakeLockEnabled,
    isWakeLockSupported,
    isWakeLockActive,
    requestWakeLock,
    addToast,
  ]);

  // ============================================================================
  // 4. Handlers (イベント・UI操作関連)
  // ============================================================================

  const handleViewChange = useCallback((view: ViewType) => {
    if (view === 'settings') setSettingsTab('general');
    setCurrentView(view);
    setIsMobileMenuOpen(false);
    closeProjectModal();
    closeTaskModal();
  }, []);

  const handleOpenSetting = useCallback((tab: SettingsTab) => {
    setSettingsTab(tab);
    setCurrentView('settings');
    setIsMobileMenuOpen(false);
    closeProjectModal();
    closeTaskModal();
  }, []);

  const handleSidebarModeChange = useCallback(
    (mode: SidebarMode) => {
      setAppSettings((prev) => ({ ...prev, sidebarMode: mode }));
      setIsMobileMenuOpen(false);
    },
    [setAppSettings],
  );

  const handleToggleSidebar = useCallback(() => {
    const isMobileViewport =
      typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 639px)').matches;

    if (isMobileViewport || appSettings.sidebarMode === 'drawer') {
      setIsMobileMenuOpen((prev) => !prev);
      return;
    }

    setAppSettings((prev) => ({
      ...prev,
      sidebarMode: prev.sidebarMode === 'full' ? 'compact' : 'full',
    }));
  }, [appSettings.sidebarMode, setAppSettings]);

  const hasFetchedInitial = useRef(false);

  const handleLogout = useCallback(() => {
    void (async () => {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
        });
      } catch (e) {
        console.warn('Logout request failed:', e);
      }
      if ('caches' in window) {
        void caches.delete('api-pieces-cache');
      }
      hasFetchedInitial.current = false;
      setIsAgentOpen(false);
      setIsAuthenticated(false);
    })();
  }, []);

  const closeTaskModal = useCallback(() => {
    setTaskModalConfig((prev) => ({
      ...prev,
      isOpen: false,
      initialDetailMode: false,
    }));
  }, []);
  const closeProjectModal = useCallback(() => {
    setProjectModalConfig({
      isOpen: false,
      parentTask: null,
    });
  }, []);

  const openTaskModal = useCallback((task?: Partial<Task>) => {
    const mode = task?.id ? 'edit' : 'create';
    setTaskModalConfig({
      isOpen: true,
      mode,
      task: task || null,
      initialDetailMode: false,
    });
  }, []);

  const openProjectModal = (task: Partial<Task>) => {
    if (!task) return;
    setProjectModalConfig({
      isOpen: true,
      parentTask: task,
    });
    closeTaskModal();
  };

  const openFocusModal = (task: Partial<Task>) => {
    if (!task) return;
    focusSession.startFocus(task);
  };

  const handleOpenStats = useCallback((date: Date) => {
    setStatsTargetDate(date);
    setIsStatsOpen(true);
  }, []);

  const handleQuickCreateNote = useCallback(
    async (payload: QuickNotePayload): Promise<LocalNote | null> => {
      incrementRequest();
      try {
        const response = await atlasFetch('/notes', {
          method: 'POST',
          body: JSON.stringify({
            title: payload.title,
            content: payload.content,
            url: '',
          }),
        });
        if (!response.ok) {
          throw new Error(`Failed to create note (${response.status})`);
        }
        const createdNote = (await response.json()) as LocalNote;
        await fetchNotes();
        addToast(`「${createdNote.title}」をノートに保存しました`, 'info', {
          label: '開く',
          onClick: () => {
            setSelectedNote(createdNote);
            handleViewChange('note');
          },
        });
        return createdNote;
      } catch (error) {
        console.error('Quick note creation failed:', error);
        addToast('ノートの作成に失敗しました', 'alert');
        return null;
      } finally {
        decrementRequest();
      }
    },
    [
      incrementRequest,
      decrementRequest,
      fetchNotes,
      addToast,
      handleViewChange,
    ],
  );

  const handleQuickCompleteTask = useCallback(
    async (task: Task) => {
      const previousStatus = task.status;
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      setCompletedTasks((prev) =>
        prev.some((t) => t.id === task.id)
          ? prev.map((t) => (t.id === task.id ? { ...t, status: 'Done' } : t))
          : [{ ...task, status: 'Done' }, ...prev],
      );
      incrementRequest();
      try {
        const res = await atlasFetch(`/pieces/${task.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'Done',
            source: task.source,
          }),
        });
        if (!res.ok) {
          throw new Error(`Failed to complete task (${res.status})`);
        }
        const summary = `「${task.title}」を完了しました`;
        const entry = recordAction({
          kind: 'complete',
          taskId: task.id,
          taskTitle: task.title,
          taskSource: task.source,
          summary,
          revertSuccessMessage: `「${task.title}」の完了を元に戻しました`,
          revertErrorMessage: '完了の取り消しに失敗しました',
          revertPatch: { status: previousStatus },
        });
        addToast(summary, 'info', {
          label: '元に戻す',
          onClick: () => void executeUndo(entry.id),
        });
        void fetchTasks(true);
      } catch (err) {
        console.warn('Quick complete failed:', err);
        setCompletedTasks((prev) => prev.filter((t) => t.id !== task.id));
        setTasks((prev) =>
          prev.some((t) => t.id === task.id) ? prev : [task, ...prev],
        );
        addToast('タスクの完了処理に失敗しました', 'alert');
      } finally {
        decrementRequest();
      }
    },
    [
      setTasks,
      setCompletedTasks,
      incrementRequest,
      decrementRequest,
      recordAction,
      executeUndo,
      addToast,
      fetchTasks,
    ],
  );

  const handleNestTask = useCallback(
    async (childId: string, targetParentId: string) => {
      const check = canAssignTaskParent(childId, targetParentId, allTasks);
      if (!check.ok) {
        if (check.reason === 'cycle') {
          addToast('循環参照になるため子タスクに設定できません', 'alert');
        }
        return;
      }

      const childTask = allTasks.find((t) => t.id === childId);
      const targetParent = allTasks.find((t) => t.id === targetParentId);
      if (!childTask || !targetParent) return;

      const previousParentId = childTask.parent_id ?? null;

      setTasks((prev) =>
        prev.map((t) =>
          t.id === childTask.id ? { ...t, parent_id: targetParent.id } : t,
        ),
      );
      incrementRequest();
      try {
        const res = await atlasFetch(`/pieces/${childTask.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            parent_id: targetParent.id,
            source: childTask.source,
          }),
        });
        if (!res.ok) {
          throw new Error(`Failed to assign parent_id (${res.status})`);
        }
        const summary = `「${childTask.title}」を「${targetParent.title}」の子タスクにしました`;
        const entry = recordAction({
          kind: 'nest',
          taskId: childTask.id,
          taskTitle: childTask.title,
          taskSource: childTask.source,
          summary,
          revertSuccessMessage: `「${childTask.title}」の親タスク変更を元に戻しました`,
          revertErrorMessage: '親タスクの復元に失敗しました',
          revertPatch: { parent_id: previousParentId },
        });
        void fetchTasks(true);
        addToast(summary, 'info', {
          label: '元に戻す',
          onClick: () => void executeUndo(entry.id),
        });
      } catch (err) {
        console.warn('Assign parent_id failed:', err);
        setTasks((prev) =>
          prev.map((t) =>
            t.id === childTask.id ? { ...t, parent_id: previousParentId } : t,
          ),
        );
        addToast('子タスクの設定に失敗しました', 'alert');
      } finally {
        decrementRequest();
      }
    },
    [
      allTasks,
      setTasks,
      incrementRequest,
      decrementRequest,
      recordAction,
      executeUndo,
      addToast,
      fetchTasks,
    ],
  );

  const handleMoveTaskDate = useCallback(
    async (taskId: string, targetDateKey: string) => {
      const task = allTasks.find((t) => t.id === taskId);
      if (!task || !targetDateKey) return;
      if (getCalendarDateKey(task.start_date) === targetDateKey) return;

      const previousDates = {
        start_date: task.start_date,
        ...(task.end_date !== undefined ? { end_date: task.end_date } : {}),
      };
      const dateUpdates = getPieceDateRangeUpdate(
        task.start_date,
        task.end_date,
        targetDateKey,
      );

      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, ...dateUpdates } : t)),
      );
      incrementRequest();
      try {
        const res = await atlasFetch(`/pieces/${task.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...dateUpdates,
            source: task.source,
          }),
        });
        if (!res.ok) {
          throw new Error(`Failed to update task date (${res.status})`);
        }
        const summary = `「${task.title}」を ${getDateShortString(targetDateKey)} に移動しました`;
        const entry = recordAction({
          kind: 'move-date',
          taskId: task.id,
          taskTitle: task.title,
          taskSource: task.source,
          summary,
          revertSuccessMessage: `「${task.title}」の日付変更を元に戻しました`,
          revertErrorMessage: '日付の復元に失敗しました',
          revertPatch: previousDates,
        });
        void fetchTasks(true);
        addToast(summary, 'info', {
          label: '元に戻す',
          onClick: () => void executeUndo(entry.id),
        });
      } catch (err) {
        console.warn('Task date move failed:', err);
        setTasks((prev) =>
          prev.map((t) => (t.id === task.id ? { ...t, ...previousDates } : t)),
        );
        addToast('日付の更新に失敗しました', 'alert');
      } finally {
        decrementRequest();
      }
    },
    [
      allTasks,
      setTasks,
      incrementRequest,
      decrementRequest,
      recordAction,
      executeUndo,
      addToast,
      fetchTasks,
    ],
  );

  const handleUpdateTaskStatus = useCallback(
    async (taskId: string, targetStatus: TaskStatus) => {
      const task = allTasks.find((t) => t.id === taskId);
      if (!task || task.status === targetStatus) return;

      const previousStatus = task.status;

      if (targetStatus === 'Done') {
        setTasks((prev) => prev.filter((t) => t.id !== task.id));
        setCompletedTasks((prev) =>
          prev.some((t) => t.id === task.id)
            ? prev.map((t) => (t.id === task.id ? { ...t, status: 'Done' } : t))
            : [{ ...task, status: 'Done' }, ...prev],
        );
      } else {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === task.id ? { ...t, status: targetStatus } : t,
          ),
        );
      }

      incrementRequest();
      try {
        const res = await atlasFetch(`/pieces/${task.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: targetStatus,
            source: task.source,
          }),
        });
        if (!res.ok) {
          throw new Error(`Failed to update task status (${res.status})`);
        }
        const summary =
          targetStatus === 'Done'
            ? `「${task.title}」を完了しました`
            : `「${task.title}」を ${targetStatus} に移動しました`;
        const entry = recordAction({
          kind: targetStatus === 'Done' ? 'complete' : 'status',
          taskId: task.id,
          taskTitle: task.title,
          taskSource: task.source,
          summary,
          revertSuccessMessage:
            targetStatus === 'Done'
              ? `「${task.title}」の完了を元に戻しました`
              : `「${task.title}」のステータス変更を元に戻しました`,
          revertErrorMessage: 'ステータスの復元に失敗しました',
          revertPatch: { status: previousStatus },
        });
        void fetchTasks(true);
        addToast(summary, 'info', {
          label: '元に戻す',
          onClick: () => void executeUndo(entry.id),
        });
      } catch (err) {
        console.warn('Task status update failed:', err);
        if (targetStatus === 'Done') {
          setCompletedTasks((prev) => prev.filter((t) => t.id !== task.id));
          setTasks((prev) =>
            prev.some((t) => t.id === task.id) ? prev : [task, ...prev],
          );
        } else {
          setTasks((prev) =>
            prev.map((t) =>
              t.id === task.id ? { ...t, status: previousStatus } : t,
            ),
          );
        }
        addToast('ステータスの更新に失敗しました', 'alert');
      } finally {
        decrementRequest();
      }
    },
    [
      allTasks,
      setTasks,
      setCompletedTasks,
      incrementRequest,
      decrementRequest,
      recordAction,
      executeUndo,
      addToast,
      fetchTasks,
    ],
  );

  const handleSendToPC = useCallback(
    (url: string) => {
      if (sendOpenUrlOnPc(url)) {
        addToast('PCにURLを送信しました！', 'info', { icon: 'monitor' });
      } else {
        addToast('サーバー（Atlas）との通信が切断されています。', 'alert');
      }
    },
    [sendOpenUrlOnPc, addToast],
  );

  const handleOpenDocumentOnPC = useCallback(
    async (paperlessId: number) => {
      if (!hasExtension) {
        addToast('PC側の拡張機能が接続されていません。', 'alert');
        return false;
      }

      const viewUrl = await getDocumentViewUrl(paperlessId, { absolute: true });
      if (!viewUrl) {
        addToast('ドキュメントの閲覧URL取得に失敗しました。', 'alert');
        return false;
      }

      if (sendOpenUrlOnPc(viewUrl)) {
        addToast('PCでドキュメントを開きました！', 'info', { icon: 'monitor' });
        return true;
      }

      addToast('サーバー（Atlas）との通信が切断されています。', 'alert');
      return false;
    },
    [hasExtension, getDocumentViewUrl, sendOpenUrlOnPc, addToast],
  );

  const handleSendToDevice = useCallback(
    (
      deviceId: string,
      deviceName: string,
      pieceId: string,
      source: 'NOTION' | 'LOCAL',
    ) => {
      if (sendOpenPieceModal(deviceId, pieceId, source)) {
        addToast(`${deviceName} にモーダルを送信しました`, 'info', {
          icon: 'smartphone',
        });
      } else {
        addToast('サーバー（Atlas）との通信が切断されています。', 'alert');
      }
    },
    [sendOpenPieceModal, addToast],
  );
  // 日付チェック付きの保存関数
  const handleSaveTaskWithCheck = async (
    taskId: string | null,
    payload: TaskSavePayload,
  ): Promise<Partial<Task> | null> => {
    try {
      // 1. 親が設定されていて、かつ日付が入力されている場合
      if (payload.parent_id && payload.start_date) {
        const parentTask = allTasks.find((t) => t.id === payload.parent_id);

        // 2. 子タスクの日付が、親タスクの日付より「未来」の場合
        if (
          parentTask &&
          parentTask.start_date &&
          payload.start_date > parentTask.start_date
        ) {
          const shouldUpdateParent = await confirm(
            '親タスク期日調整',
            <>
              子タスクの期日が、親プロジェクト「
              {parentTask.title}」の期日 (
              {getDateFullString(parentTask.start_date)})
              を超えています。
              <br />
              <br />
              親プロジェクトの期日も延長しますか？
            </>,
            '延長する',
            'そのままにする',
          );

          if (shouldUpdateParent) {
            await updateTaskDate(parentTask, payload.start_date);
            addToast('親プロジェクトの期日を延長しました', 'info');
          }
        }
      }
      const response = await saveTask(taskId, payload);
      const data = (await response.json().catch(() => null)) as {
        piece?: Partial<Task>;
      } | null;
      return data?.piece ?? null;
    } catch (e) {
      console.error(e);
      throw e;
    }
  };

  // ============================================================================
  // 5. Effects (ライフサイクル・イベント監視)
  // ============================================================================

  // 初期化・サーバーセッション検証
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
      hasFetchedInitial.current = false;
      setIsAuthenticated(false);
    };
    window.addEventListener(ATLAS_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => {
      active = false;
      window.removeEventListener(ATLAS_UNAUTHORIZED_EVENT, handleUnauthorized);
    };
  }, []);

  // 初回のデータフェッチ処理
  useEffect(() => {
    if (isAuthenticated && !hasFetchedInitial.current) {
      fetchTasks(false);
      fetchNotifications();
      fetchDocuments();
      fetchNotes();
      hasFetchedInitial.current = true;
    }
  }, [isAuthenticated, fetchTasks, fetchNotifications, fetchDocuments, fetchNotes]);

  // 時計と自動同期のタイマー
  useEffect(() => {
    setCurrentTime(new Date());
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isAuthenticated || appSettings.syncInterval <= 0) return;
    const interval = setInterval(
      () => handleNotionSync(false),
      appSettings.syncInterval * 60 * 1000,
    );
    return () => clearInterval(interval);
  }, [isAuthenticated, appSettings.syncInterval, handleNotionSync]);

  // ============================================================================
  // 6. UI Interaction Hooks (キーボードショートカット等)
  // ============================================================================

  useIosKeyboardFix();

  const isBlockingModalOpen =
    taskModalConfig.isOpen ||
    projectModalConfig.isOpen ||
    isCommandPaletteOpen ||
    isAgentOpen ||
    isQuickAlarmOpen ||
    isStatsOpen ||
    focusSession.isOpen ||
    confirmProps.isOpen;

  useKeyboardShortcuts({
    onOpenCommandPalette: () => setIsCommandPaletteOpen((p) => !p),
    onSync: () => handleNotionSync(true),
    onLogout: handleLogout,
    onCreateTask: () => openTaskModal(),
    onOpenActionPanel: () => setIsActionPanelOpen((p) => !p),
    onToggleAgent: () => setIsAgentOpen((p) => !p),
    onToggleSidebar: handleToggleSidebar,
    onUndo: () => {
      if (isBlockingModalOpen) return false;
      return undoLatest();
    },
    onNavigate: handleViewChange,
  });

  const handleGleisLink = (url: string, callback?: Function) => {
    const gleisLink = parseGleisLink(url);

    if (gleisLink) {
      if (gleisLink.type === 'view') {
        if (gleisLink.target === 'notifications') {
          handleOpenSetting('notifications');
        } else if (gleisLink.target === 'aiagent') {
          setIsAgentOpen(true);
        } else if (gleisLink.target === 'home') {
          handleViewChange('daily');
        } else if (isViewType(gleisLink.target)) {
          handleViewChange(gleisLink.target);
        } else {
          console.warn(`無効な画面遷移先です： ${gleisLink.target}`);
        }
      } else if (gleisLink.type === 'action' && gleisLink.target === 'aiagent') {
        setIsAgentOpen(true);
      } else if (gleisLink.type === 'task') {
        const targetTask = allTasks.find((t) => t.id === gleisLink.target);
        if (targetTask) openTaskModal(targetTask);
      } else if (gleisLink.type === 'document') {
        const paperlessId = Number(gleisLink.target);
        if (Number.isSafeInteger(paperlessId) && paperlessId > 0) {
          openDocument(paperlessId);
        } else {
          console.warn(`無効な文書IDです： ${gleisLink.target}`);
        }
      }
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }

    if (callback) callback();

    return gleisLink;
  };

  // ============================================================================
  // 7. Render (UI描画)
  // ============================================================================

  if (isAuthChecking) return <div className="h-full bg-canvas" />;
  if (!isAuthenticated) {
    return (
      <AuthView
        currentTime={currentTime}
        onLogin={() => {
          setCurrentView('dashboard');
          setIsAuthenticated(true);
        }}
      />
    );
  }

  return (
      <div
        id="appwindow"
        className="flex h-full overflow-hidden text-fg-secondary relative bg-canvas"
      >
        <AlarmHandler
          appSettings={appSettings}
          setAppSettings={setAppSettings}
        />
        <GleisGlobalOverlays
          appSettings={appSettings}
          setAppSettings={setAppSettings}
          isAgentOpen={isAgentOpen}
          onCloseAgent={() => setIsAgentOpen(false)}
          onOpenAgent={() => setIsAgentOpen(true)}
          onAgentSendingChange={setIsAgentSending}
          onSyncStart={incrementRequest}
          onSyncEnd={decrementRequest}
          onNoteSaved={fetchNotes}
          isCommandPaletteOpen={isCommandPaletteOpen}
          onCloseCommandPalette={() => setIsCommandPaletteOpen(false)}
          onNavigate={handleViewChange}
          allTasks={allTasks}
          openTaskModal={openTaskModal}
          onNotionSync={() => handleNotionSync(true)}
          documents={documents}
          openDocument={openDocument}
          onOpenDocumentOnPC={hasExtension ? handleOpenDocumentOnPC : undefined}
          onDocumentSync={() => void syncDocuments()}
          onQuickAlarmOpen={() => setIsQuickAlarmOpen(true)}
          onLogout={handleLogout}
          notes={notes}
          onSelectNote={(note) => {
            setSelectedNote(note);
            handleViewChange('note');
            setIsAgentOpen(false);
          }}
        />

        <GleisSidebar
          currentView={currentView}
          sidebarMode={appSettings.sidebarMode}
          isDrawerOpen={isMobileMenuOpen}
          onCloseDrawer={() => setIsMobileMenuOpen(false)}
          onSidebarModeChange={handleSidebarModeChange}
          onViewChange={handleViewChange}
          onLogout={handleLogout}
        />

        {/* --- Main Content Area --- */}
        <div
          className={`flex-1 flex flex-col m-2 md:m-4 min-w-0 min-h-0 ${
            appSettings.sidebarMode === 'drawer' ? '' : 'sm:ml-0'
          }`}
        >
          <HeaderView
            currentTime={currentTime}
            hasNotifications={unreadCount > 0 || overdueTasks.length > 0}
            sidebarMode={appSettings.sidebarMode}
            onOpenSidebar={() => setIsMobileMenuOpen(true)}
            isQuickAlarmOpen={isQuickAlarmOpen}
            setIsQuickAlarmOpen={setIsQuickAlarmOpen}
            setIsActionPanelOpen={setIsActionPanelOpen}
            appSettings={appSettings}
            isSyncing={activeRequests > 0}
            isAgentOpen={isAgentOpen}
            isAgentSending={isAgentSending}
            onToggleAgent={() => setIsAgentOpen((p) => !p)}
            onOpenCommandPalette={() => {
              setIsCommandPaletteOpen(true);
              setIsMobileMenuOpen(false);
            }}
          />

          <main className="relative flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
            {currentView === 'dashboard' && (
              <DashboardView
                tasks={tasks}
                completedTasks={completedTasks}
                wrapperTasks={wrapperTasks}
                overdueTasks={overdueTasks}
                subTaskMap={subTaskMap}
                notes={notes}
                unreadNotificationsCount={unreadCount}
                currentTime={currentTime}
                appSettings={appSettings}
                setAppSettings={setAppSettings}
                activeWidgetId={dashboardWidgetId}
                onChangeWidgetId={setDashboardWidgetId}
                focusSession={focusSession}
                loading={isTasksLoading}
                openTaskModal={(task) => openTaskModal(task)}
                onOpenProjectModal={openProjectModal}
                onStartFocus={openFocusModal}
                onQuickComplete={handleQuickCompleteTask}
                onNestTask={handleNestTask}
                onMoveTaskDate={handleMoveTaskDate}
                onRescheduleOverdue={handleRescheduleOverdue}
                onOpenStats={handleOpenStats}
                onNavigate={handleViewChange}
                onCreateQuickNote={handleQuickCreateNote}
                onNotionSync={() => void handleNotionSync(true)}
              />
            )}
            {currentView === 'daily' && (
              <DailyView
                tasks={tasks}
                completedTasks={completedTasks}
                wrapperTasks={wrapperTasks}
                subTaskMap={subTaskMap}
                openTaskModal={(task) => openTaskModal(task)}
                onNestTask={handleNestTask}
                onOpenStats={() => handleOpenStats(new Date())}
              />
            )}
            {currentView === 'weekly' && (
              <WeeklyView
                appSettings={appSettings}
                tasks={tasks}
                subTaskMap={subTaskMap}
                loading={isTasksLoading}
                openTaskModal={(task) => openTaskModal(task)}
                onNestTask={handleNestTask}
                onMoveTaskDate={handleMoveTaskDate}
              />
            )}
            {currentView === 'kanban' && (
              <KanbanView
                tasks={tasks}
                subTaskMap={subTaskMap}
                loading={isTasksLoading}
                openTaskModal={(task) => openTaskModal(task)}
                onNestTask={handleNestTask}
                onUpdateTaskStatus={handleUpdateTaskStatus}
              />
            )}
            {currentView === 'calendar' && (
              <CalendarView
                appSettings={appSettings}
                setAppSettings={setAppSettings}
                tasks={tasks}
                completedTasks={completedTasks}
                loading={isTasksLoading}
                openTaskModal={(task) => openTaskModal(task)}
                onNestTask={handleNestTask}
                onMoveTaskDate={handleMoveTaskDate}
                onOpenStats={handleOpenStats}
              />
            )}
            {currentView === 'meeting' && (
              <MeetingView
                meetingTasks={meetingTasks}
                openTaskModal={(task) => openTaskModal(task)}
              />
            )}
            {currentView === 'review' && (
              <ReviewView
                onSyncStart={incrementRequest}
                onSyncEnd={decrementRequest}
              />
            )}
            {currentView === 'note' && (
              <NoteView
                notes={notes}
                isLoading={areNotesLoading}
                onRefresh={fetchNotes}
                selectedNote={selectedNote}
                onNoteOpened={() => setSelectedNote(null)}
                onSyncStart={incrementRequest}
                onSyncEnd={decrementRequest}
                confirm={confirm}
                isPipSupported={wysiwygPipSession.isSupported}
                activePipNoteId={
                  wysiwygPipSession.targetType === 'note'
                    ? wysiwygPipSession.pieceId
                    : null
                }
                pipNoteSync={pipNoteSync}
                onOpenNotePip={wysiwygPipSession.openPip}
                onFocusNotePip={wysiwygPipSession.focusPip}
                onReturnFromNotePip={wysiwygPipSession.returnToDetail}
                onCloseNotePip={wysiwygPipSession.closePip}
                onSyncNotePipTitle={(targetNoteId, nextTitle) =>
                  wysiwygPipSession.syncTitle(targetNoteId, nextTitle, 'note')
                }
              />
            )}
            {currentView === 'stats' && (
              <StatsView
                completedTasks={completedTasks}
                tasks={tasks}
                loading={isTasksLoading}
                openTaskModal={(task) => openTaskModal(task)}
                onOpenStats={handleOpenStats}
              />
            )}

            {currentView === 'settings' && (
              <SettingsView
                appSettings={appSettings}
                setAppSettings={setAppSettings}
                wsStatus={wsStatus}
                connectedDevices={connectedDevices}
                ownDeviceId={ownDeviceId}
                activeTab={settingsTab}
                onTabChange={setSettingsTab}
                notifications={notifications}
                onMarkAsRead={markAsRead}
                allTasks={allTasks}
                openTaskModal={openTaskModal}
                handleGleisLink={handleGleisLink}
              />
            )}
            {currentView === 'documents' && (
              <DocumentsView
                documents={documents}
                isLoading={isDocumentsLoading}
                uploadProgress={documentsUploadProgress}
                openDocument={openDocument}
                onOpenDocumentOnPC={
                  hasExtension ? handleOpenDocumentOnPC : undefined
                }
                onUploadDocuments={handleUploadDocuments}
                openTaskModal={openTaskModal}
              />
            )}

            {/* --- Contextual Modals --- */}
            <GleisModals
              appSettings={appSettings}
              setAppSettings={setAppSettings}
              isQuickAlarmOpen={isQuickAlarmOpen}
              onCloseQuickAlarm={() => setIsQuickAlarmOpen(false)}
              isStatsOpen={isStatsOpen}
              onCloseStats={() => setIsStatsOpen(false)}
              statsTargetDate={statsTargetDate}
              completedTasks={completedTasks}
              projectModalConfig={projectModalConfig}
              onCloseProjectModal={closeProjectModal}
              currentSubTasks={currentSubTasks}
              taskModalConfig={taskModalConfig}
              pipBodySync={pipBodySync}
              onCloseTaskModal={closeTaskModal}
              subTaskMap={subTaskMap}
              allTasks={allTasks}
              onSaveTask={handleSaveTaskWithCheck}
              onRefreshTasks={() => void fetchTasks(true)}
              onSyncStart={incrementRequest}
              onSyncEnd={decrementRequest}
              hasExtension={hasExtension}
              otherDevices={otherAppDevices}
              onSendToPC={hasExtension ? handleSendToPC : undefined}
              onOpenDocumentOnPC={
                hasExtension ? handleOpenDocumentOnPC : undefined
              }
              onSendToDevice={handleSendToDevice}
              onOpenProjectModal={openProjectModal}
              onOpenFocusModal={openFocusModal}
              openTaskModal={openTaskModal}
              handleGleisLink={(url, callback) => {
                handleGleisLink(url, callback);
              }}
              isActionPanelOpen={isActionPanelOpen}
              onCloseActionPanel={() => setIsActionPanelOpen(false)}
              notifications={notifications}
              lastSyncTime={lastSyncTime}
              overdueTasks={overdueTasks}
              onOpenSetting={handleOpenSetting}
              onRescheduleOverdue={handleRescheduleOverdue}
              onNotionSync={() => handleNotionSync(true)}
              onMarkAsRead={markAsRead}
              onPaperlessSync={syncDocuments}
              actionLogs={actionLogs}
              undoingActionIds={undoingActionIds}
              onUndoAction={executeUndo}
              onClearActionLogs={clearActionLogs}
              confirmProps={confirmProps}
              focusSession={focusSession}
              wysiwygPipSession={wysiwygPipSession}
              addToast={addToast}
            />
          </main>
          <LiveActivityPill
            activities={liveActivities}
            onOpenLink={(url) => handleGleisLink(url)}
          />
        </div>
      </div>
  );
}

export default function Home() {
  return (
    <ToastProvider>
      <HomeContent />
    </ToastProvider>
  );
}
