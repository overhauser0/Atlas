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
import SimpleList from '@/components/ui/SimpleList';
import TaskBadges from '@/components/ui/TaskBadges';
import Tooltip from '@/components/ui/Tooltip';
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
      <div className="flex items-center justify-center h-full w-full text-gray-400 animate-pulse">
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
                <span className="h-1.5 w-1.5 rounded-full bg-neon shadow-[0_0_8px_#0070f3]" />
                {greeting.badge}
              </span>
              {appSettings.alarmTime && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[10px] text-gray-300">
                  <Clock className="h-3 w-3 text-rose-400" />
                  {appSettings.alarmTime}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onNotionSync}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-gray-300 transition-colors hover:border-white/20 hover:bg-white/10 hover:text-white"
                title="Notionと同期"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sync</span>
              </button>
              <button
                type="button"
                onClick={() => openTaskModal({ start_date: data.todayKey })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-neon px-3 py-1.5 text-xs font-semibold text-white shadow-[0_0_14px_rgba(0,112,243,0.35)] transition-all hover:brightness-110 active:scale-95"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Task</span>
              </button>
            </div>
          </div>

          {/* Center Focus Spotlight */}
          {hasActiveFocusSession && focusSession.task ? (
            <div className="relative z-10 rounded-2xl border border-neon/30 bg-black/40 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-neon/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-neon">
                    <Timer className="h-3 w-3" />
                    {focusSession.mode === 'pomodoro' ? 'Pomodoro' : 'Stopwatch'}
                  </span>
                  <span className="text-[11px] text-gray-400">
                    {focusSession.isActive ? 'フォーカス実行中' : '一時停止中'}
                  </span>
                </div>
                <p className="truncate text-lg font-semibold text-white">
                  {focusSession.task.title || 'Focus Session'}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-2xl font-bold tracking-wider text-white tabular-nums">
                  {formatFocusTime(focusSession.seconds)}
                </span>
                <button
                  type="button"
                  onClick={focusSession.toggleRunning}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-neon text-white shadow-[0_0_16px_rgba(0,112,243,0.45)] transition-transform hover:scale-105 active:scale-95"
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
                  className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-gray-200 transition-colors hover:bg-white/10"
                >
                  Open
                </button>
              </div>
            </div>
          ) : heroTask ? (
            <div className="relative z-10 space-y-3">
              <div>
                <p className="text-xs font-medium text-gray-400">
                  {greeting.headline}
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  {greeting.subline}
                </p>
              </div>

              <div
                onClick={() => openTaskModal(heroTask)}
                className="group cursor-pointer rounded-2xl border border-white/10 bg-black/35 p-4 transition-all hover:border-neon/40 hover:bg-black/50 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">
                      Up Next
                    </span>
                    {isTaskHappeningNow(heroTask, now) && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        Now
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-medium text-gray-300">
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
                  <h2 className="truncate text-lg font-semibold text-white group-hover:text-neon transition-colors">
                    {heroTask.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStartFocus(heroTask);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-neon/40 bg-neon/15 px-4 py-2.5 text-xs font-semibold text-white transition-all hover:bg-neon hover:shadow-[0_0_18px_rgba(0,112,243,0.4)] active:scale-95 shrink-0"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Start Focus</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="relative z-10 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-emerald-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  All Clear Today
                </div>
                <p className="text-base font-semibold text-white">
                  今日の未完了タスクはすべて片付いています
                </p>
                <p className="text-xs text-gray-400">
                  先取りして明日のタスクを進めるか、新しいアイデアをメモしましょう。
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('weekly')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-medium text-gray-200 transition-colors hover:bg-white/10 shrink-0"
              >
                <span>Weeklyを見る</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Footer Quick Pulse */}
          <div className="relative z-10 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/5 pt-3 text-xs text-gray-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-purple-500" />
              Going{' '}
              <strong className="font-mono text-gray-200">
                {data.goingCount}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-gray-500" />
              Timed{' '}
              <strong className="font-mono text-gray-200">
                {data.todayTimedTasks.length}
              </strong>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5 text-gray-500" />
              Next 7d{' '}
              <strong className="font-mono text-gray-200">
                {data.upcomingCount}
              </strong>
            </span>
            {unreadNotificationsCount > 0 && (
              <span className="ml-auto inline-flex items-center gap-1.5 text-amber-400">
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
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-gray-400 flex items-center gap-2">
              <Flame className="h-3.5 w-3.5 text-neon" />
              Daily Momentum
            </span>
            <button
              type="button"
              onClick={() => onOpenStats(now)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-400 transition-colors hover:text-neon"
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
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--color-neon, #0070f3)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-700 ease-out"
                  style={{
                    filter: 'drop-shadow(0 0 6px rgba(0, 112, 243, 0.55))',
                  }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono text-2xl font-black text-white tabular-nums leading-none">
                  {data.todayCompletionRate}%
                </span>
                <span className="mt-1 font-mono text-[10px] text-gray-400">
                  {data.todayCompletedTasks.length}/{data.todayTotalCount}
                </span>
              </div>
            </div>

            {/* Side KPI Mini Grid */}
            <div className="grid grid-cols-2 gap-2.5 w-full flex-1 min-w-0">
              <div className="rounded-xl border border-white/5 bg-black/30 p-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  Remaining
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                  {data.todayActiveTasks.length}
                </div>
              </div>

              <div
                className={`rounded-xl border p-3 ${
                  overdueTasks.length > 0
                    ? 'border-amber-500/30 bg-amber-500/10'
                    : 'border-white/5 bg-black/30'
                }`}
              >
                <div
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    overdueTasks.length > 0
                      ? 'text-amber-400'
                      : 'text-gray-500'
                  }`}
                >
                  Overdue
                </div>
                <div
                  className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                    overdueTasks.length > 0
                      ? 'text-amber-300'
                      : 'text-emerald-400'
                  }`}
                >
                  {overdueTasks.length}
                </div>
              </div>

              {/* 7-Day Mini Spark Bars */}
              <div className="col-span-2 rounded-xl border border-white/5 bg-black/30 px-3 py-2.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
                    7-Day Cleared
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-gray-300 tabular-nums">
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
                                  ? 'bg-neon shadow-[0_0_8px_rgba(0,112,243,0.65)]'
                                  : point.count > 0
                                    ? 'bg-white/25 group-hover:bg-neon/70'
                                    : point.isFuture
                                      ? 'bg-white/[0.03] group-hover:bg-white/10'
                                      : 'bg-white/5 group-hover:bg-white/15'
                              }`}
                              style={{ height: `${heightPct}%` }}
                            />
                          </div>
                          <span
                            className={`font-mono text-[9px] leading-none ${
                              point.isToday
                                ? 'text-neon font-bold'
                                : 'text-gray-600'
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
              <h3 className="text-sm font-bold uppercase tracking-[0.16em] text-gray-200 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-neon" />
                Today&apos;s Queue
              </h3>
              <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[11px] text-gray-300">
                {data.todayActiveTasks.length}
              </span>
            </div>

            {/* Segmented Filter Pills */}
            <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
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
                        ? 'bg-white/15 text-white'
                        : 'text-gray-400 hover:text-gray-200'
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
            <SimpleList
              tasks={filteredQueueTasks}
              onTaskClick={openTaskModal}
              variant="card"
              draggingTaskId={draggingTaskId}
              highlightedTaskId={nestTargetTaskId}
              getItemDragProps={(task) =>
                getDragSourceProps(task.id, task.status !== 'Done')
              }
              getItemDropProps={(task) =>
                getDropTargetProps(task.id, task.status !== 'Done')
              }
              getItemTone={(task) => {
                const isDone = task.status === 'Done';
                const happeningNow = !isDone && isTaskHappeningNow(task, now);
                if (happeningNow) return 'emerald';
                if (isDone) return 'muted';
                return 'default';
              }}
              getTitleClassName={(task) =>
                task.status === 'Done'
                  ? 'truncate text-sm font-medium line-through text-gray-400'
                  : 'truncate text-sm font-medium text-gray-100 group-hover:text-white transition-colors'
              }
              emptyState={
                <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-black/20 px-4 text-center">
                  <p className="text-sm text-gray-400">
                    {queueFilter === 'done'
                      ? '今日完了したタスクはまだありません'
                      : 'この条件に一致する今日のタスクはありません'}
                  </p>
                  {queueFilter !== 'done' && (
                    <button
                      type="button"
                      onClick={() => openTaskModal({ start_date: data.todayKey })}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-gray-300 transition-colors hover:border-neon/40 hover:text-white"
                    >
                      <Plus className="h-3.5 w-3.5 text-neon" />
                      <span>今日のタスクを追加</span>
                    </button>
                  )}
                </div>
              }
              renderLeading={(task) => {
                const isDone = task.status === 'Done';
                const isCompleting = Boolean(completingIds[task.id]);
                if (isDone) {
                  return (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                      <Check className="h-3 w-3" />
                    </span>
                  );
                }
                return (
                  <button
                    type="button"
                    disabled={isCompleting}
                    onClick={(e) => void handleCompleteClick(e, task)}
                    title="完了にする"
                    aria-label={`${task.title}を完了にする`}
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all ${
                      isCompleting
                        ? 'border-neon bg-neon/20 text-neon animate-pulse'
                        : 'border-white/20 bg-white/5 text-transparent hover:border-emerald-400 hover:bg-emerald-500/20 hover:text-emerald-300'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                  </button>
                );
              }}
              renderTitleSuffix={(task) =>
                task.status !== 'Done' && isTaskHappeningNow(task, now) ? (
                  <span className="shrink-0 rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                    NOW
                  </span>
                ) : null
              }
              renderSubtitle={(task) => {
                const timeRange = formatTaskTimeRange(
                  task.start_time,
                  task.end_time,
                );
                const isMeeting = (task.topics || []).includes('Meeting');
                if (!timeRange && !isMeeting && !(task.topics?.length > 0)) {
                  return null;
                }
                return (
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {timeRange && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-neon">
                        <Clock className="h-3 w-3" />
                        {timeRange}
                      </span>
                    )}
                    {isMeeting && (
                      <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                        <Video className="h-2.5 w-2.5" />
                        Meeting
                      </span>
                    )}
                    {(task.topics || [])
                      .filter((topic) => topic !== 'Meeting')
                      .slice(0, 2)
                      .map((topic) => (
                        <span
                          key={topic}
                          className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-gray-400"
                        >
                          {topic}
                        </span>
                      ))}
                  </div>
                );
              }}
              renderTrailing={(task) => {
                const isDone = task.status === 'Done';
                return (
                  <>
                    <TaskBadges
                      hasParent={Boolean(task.parent_id)}
                      subTaskProgress={subTaskMap[task.id]}
                    />
                    {!isDone && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onStartFocus(task);
                        }}
                        title="フォーカスモードで開始"
                        aria-label={`${task.title}でフォーカスを開始`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-gray-400 opacity-75 transition-all hover:border-neon/50 hover:bg-neon/20 hover:text-white group-hover:opacity-100"
                      >
                        <Play className="h-3 w-3 fill-current" />
                      </button>
                    )}
                  </>
                );
              }}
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
            <h3 className="text-sm font-bold uppercase tracking-[0.16em] text-gray-200 flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-neon" />
              Upcoming 7 Days
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('weekly')}
                className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-gray-300 transition-colors hover:border-white/20 hover:text-white"
              >
                Weekly
              </button>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-gray-300 transition-colors hover:border-white/20 hover:text-white"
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
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 text-sky-300">
                  <Video className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Next Meeting
                  </div>
                  <div className="truncate text-xs font-semibold text-white">
                    {data.nextMeeting.title}
                  </div>
                </div>
              </div>
              <div className="text-right font-mono text-[11px] text-sky-200 shrink-0">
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
              <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-black/20 px-4 text-center">
                <p className="text-sm text-gray-400">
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
                            ? 'border-dashed border-white/15'
                            : 'border-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-gray-200">
                          {group.dayLabel}
                        </span>
                        <span className="font-mono text-[11px] text-gray-500">
                          {group.shortDate}
                        </span>
                      </div>
                      <span className="rounded-md bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-gray-400">
                        {group.relativeLabel}
                      </span>
                    </div>

                    <SimpleList
                      tasks={group.tasks}
                      onTaskClick={openTaskModal}
                      variant="card"
                      density="compact"
                      draggingTaskId={draggingTaskId}
                      highlightedTaskId={nestTargetTaskId}
                      getItemDragProps={(task) => getDragSourceProps(task.id)}
                      getItemDropProps={(task) => getDropTargetProps(task.id)}
                      renderTrailing={(task) => {
                        const timeRange = formatTaskTimeRange(
                          task.start_time,
                          task.end_time,
                        );
                        return timeRange ? (
                          <span className="font-mono text-[10px] text-gray-400">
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
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-gray-300 flex items-center gap-2">
              {overdueTasks.length > 0 ? (
                <AlertTriangle className="h-4 w-4 text-amber-400" />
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
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 disabled:opacity-50"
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
              <div className="flex h-full min-h-[140px] flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-black/20 text-center px-3">
                <p className="text-xs text-emerald-400 font-medium">
                  期限切れ・未整理タスクはゼロです
                </p>
                <p className="mt-1 text-[11px] text-gray-500">
                  クリーンな状態をキープできています
                </p>
              </div>
            ) : (
              <>
                {overdueTasks.length > 0 && (
                  <SimpleList
                    tasks={overdueTasks.slice(0, 6)}
                    onTaskClick={openTaskModal}
                    variant="card"
                    density="compact"
                    listClassName="space-y-2"
                    draggingTaskId={draggingTaskId}
                    highlightedTaskId={nestTargetTaskId}
                    getItemDragProps={(task) => getDragSourceProps(task.id)}
                    getItemDropProps={(task) => getDropTargetProps(task.id)}
                    getItemTone={() => 'amber'}
                    getTitleClassName={() =>
                      'truncate text-xs font-medium text-gray-100'
                    }
                    renderTrailing={(task) => (
                      <span className="font-mono text-[10px] text-amber-300">
                        {getDateShortString(task.start_date)}
                      </span>
                    )}
                  />
                )}

                {data.unscheduledInboxTasks.length > 0 && (
                  <SimpleList
                    tasks={data.unscheduledInboxTasks.slice(0, 5)}
                    onTaskClick={openTaskModal}
                    variant="card"
                    density="compact"
                    listClassName="space-y-2"
                    draggingTaskId={draggingTaskId}
                    highlightedTaskId={nestTargetTaskId}
                    getItemDragProps={(task) => getDragSourceProps(task.id)}
                    getItemDropProps={(task) => getDropTargetProps(task.id)}
                    renderTrailing={() => (
                      <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-gray-400">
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
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-gray-300 flex items-center gap-2">
              <FolderKanban className="h-4 w-4 text-neon" />
              Active Projects
            </h3>
            <span className="font-mono text-[11px] text-gray-500">
              {wrapperTasks.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto noir-scrollbar pr-1">
            <SimpleList
              tasks={wrapperTasks.slice(0, 6)}
              onTaskClick={(project) => onOpenProjectModal(project)}
              variant="card"
              showStatusDot={false}
              listClassName="space-y-2.5"
              highlightedTaskId={nestTargetTaskId}
              getItemDropProps={(project) => getDropTargetProps(project.id)}
              getItemClassName={() => 'p-3 hover:border-neon/35'}
              getTitleClassName={() =>
                'truncate text-xs font-semibold text-gray-100'
              }
              emptyState={
                <div className="flex h-full min-h-[140px] items-center justify-center rounded-xl border border-dashed border-white/10 bg-black/20 text-xs text-gray-500">
                  進行中のプロジェクトはありません
                </div>
              }
              renderTrailing={(project) => {
                const progress = subTaskMap[project.id];
                return (
                  <span className="font-mono text-[10px] text-gray-400">
                    {progress
                      ? `${progress.done}/${progress.total}`
                      : project.start_date
                        ? getDateShortString(project.start_date)
                        : '—'}
                  </span>
                );
              }}
              renderBottom={(project) => {
                const progress = subTaskMap[project.id];
                const percent =
                  progress && progress.total > 0
                    ? Math.round((progress.done / progress.total) * 100)
                    : 0;
                return (
                  <ProgressBar
                    percent={percent}
                    fromColor="#3b82f6"
                    toColor="#0070f3"
                    fillClassName="rounded-full shadow-[0_0_6px_rgba(0,112,243,0.45)] duration-500"
                  />
                );
              }}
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
            <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-gray-300 flex items-center gap-2">
              <FileText className="h-4 w-4 text-neon" />
              Notes
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('note')}
              className="inline-flex items-center gap-1 text-[11px] text-gray-400 transition-colors hover:text-neon"
            >
              <span>All Notes</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto noir-scrollbar space-y-2 pr-1">
            {data.pinnedOrRecentNotes.length === 0 ? (
              <div className="flex h-full min-h-[140px] items-center justify-center rounded-xl border border-dashed border-white/10 bg-black/20 text-xs text-gray-500">
                ノートはまだありません
              </div>
            ) : (
              data.pinnedOrRecentNotes.map((note) => (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => onSelectNote(note)}
                  className="w-full text-left rounded-xl border border-white/5 bg-black/30 px-3 py-2.5 transition-all hover:border-neon/30 hover:bg-white/[0.06]"
                >
                  <div className="flex items-center gap-1.5">
                    {note.is_pinned && (
                      <Pin className="h-3 w-3 shrink-0 text-neon" />
                    )}
                    <span className="truncate text-xs font-semibold text-gray-100">
                      {note.title || 'Untitled Note'}
                    </span>
                  </div>
                  {note.content && (
                    <p className="mt-1 truncate text-[11px] text-gray-500">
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
