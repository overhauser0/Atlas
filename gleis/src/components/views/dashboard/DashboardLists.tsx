'use client';

import React from 'react';
import { Check, Clock, Play, Plus, Video } from 'lucide-react';
import { SubTaskProgressMap, Task } from '@/types';
import { getDateShortString } from '@atlas/shared/date';
import { getStatusColor } from '@/utils/task';
import { formatTaskTimeRange, isTaskHappeningNow } from '@/utils/dashboard';
import { NEST_DROP_TARGET_CLASS } from '@/hooks/useTaskNestDrag';
import { isPlainActivationKey } from '@/utils/keyboard';
import ProgressBar from '@/components/ui/ProgressBar';
import TaskBadges from '@/components/ui/TaskBadges';

type DragDropGetter = (
  task: Task,
) => Partial<React.HTMLAttributes<HTMLElement>>;

const handleRowKeyDown = (
  e: React.KeyboardEvent<HTMLElement>,
  onActivate: () => void,
) => {
  if (isPlainActivationKey(e) && e.target === e.currentTarget) {
    e.preventDefault();
    onActivate();
  }
};

interface DashboardQueueListProps {
  tasks: Task[];
  now: Date;
  todayKey: string;
  queueFilter: string;
  completingIds: Record<string, boolean>;
  subTaskMap: SubTaskProgressMap;
  draggingTaskId: string | null;
  nestTargetTaskId: string | null;
  getDragProps: DragDropGetter;
  getDropProps: DragDropGetter;
  onTaskClick: (task: Task) => void;
  onAddTodayTask: (todayKey: string) => void;
  onCompleteClick: (
    e: React.MouseEvent<HTMLButtonElement>,
    task: Task,
  ) => void;
  onStartFocus: (task: Task) => void;
}

export function DashboardQueueList({
  tasks,
  now,
  todayKey,
  queueFilter,
  completingIds,
  subTaskMap,
  draggingTaskId,
  nestTargetTaskId,
  getDragProps,
  getDropProps,
  onTaskClick,
  onAddTodayTask,
  onCompleteClick,
  onStartFocus,
}: DashboardQueueListProps) {
  if (tasks.length === 0) {
    return (
      <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-inset-subtle px-4 text-center">
        <p className="text-sm text-fg-muted">
          {queueFilter === 'done'
            ? '今日完了したタスクはまだありません'
            : 'この条件に一致する今日のタスクはありません'}
        </p>
        {queueFilter !== 'done' && (
          <button
            type="button"
            onClick={() => onAddTodayTask(todayKey)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3 py-1.5 text-xs text-fg-secondary transition-colors hover:border-neon/40 hover:text-fg"
          >
            <Plus className="h-3.5 w-3.5 text-neon" />
            <span>今日のタスクを追加</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {tasks.map((task) => {
        const isDone = task.status === 'Done';
        const happeningNow = !isDone && isTaskHappeningNow(task, now);
        const isCompleting = Boolean(completingIds[task.id]);
        const isDragging = draggingTaskId === task.id;
        const isNestTarget = nestTargetTaskId === task.id;
        const dragProps = getDragProps(task);
        const dropProps = getDropProps(task);
        const isDraggable = Boolean(dragProps.draggable);
        const timeRange = formatTaskTimeRange(task.start_time, task.end_time);
        const isMeeting = (task.topics || []).includes('Meeting');
        const otherTopics = (task.topics || [])
          .filter((topic) => topic !== 'Meeting')
          .slice(0, 2);
        const hasSubtitle = Boolean(
          timeRange || isMeeting || otherTopics.length > 0,
        );

        const toneClass = happeningNow
          ? 'border-emerald-400/35 bg-emerald-500/10 hover:bg-emerald-500/15'
          : isDone
            ? 'border-line-subtle bg-surface-faint opacity-70 hover:opacity-100'
            : 'border-line-subtle bg-inset-subtle hover:border-neon/30 hover:bg-surface-subtle';

        return (
          <div
            key={task.id}
            role="button"
            tabIndex={0}
            onClick={() => onTaskClick(task)}
            onKeyDown={(e) => handleRowKeyDown(e, () => onTaskClick(task))}
            {...dragProps}
            {...dropProps}
            className={`w-full group text-left px-3.5 py-3 rounded-xl border transition-all ${
              isDraggable
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-pointer'
            } ${toneClass} ${isDragging ? 'opacity-30 scale-[0.98]' : ''} ${
              isNestTarget ? NEST_DROP_TARGET_CLASS : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {isDone ? (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-status-success">
                    <Check className="h-3 w-3" />
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={isCompleting}
                    onClick={(e) => onCompleteClick(e, task)}
                    title="完了にする"
                    aria-label={`${task.title}を完了にする`}
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-all ${
                      isCompleting
                        ? 'border-neon bg-neon/20 text-neon animate-pulse'
                        : 'border-line-strong bg-surface-subtle text-transparent hover:border-emerald-400 hover:bg-emerald-500/20 hover:text-status-success'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                  </button>
                )}

                <div className="shrink-0 flex items-center justify-center">
                  <span
                    className={`h-2 w-2 rounded-full transition-colors ${getStatusColor(task.status)}`}
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={
                        isDone
                          ? 'truncate text-sm font-medium line-through text-fg-muted'
                          : 'truncate text-sm font-medium text-fg group-hover:text-fg transition-colors'
                      }
                    >
                      {task.title || 'Untitled'}
                    </span>

                    {happeningNow && (
                      <span className="shrink-0 rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-status-success">
                        NOW
                      </span>
                    )}
                  </div>

                  {hasSubtitle && (
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {timeRange && (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-neon">
                          <Clock className="h-3 w-3" />
                          {timeRange}
                        </span>
                      )}
                      {isMeeting && (
                        <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-status-info">
                          <Video className="h-2.5 w-2.5" />
                          Meeting
                        </span>
                      )}
                      {otherTopics.map((topic) => (
                        <span
                          key={topic}
                          className="rounded bg-surface-subtle px-1.5 py-0.5 text-[10px] text-fg-muted"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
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
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-line bg-surface-subtle text-fg-muted opacity-75 transition-all hover:border-neon/50 hover:bg-neon/20 hover:text-fg group-hover:opacity-100"
                  >
                    <Play className="h-3 w-3 fill-current" />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface DashboardCompactTaskListProps {
  tasks: Task[];
  tone?: 'default' | 'amber';
  listClassName?: string;
  draggingTaskId: string | null;
  nestTargetTaskId: string | null;
  getDragProps: DragDropGetter;
  getDropProps: DragDropGetter;
  onTaskClick: (task: Task) => void;
  renderTrailing?: (task: Task) => React.ReactNode;
}

export function DashboardCompactTaskList({
  tasks,
  tone = 'default',
  listClassName = 'space-y-1.5',
  draggingTaskId,
  nestTargetTaskId,
  getDragProps,
  getDropProps,
  onTaskClick,
  renderTrailing,
}: DashboardCompactTaskListProps) {
  const toneClass =
    tone === 'amber'
      ? 'border-amber-500/20 bg-amber-500/[0.06] hover:border-amber-400/40 hover:bg-amber-500/10'
      : 'border-line-subtle bg-inset-subtle hover:border-neon/30 hover:bg-surface-subtle';

  const titleClass =
    tone === 'amber'
      ? 'truncate text-xs font-medium text-fg'
      : 'text-xs font-medium text-fg-secondary group-hover:text-fg transition-colors truncate';

  return (
    <div className={listClassName}>
      {tasks.map((task) => {
        const isDragging = draggingTaskId === task.id;
        const isNestTarget = nestTargetTaskId === task.id;
        const dragProps = getDragProps(task);
        const dropProps = getDropProps(task);
        const isDraggable = Boolean(dragProps.draggable);
        const trailing = renderTrailing?.(task);

        return (
          <div
            key={task.id}
            role="button"
            tabIndex={0}
            onClick={() => onTaskClick(task)}
            onKeyDown={(e) => handleRowKeyDown(e, () => onTaskClick(task))}
            {...dragProps}
            {...dropProps}
            className={`w-full group text-left px-3 py-2 rounded-xl border transition-all ${
              isDraggable
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-pointer'
            } ${toneClass} ${isDragging ? 'opacity-30 scale-[0.98]' : ''} ${
              isNestTarget ? NEST_DROP_TARGET_CLASS : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="shrink-0 flex items-center justify-center">
                  <span
                    className={`h-1.5 w-1.5 rounded-full transition-colors ${getStatusColor(task.status)}`}
                  />
                </div>
                <span className={titleClass}>{task.title || 'Untitled'}</span>
              </div>
              {trailing && (
                <div className="flex items-center gap-2 shrink-0">
                  {trailing}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface DashboardProjectListProps {
  projects: Task[];
  subTaskMap: SubTaskProgressMap;
  nestTargetTaskId: string | null;
  getDropProps: DragDropGetter;
  onOpenProject: (project: Task) => void;
}

export function DashboardProjectList({
  projects,
  subTaskMap,
  nestTargetTaskId,
  getDropProps,
  onOpenProject,
}: DashboardProjectListProps) {
  if (projects.length === 0) {
    return (
      <div className="flex h-full min-h-[140px] items-center justify-center rounded-xl border border-dashed border-line bg-inset-subtle text-xs text-fg-subtle">
        進行中のプロジェクトはありません
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {projects.map((project) => {
        const progress = subTaskMap[project.id];
        const percent =
          progress && progress.total > 0
            ? Math.round((progress.done / progress.total) * 100)
            : 0;
        const isNestTarget = nestTargetTaskId === project.id;
        const dropProps = getDropProps(project);

        return (
          <div
            key={project.id}
            role="button"
            tabIndex={0}
            onClick={() => onOpenProject(project)}
            onKeyDown={(e) => handleRowKeyDown(e, () => onOpenProject(project))}
            {...dropProps}
            className={`w-full group text-left cursor-pointer p-3 rounded-xl border border-line-subtle bg-inset-subtle hover:border-neon/35 hover:bg-surface-subtle transition-all ${
              isNestTarget ? NEST_DROP_TARGET_CLASS : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2.5">
              <span className="truncate text-xs font-semibold text-fg">
                {project.title || 'Untitled'}
              </span>
              <span className="font-mono text-[10px] text-fg-muted shrink-0">
                {progress
                  ? `${progress.done}/${progress.total}`
                  : project.start_date
                    ? getDateShortString(project.start_date)
                    : '—'}
              </span>
            </div>

            <div className="mt-2">
              <ProgressBar
                percent={percent}
                fromColor="var(--theme-accent-soft)"
                toColor="var(--theme-accent)"
                fillClassName="rounded-full shadow-accent-sm duration-500"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
