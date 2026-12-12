'use client';
import React, { useMemo, useState } from 'react';
import { SubTaskProgressMap, Task } from '@/types';
import { ArrowRight, ExternalLink, Award } from 'lucide-react';
import {
  getStatusColor,
  sortTasksByStatus,
  getNotionLinkById,
} from '@/utils/task';
import { getCalendarDateKey, getDateFullString } from '@atlas/shared/date';
import DateSelector from '@/components/ui/DateSelector';
import FAB from '@/components/ui/FAB';
import Card from '@/components/ui/Card';
import { IconButton } from '@/components/ui/IconButton';
import SimpleList from '@/components/ui/SimpleList';
import TaskBadges from '@/components/ui/TaskBadges';
import {
  NEST_DROP_TARGET_CLASS,
  useTaskNestDrag,
} from '@/hooks/useTaskNestDrag';

interface DailyViewProps {
  tasks: Task[];
  subTaskMap: SubTaskProgressMap;
  openTaskModal: (task?: Partial<Task>) => void;
  onNestTask: (childId: string, targetParentId: string) => Promise<void>;
  completedTasks: Task[];
  wrapperTasks: Task[];
  onOpenStats: () => void;
}

export default function DailyView({
  tasks,
  subTaskMap,
  completedTasks,
  wrapperTasks,
  openTaskModal,
  onNestTask,
  onOpenStats,
}: DailyViewProps) {
  // 1. 日付選択のステート（デフォルトは今日）
  const [targetDate, setTargetDate] = useState(new Date());
  const {
    draggingTaskId,
    nestTargetTaskId,
    getDragSourceProps,
    getDropTargetProps,
  } = useTaskNestDrag({ onNestTask });

  // 選択された日付のJST文字列 (YYYY-MM-DD)
  const targetDateString = useMemo(() => {
    return getDateFullString(targetDate, 'hyphen');
  }, [targetDate]);

  // 選択した日のタスク（完了していないもの）をフィルタリング
  const targetTasks = tasks.filter(
    (task) =>
      getCalendarDateKey(task.start_date) === targetDateString &&
      task.status !== 'Done',
  );
  const sortedTargetTasks = sortTasksByStatus(targetTasks);

  // 選択した日の完了済みタスク
  const completedTargetTasks = completedTasks.filter(
    (task) =>
      getCalendarDateKey(task.start_date) === targetDateString &&
      task.status === 'Done',
  );

  return (
    <div className="px-4 animate-fade-in flex-1 flex flex-col h-full min-h-0 relative">
      {/* --- 1. 日付選択 --- */}
      <div className="shrink-0 mb-6">
        <DateSelector currentDate={targetDate} onChange={setTargetDate} />
      </div>

      {/* --- 2. メインコンテンツ (2カラムレイアウト) --- */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-6 lg:gap-8">
        {/* 【左カラム】: メインタスクリスト */}
        <section className="order-2 flex-1 flex flex-col min-h-0 min-w-0">
          <div className="flex-1 flex flex-col min-h-0 min-w-0">
            <h2 className="shrink-0 text-sm font-bold tracking-widest text-fg-subtle uppercase mb-4 flex items-center gap-2">
              Daily Tasks
              <span className="bg-surface-hover text-fg-secondary px-2 py-0.5 rounded-full text-xs">
                {sortedTargetTasks.length}
              </span>
            </h2>

            <div className="flex-1 overflow-y-auto noir-scrollbar pr-2 pb-24 grid gap-3 content-start">
              {sortedTargetTasks.length === 0 ? (
                <div className="p-8 rounded-2xl bg-surface-subtle border border-line-subtle text-center text-fg-subtle text-sm">
                  No tasks for this day. Take a rest!
                </div>
              ) : (
                sortedTargetTasks.map((task) => {
                  const countData = subTaskMap[task.id];
                  const isDragging = draggingTaskId === task.id;
                  const isNestTarget = nestTargetTaskId === task.id;
                  return (
                    <Card
                      key={task.id}
                      size="sm"
                      hoverable
                      onClick={() => openTaskModal(task)}
                      {...getDragSourceProps(task.id)}
                      {...getDropTargetProps(task.id)}
                      className={`flex items-center justify-between group cursor-grab active:cursor-grabbing ${
                        isDragging ? 'opacity-30 scale-[0.98]' : ''
                      } ${isNestTarget ? NEST_DROP_TARGET_CLASS : ''}`}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div
                          className={`noir-dot ${getStatusColor(task.status)}`}
                        />
                        <div className="text-base font-medium text-fg-secondary group-hover:text-fg transition-colors truncate">
                          {task.title}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 md:gap-2 shrink-0">
                        <TaskBadges
                          hasParent={Boolean(task.parent_id)}
                          subTaskProgress={countData}
                        />
                        {task.source === 'NOTION' && (
                          <IconButton
                            icon={<ExternalLink />}
                            href={getNotionLinkById(task.id)}
                            target="_blank"
                          />
                        )}
                        <div className="p-2">
                          <ArrowRight className="w-5 h-5 text-fg-faint group-hover:text-neon transition-all md:-translate-x-2 group-hover:translate-x-0" />
                        </div>
                      </div>
                    </Card>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* 【右カラム】: ステータス ＆ 情報パネル */}
        <aside className="order-1 lg:order-2 shrink-0 lg:w-92 flex min-h-0 flex-col">
          <h2 className="hidden lg:flex shrink-0 text-sm font-bold tracking-widest text-fg-subtle uppercase mb-4  items-center gap-2">
            Info
          </h2>
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <Card
              size="sm"
              hoverable
              onClick={onOpenStats}
              className="flex items-center justify-between group"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`p-2 rounded-lg transition-colors duration-500 ${
                    completedTargetTasks.length > 0
                      ? 'bg-neon/10 text-neon'
                      : 'bg-surface-subtle text-fg-subtle'
                  }`}
                >
                  <Award className="w-5 h-5" />
                </div>
                <span className="text-xs font-bold tracking-widest uppercase text-fg-muted group-hover:text-fg-secondary transition-colors">
                  Cleared Today
                </span>
              </div>
              <span
                className={`text-2xl transition-colors duration-500 ${
                  completedTargetTasks.length > 0
                    ? 'text-fg font-black'
                    : 'text-fg-faint font-bold'
                }`}
              >
                {completedTargetTasks.length}
              </span>
            </Card>
            <div className="mt-3 hidden min-h-0 flex-1 flex-col lg:flex">
              <h2 className="shrink-0 text-sm font-bold tracking-widest text-fg-subtle uppercase mb-4 flex items-center gap-2">
                Project
              </h2>
              <div className="min-h-0 flex-1 overflow-y-auto noir-scrollbar rounded-xl border border-line-subtle bg-inset-subtle p-1">
                <SimpleList
                  tasks={wrapperTasks}
                  onTaskClick={(task) => openTaskModal(task)}
                  highlightedTaskId={nestTargetTaskId}
                  getItemDropProps={(task) => getDropTargetProps(task.id)}
                />
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* --- 3. FAB --- */}
      <FAB onClick={() => openTaskModal({ start_date: targetDateString })} />
    </div>
  );
}
