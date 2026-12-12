'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Flame,
  FolderKanban,
  Inbox,
  Pause,
  Pin,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Timer,
  Video,
} from 'lucide-react';
import type {
  AppSettings,
  LocalNote,
  SubTaskProgressMap,
  Task,
  ViewType,
} from '@/types';
import type { FocusTimerMode } from '@/hooks/useFocusSession';
import { formatFocusTime } from '@/hooks/useFocusSession';
import { getStatusColor } from '@/utils/task';
import {
  buildDashboardData,
  formatTaskTimeRange,
  getDashboardGreeting,
  isTaskHappeningNow,
} from '@/utils/dashboard';
import { getDateShortString, toLocalDate } from '@atlas/shared/date';
import Card from '@/components/ui/Card';
import ProgressBar from '@/components/ui/ProgressBar';
import Tooltip from '@/components/ui/Tooltip';
import {
  DashboardCompactTaskList,
  DashboardProjectList,
  DashboardQueueList,
} from '@/components/views/dashboard/DashboardLists';
import {
  TASK_DRAG_MIME,
  useTaskNestDrag,
} from '@/hooks/useTaskNestDrag';

type QueueFilter = 'all' | 'timed' | 'going' | 'done';

interface FocusSessionSummary {
  task: Partial<Task> | null;
  mode: FocusTimerMode;
  seconds: number;
  isActive: boolean;
  toggleRunning: () => void;
  restoreFocus: () => void;
}

interface DashboardViewProps {
  tasks: Task[];
  completedTasks: Task[];
  wrapperTasks: Task[];
  overdueTasks: Task[];
  subTaskMap: SubTaskProgressMap;
  notes: LocalNote[];
  unreadNotificationsCount: number;
  currentTime: Date | null;
  appSettings: AppSettings;
  focusSession: FocusSessionSummary;
  loading: boolean;
  openTaskModal: (task?: Partial<Task>) => void;
  onOpenProjectModal: (task: Partial<Task>) => void;
  onStartFocus: (task: Partial<Task>) => void;
  onQuickComplete: (task: Task) => Promise<void>;
  onNestTask: (childId: string, targetParentId: string) => Promise<void>;
  onMoveTaskDate: (taskId: string, targetDateKey: string) => Promise<void>;
  onRescheduleOverdue: () => Promise<void>;
  onOpenStats: (date: Date) => void;
  onNavigate: (view: ViewType) => void;
  onSelectNote: (note: LocalNote) => void;
  onNotionSync: () => void;
}

export default function DashboardView({
  tasks,
  completedTasks,
  wrapperTasks,
  overdueTasks,
  subTaskMap,
  notes,
  unreadNotificationsCount,
  currentTime,
  appSettings,
  focusSession,
  loading,
  openTaskModal,
  onOpenProjectModal,
  onStartFocus,
  onQuickComplete,
  onNestTask,
  onMoveTaskDate,
  onRescheduleOverdue,
  onOpenStats,
  onNavigate,
  onSelectNote,
  onNotionSync,
}: DashboardViewProps) {
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [completingIds, setCompletingIds] = useState<Record<string, boolean>>(
    {},
  );
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [dateDropTargetKey, setDateDropTargetKey] = useState<string | null>(
    null,
  );

  const {
    draggingTaskId,
    nestTargetTaskId,
    clearDragState,
    getDragSourceProps,
    getDropTargetProps,
  } = useTaskNestDrag({ onNestTask });

  const getDateHeaderDropProps = (dateKey: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!draggingTaskId) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      if (dateDropTargetKey !== dateKey) {
        setDateDropTargetKey(dateKey);
      }
    },
    onDragLeave: (e: React.DragEvent) => {
      const related = e.relatedTarget as Node | null;
      if (related && e.currentTarget.contains(related)) return;
      setDateDropTargetKey((prev) => (prev === dateKey ? null : prev));
    },
    onDrop: (e: React.DragEvent) => {
      const sourceId =
        draggingTaskId ||
        e.dataTransfer.getData(TASK_DRAG_MIME) ||
        e.dataTransfer.getData('text/plain');
      if (!sourceId) return;
      e.preventDefault();
      e.stopPropagation();
      setDateDropTargetKey(null);
      clearDragState();
      void onMoveTaskDate(sourceId, dateKey);
    },
  });

  const now = currentTime ?? new Date();

  const greeting = useMemo(() => getDashboardGreeting(now), [now]);

  const data = useMemo(
    () =>
      buildDashboardData({
        tasks,
        completedTasks,
        notes,
        now,
      }),
    [tasks, completedTasks, notes, now],
  );

  const filteredQueueTasks = useMemo(() => {
    switch (queueFilter) {
      case 'timed':
        return data.todayTimedTasks;
      case 'going':
        return data.todayActiveTasks.filter((t) => t.status === 'Going');
      case 'done':
        return data.todayCompletedTasks;
      case 'all':
      default:
        return data.todayActiveTasks;
    }
  }, [queueFilter, data]);

  const maxSparkCount = useMemo(
    () => Math.max(...data.last7DaysCompleted.map((d) => d.count), 1),
    [data.last7DaysCompleted],
  );

  const handleCompleteClick = async (
    e: React.MouseEvent,
    task: Task,
  ): Promise<void> => {
    e.stopPropagation();
    if (completingIds[task.id]) return;
    setCompletingIds((prev) => ({ ...prev, [task.id]: true }));
    try {
      await onQuickComplete(task);
    } finally {
      setCompletingIds((prev) => {
        const next = { ...prev };
        delete next[task.id];
        return next;
      });
    }
  };

  const handleRescheduleClick = async () => {
    if (isRescheduling || overdueTasks.length === 0) return;
    setIsRescheduling(true);
    try {
      await onRescheduleOverdue();
    } finally {
      setIsRescheduling(false);
    }
  };

  // Progress Ring SVG math
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (data.todayCompletionRate / 100) * ringCircumference;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full w-full text-fg-muted animate-pulse">
        Loading Dashboard...
      </div>
    );
  }

  const hasActiveFocusSession = Boolean(focusSession.task);
  const heroTask = data.primaryFocusTask;

  return (
    <div className="h-full overflow-y-auto noir-scrollbar px-1 pb-24">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* ================================================================
            ROW 1 LEFT: TODAY'S FOCUS HERO (md+: 7 cols)
           ================================================================ */}
        <Card
          size="lg"
          active
          className="md:col-span-7 overflow-hidden flex flex-col justify-between gap-5 min-h-[228px]"
        >
          {/* Ambient radial glow */}
          <div className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-neon/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-48 w-48 rounded-full bg-indigo-500/10 blur-3xl" />

          {/* Top Bar */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-neon/30 bg-neon/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-neon">
                <span className="h-1.5 w-1.5 rounded-full bg-neon shadow-accent-sm" />
                {greeting.badge}
              </span>
              {appSettings.alarmTime && (
                <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-subtle px-2.5 py-1 font-mono text-[10px] text-fg-secondary">
                  <Clock className="h-3 w-3 text-status-danger" />
                  {appSettings.alarmTime}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onNotionSync}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-2.5 py-1.5 text-xs text-fg-secondary transition-colors hover:border-line-strong hover:bg-surface-hover hover:text-fg"
                title="Notionと同期"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sync</span>
              </button>
              <button
                type="button"
                onClick={() => openTaskModal({ start_date: data.todayKey })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-neon px-3 py-1.5 text-xs font-semibold text-on-accent shadow-accent-md transition-all hover:brightness-110 active:scale-95"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Task</span>
              </button>
            </div>
          </div>

          {/* Center Focus Spotlight */}
          {hasActiveFocusSession && focusSession.task ? (
            <div className="relative z-10 rounded-2xl border border-neon/30 bg-inset p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-neon/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-neon">
                    <Timer className="h-3 w-3" />
                    {focusSession.mode === 'pomodoro' ? 'Pomodoro' : 'Stopwatch'}
                  </span>
                  <span className="text-[11px] text-fg-muted">
                    {focusSession.isActive ? 'フォーカス実行中' : '一時停止中'}
                  </span>
                </div>
                <p className="truncate text-lg font-semibold text-fg">
                  {focusSession.task.title || 'Focus Session'}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-2xl font-bold tracking-wider text-fg tabular-nums">
                  {formatFocusTime(focusSession.seconds)}
                </span>
                <button
                  type="button"
                  onClick={focusSession.toggleRunning}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-neon text-on-accent shadow-accent-md transition-transform hover:scale-105 active:scale-95"
                  aria-label={focusSession.isActive ? 'Pause focus' : 'Resume focus'}
                >
                  {focusSession.isActive ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={focusSession.restoreFocus}
                  className="rounded-xl border border-line bg-surface-subtle px-3 py-2 text-xs font-medium text-fg-secondary transition-colors hover:bg-surface-hover"
                >
                  Open
                </button>
              </div>
            </div>
          ) : heroTask ? (
            <div className="relative z-10 space-y-3">
              <div>
                <p className="text-xs font-medium text-fg-muted">
                  {greeting.headline}
                </p>
                <p className="mt-0.5 text-[11px] text-fg-subtle">
                  {greeting.subline}
                </p>
              </div>

              <div
                onClick={() => openTaskModal(heroTask)}
                className="group cursor-pointer rounded-2xl border border-line bg-inset-subtle p-4 transition-all hover:border-neon/40 hover:bg-inset flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-fg-muted">
                      Up Next
                    </span>
                    {isTaskHappeningNow(heroTask, now) && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-status-success">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        Now
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-fg-secondary">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${getStatusColor(heroTask.status)}`}
                      />
                      {heroTask.status}
                    </span>
                    {formatTaskTimeRange(
                      heroTask.start_time,
                      heroTask.end_time,
                    ) && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-neon">
                        <Clock className="h-3 w-3" />
                        {formatTaskTimeRange(
                          heroTask.start_time,
                          heroTask.end_time,
                        )}
                      </span>
                    )}
                  </div>
                  <h2 className="truncate text-lg font-semibold text-fg group-hover:text-neon transition-colors">
                    {heroTask.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStartFocus(heroTask);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-neon/40 bg-neon/15 px-4 py-2.5 text-xs font-semibold text-neon transition-all hover:bg-neon hover:text-on-accent hover:shadow-accent-md active:scale-95 shrink-0"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Start Focus</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="relative z-10 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-status-success">
                  <Sparkles className="h-3.5 w-3.5" />
                  All Clear Today
                </div>
                <p className="text-base font-semibold text-fg">
                  今日の未完了タスクはすべて片付いています
                </p>
                <p className="text-xs text-fg-muted">
                  先取りして明日のタスクを進めるか、新しいアイデアをメモしましょう。
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('weekly')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3.5 py-2 text-xs font-medium text-fg-secondary transition-colors hover:bg-surface-hover shrink-0"
              >
                <span>Weeklyを見る</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Footer Quick Pulse */}
          <div className="relative z-10 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line-subtle pt-3 text-xs text-fg-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-purple-500" />
              Going{' '}
              <strong className="font-mono text-fg-secondary">
                {data.goingCount}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-fg-subtle" />
              Timed{' '}
              <strong className="font-mono text-fg-secondary">
                {data.todayTimedTasks.length}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-fg-subtle" />
              Next 7d{' '}
              <strong className="font-mono text-fg-secondary">
                {data.upcomingCount}
              </strong>
            </span>
            {unreadNotificationsCount > 0 && (
              <span className="ml-auto inline-flex items-center gap-1.5 text-status-warning">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
                未読通知 {unreadNotificationsCount}
              </span>
            )}
          </div>
        </Card>

        {/* ================================================================
            ROW 1 RIGHT: DAILY PROGRESS RING & 7-DAY RHYTHM (md+: 5 cols)
           ================================================================ */}
        <Card
          size="lg"
          className="md:col-span-5 flex flex-col justify-between gap-4 min-h-[228px]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-fg-muted flex items-center gap-2">
              <Flame className="h-3.5 w-3.5 text-neon" />
              Daily Momentum
            </span>
            <button
              type="button"
              onClick={() => onOpenStats(now)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-fg-muted transition-colors hover:text-neon"
            >
              <span>Today&apos;s Log</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-col xl:flex-row items-center gap-4 xl:gap-5">
            {/* Circular Progress Ring */}
            <div className="relative h-28 w-28 shrink-0 flex items-center justify-center">
              <svg
                className="h-full w-full -rotate-90"
                viewBox="0 0 100 100"
                aria-hidden="true"
              >
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--theme-chart-grid)"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--theme-accent)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-700 ease-out"
                  style={{
                    filter: 'var(--theme-accent-drop-shadow)',
                  }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-2xl font-black text-fg tabular-nums leading-none">
                  {data.todayCompletionRate}%
                </span>
                <span className="mt-1 font-mono text-[10px] text-fg-muted">
                  {data.todayCompletedTasks.length}/{data.todayTotalCount}
                </span>
              </div>
            </div>

            {/* Side KPI Mini Grid */}
            <div className="grid grid-cols-2 gap-2.5 w-full flex-1 min-w-0">
              <div className="rounded-xl border border-line-subtle bg-inset-subtle p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                  Remaining
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-fg tabular-nums">
                  {data.todayActiveTasks.length}
                </div>
              </div>

              <div
                className={`rounded-xl border p-3 ${
                  overdueTasks.length > 0
                    ? 'border-amber-500/30 bg-amber-500/10'
                    : 'border-line-subtle bg-inset-subtle'
                }`}
              >
                <div
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    overdueTasks.length > 0
                      ? 'text-status-warning'
                      : 'text-fg-subtle'
                  }`}
                >
                  Overdue
                </div>
                <div
                  className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                    overdueTasks.length > 0
                      ? 'text-status-warning'
                      : 'text-status-success'
                  }`}
                >
                  {overdueTasks.length}
                </div>
              </div>

              {/* 7-Day Mini Spark Bars */}
              <div className="col-span-2 rounded-xl border border-line-subtle bg-inset-subtle px-3 py-2.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-fg-subtle">
                    7-Day Cleared
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-fg-secondary tabular-nums">
                    {data.last7DaysTotal} tasks
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1.5 items-end h-10">
                  {data.last7DaysCompleted.map((point) => {
                    const heightPct =
                      point.count === 0
                        ? 14
                        : Math.max(
                            22,
                            Math.round((point.count / maxSparkCount) * 100),
                          );
                    const dateObj = toLocalDate(point.dateKey);
                    return (
                      <Tooltip
                        key={point.dateKey}
                        content={`${point.shortDate} (${point.weekday}): ${point.count} done`}
                      >
                        <button
                          type="button"
                          onClick={() => dateObj && onOpenStats(dateObj)}
                          className="group flex flex-col items-center justify-end gap-1 h-10 w-full"
                        >
                          <div className="w-full flex-1 flex items-end">
                            <div
                              className={`w-full rounded-sm transition-all duration-300 ${
                                point.isToday
                                  ? 'bg-neon shadow-accent-sm'
                                  : point.count > 0
                                    ? 'bg-surface-strong group-hover:bg-neon/70'
                                    : point.isFuture
                                      ? 'bg-surface-faint group-hover:bg-surface-hover'
                                      : 'bg-surface-subtle group-hover:bg-surface-strong'
                              }`}
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <span
                            className={`font-mono text-[9px] leading-none ${
                              point.isToday
                                ? 'text-neon font-bold'
                                : 'text-fg-faint'
                            }`}
                          >
                            {point.weekday.slice(0, 1)}
                          </span>
                        </button>
                      </Tooltip>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* ================================================================
            ROW 2 LEFT: TODAY'S QUEUE (md+: 7 cols)
           ================================================================ */}
        <Card
          size="lg"
          className="md:col-span-7 flex flex-col gap-4 min-h-[340px] max-h-[460px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <h3 className="text-sm font-bold uppercase tracking-[0.16em] text-fg-secondary flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-neon" />
                Today&apos;s Queue
              </h3>
              <span className="rounded-full bg-surface-hover px-2 py-0.5 font-mono text-[11px] text-fg-secondary">
                {data.todayActiveTasks.length}
              </span>
            </div>

            {/* Segmented Filter Pills */}
            <div className="flex items-center gap-1 rounded-xl border border-line bg-inset p-1">
              {(
                [
                  { id: 'all', label: 'All', count: data.todayActiveTasks.length },
                  {
                    id: 'timed',
                    label: 'Timed',
                    count: data.todayTimedTasks.length,
                  },
                  { id: 'going', label: 'Going', count: data.goingCount },
                  {
                    id: 'done',
                    label: 'Done',
                    count: data.todayCompletedTasks.length,
                  },
                ] as const
              ).map((tab) => {
                const isActive = queueFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setQueueFilter(tab.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-surface-strong text-fg'
                        : 'text-fg-muted hover:text-fg-secondary'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-[10px] opacity-70">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Task List */}
          <div className="flex-1 overflow-y-auto noir-scrollbar pr-1">
            <DashboardQueueList
              tasks={filteredQueueTasks}
              now={now}
              todayKey={data.todayKey}
              queueFilter={queueFilter}
              completingIds={completingIds}
              subTaskMap={subTaskMap}
              draggingTaskId={draggingTaskId}
              nestTargetTaskId={nestTargetTaskId}
              getDragProps={(task) =>
                getDragSourceProps(task.id, task.status !== 'Done')
              }
              getDropProps={(task) =>
                getDropTargetProps(task.id, task.status !== 'Done')
              }
              onTaskClick={openTaskModal}
              onAddTodayTask={(todayKey) =>
                openTaskModal({ start_date: todayKey })
              }
              onCompleteClick={(e, task) => void handleCompleteClick(e, task)}
              onStartFocus={onStartFocus}
            />
          </div>
        </Card>

        {/* ================================================================
            ROW 2 RIGHT: UPCOMING SCHEDULE (NEXT 7 DAYS) (md+: 5 cols)
           ================================================================ */}
        <Card
          size="lg"
          className="md:col-span-5 flex flex-col gap-4 min-h-[340px] max-h-[460px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
            <h3 className="text-sm font-bold uppercase tracking-[0.16em] text-fg-secondary flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-neon" />
              Upcoming 7 Days
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('weekly')}
                className="rounded-lg border border-line bg-surface-subtle px-2 py-1 text-[11px] text-fg-secondary transition-colors hover:border-line-strong hover:text-fg"
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="rounded-lg border border-line bg-surface-subtle px-2 py-1 text-[11px] text-fg-secondary transition-colors hover:border-line-strong hover:text-fg"
              >
                Calendar
              </button>
            </div>
          </div>

          {/* Highlighted Next Meeting Banner */}
          {data.nextMeeting && (
            <button
              type="button"
              onClick={() => openTaskModal(data.nextMeeting!)}
              className="shrink-0 w-full text-left rounded-xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5 transition-all hover:border-sky-400/45 hover:bg-sky-500/15 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-status-info">
                  <Video className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-status-info">
                    Next Meeting
                  </div>
                  <div className="truncate text-xs font-semibold text-fg">
                    {data.nextMeeting.title}
                  </div>
                </div>
              </div>
              <div className="text-right font-mono text-[11px] text-status-info shrink-0">
                <div>{getDateShortString(data.nextMeeting.start_date)}</div>
                {formatTaskTimeRange(
                  data.nextMeeting.start_time,
                  data.nextMeeting.end_time,
                ) && (
                  <div className="text-[10px] text-sky-300/80">
                    {formatTaskTimeRange(
                      data.nextMeeting.start_time,
                      data.nextMeeting.end_time,
                    )}
                  </div>
                )}
              </div>
            </button>
          )}

          {/* Day-Grouped Upcoming List */}
          <div className="flex-1 overflow-y-auto noir-scrollbar space-y-3.5 pr-1">
            {data.upcomingGroups.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-inset-subtle px-4 text-center">
                <p className="text-sm text-fg-muted">
                  直近7日間に予定されているタスクはありません
                </p>
              </div>
            ) : (
              data.upcomingGroups.map((group) => {
                const isDateDropTarget =
                  Boolean(draggingTaskId) && dateDropTargetKey === group.dateKey;
                return (
                  <div key={group.dateKey} className="space-y-1.5">
                    <div
                      {...getDateHeaderDropProps(group.dateKey)}
                      className={`flex items-center justify-between rounded-lg border px-2 py-1 transition-colors ${
                        isDateDropTarget
                          ? 'border-neon'
                          : draggingTaskId
                            ? 'border-dashed border-line-strong'
                            : 'border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-fg-secondary">
                          {group.dayLabel}
                        </span>
                        <span className="font-mono text-[11px] text-fg-subtle">
                          {group.shortDate}
                        </span>
                      </div>
                      <span className="rounded-md bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-fg-muted">
                        {group.relativeLabel}
                      </span>
                    </div>

                    <DashboardCompactTaskList
                      tasks={group.tasks}
                      onTaskClick={openTaskModal}
                      draggingTaskId={draggingTaskId}
                      nestTargetTaskId={nestTargetTaskId}
                      getDragProps={(task) => getDragSourceProps(task.id)}
                      getDropProps={(task) => getDropTargetProps(task.id)}
                      renderTrailing={(task) => {
                        const timeRange = formatTaskTimeRange(
                          task.start_time,
                          task.end_time,
                        );
                        return timeRange ? (
                          <span className="font-mono text-[10px] text-fg-muted">
                            {timeRange}
                          </span>
                        ) : null;
                      }}
                    />
                  </div>
                );
              })
            )}
          </div>
        </Card>

        {/* ================================================================
            ROW 3 LEFT: OVERDUE & INBOX TRIAGE (md: 6 cols, lg+: 4 cols)
           ================================================================ */}
        <Card
          size="lg"
          className="md:col-span-6 lg:col-span-4 flex flex-col gap-3.5 min-h-[240px] max-h-[320px]"
        >
          <div className="flex items-center justify-between gap-2 shrink-0">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-fg-secondary flex items-center gap-2">
              {overdueTasks.length > 0 ? (
                <AlertTriangle className="h-4 w-4 text-status-warning" />
              ) : (
                <Inbox className="h-4 w-4 text-neon" />
              )}
              {overdueTasks.length > 0 ? 'Overdue & Inbox' : 'Inbox Triage'}
            </h3>

            {overdueTasks.length > 0 && (
              <button
                type="button"
                disabled={isRescheduling}
                onClick={() => void handleRescheduleClick()}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-status-warning transition-colors hover:bg-amber-500/20 disabled:opacity-50"
              >
                <RotateCcw
                  className={`h-3 w-3 ${isRescheduling ? 'animate-spin' : ''}`}
                />
                <span>今日へ移動</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto noir-scrollbar space-y-2 pr-1">
            {overdueTasks.length === 0 &&
            data.unscheduledInboxTasks.length === 0 ? (
              <div className="flex h-full min-h-[140px] flex-col items-center justify-center rounded-xl border border-dashed border-line bg-inset-subtle text-center px-3">
                <p className="text-xs text-status-success font-medium">
                  期限切れ・未整理タスクはゼロです
                </p>
                <p className="mt-1 text-[11px] text-fg-subtle">
                  クリーンな状態をキープできています
                </p>
              </div>
            ) : (
              <>
                {overdueTasks.length > 0 && (
                  <DashboardCompactTaskList
                    tasks={overdueTasks.slice(0, 6)}
                    onTaskClick={openTaskModal}
                    tone="amber"
                    listClassName="space-y-2"
                    draggingTaskId={draggingTaskId}
                    nestTargetTaskId={nestTargetTaskId}
                    getDragProps={(task) => getDragSourceProps(task.id)}
                    getDropProps={(task) => getDropTargetProps(task.id)}
                    renderTrailing={(task) => (
                      <span className="font-mono text-[10px] text-status-warning">
                        {getDateShortString(task.start_date)}
                      </span>
                    )}
                  />
                )}

                {data.unscheduledInboxTasks.length > 0 && (
                  <DashboardCompactTaskList
                    tasks={data.unscheduledInboxTasks.slice(0, 5)}
                    onTaskClick={openTaskModal}
                    listClassName="space-y-2"
                    draggingTaskId={draggingTaskId}
                    nestTargetTaskId={nestTargetTaskId}
                    getDragProps={(task) => getDragSourceProps(task.id)}
                    getDropProps={(task) => getDropTargetProps(task.id)}
                    renderTrailing={() => (
                      <span className="rounded bg-surface-subtle px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-fg-muted">
                        Inbox
                      </span>
                    )}
                  />
                )}
              </>
            )}
          </div>
        </Card>

        {/* ================================================================
            ROW 3 MIDDLE: ACTIVE PROJECTS (WRAPPER TASKS) (md: 6 cols, lg+: 4 cols)
           ================================================================ */}
        <Card
          size="lg"
          className="md:col-span-6 lg:col-span-4 flex flex-col gap-3.5 min-h-[240px] max-h-[320px]"
        >
          <div className="flex items-center justify-between shrink-0">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-fg-secondary flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-neon" />
              Active Projects
            </h3>
            <span className="font-mono text-[11px] text-fg-subtle">
              {wrapperTasks.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto noir-scrollbar pr-1">
            <DashboardProjectList
              projects={wrapperTasks.slice(0, 6)}
              subTaskMap={subTaskMap}
              nestTargetTaskId={nestTargetTaskId}
              getDropProps={(project) => getDropTargetProps(project.id)}
              onOpenProject={onOpenProjectModal}
            />
          </div>
        </Card>

        {/* ================================================================
            ROW 3 RIGHT: PINNED & RECENT NOTES (md: 12 cols, lg+: 4 cols)
           ================================================================ */}
        <Card
          size="lg"
          className="md:col-span-12 lg:col-span-4 flex flex-col gap-3.5 min-h-[240px] max-h-[320px]"
        >
          <div className="flex items-center justify-between shrink-0">
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-fg-secondary flex items-center gap-2">
              <FileText className="h-4 w-4 text-neon" />
              Notes
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('note')}
              className="inline-flex items-center gap-1 text-[11px] text-fg-muted transition-colors hover:text-neon"
            >
              <span>All Notes</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto noir-scrollbar space-y-2 pr-1">
            {data.pinnedOrRecentNotes.length === 0 ? (
              <div className="flex h-full min-h-[140px] items-center justify-center rounded-xl border border-dashed border-line bg-inset-subtle text-xs text-fg-subtle">
                ノートはまだありません
              </div>
            ) : (
              data.pinnedOrRecentNotes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => onSelectNote(note)}
                  className="w-full text-left rounded-xl border border-line-subtle bg-inset-subtle px-3 py-2.5 transition-all hover:border-neon/30 hover:bg-surface-subtle"
                >
                  <div className="flex items-center gap-1.5">
                    {note.is_pinned && (
                      <Pin className="h-3 w-3 shrink-0 text-neon" />
                    )}
                    <span className="truncate text-xs font-semibold text-fg">
                      {note.title || 'Untitled Note'}
                    </span>
                  </div>
                  {note.content && (
                    <p className="mt-1 truncate text-[11px] text-fg-subtle">
                      {note.content.replace(/[#*`>\n]+/g, ' ').trim()}
                    </p>
                  )}
                </button>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
