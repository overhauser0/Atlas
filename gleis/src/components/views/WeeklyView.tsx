'use client';
import { useMemo } from 'react';
import { ExternalLink } from 'lucide-react';
import { AppSettings, SubTaskProgressMap, Task } from '@/types';
import {
  addCalendarDays,
  getCalendarDateKey,
  getThisWeekMondayDateKey,
} from '@atlas/shared/date';
import { isOverdue } from '@/utils/date';
import { atlasFetch } from '@atlas/shared/api';
import {
  COLUMNS,
  getPieceDateRangeUpdate,
  getStatusColor,
  sortTasksByStatus,
  getNotionLinkById,
} from '@/utils/task';
import Card from '@/components/ui/Card';
import FAB from '@/components/ui/FAB';
import { IconButton } from '@/components/ui/IconButton';
import TaskBadges from '@/components/ui/TaskBadges';
import { useToast } from '@/components/ui/Toast';
import {
  NEST_DROP_TARGET_CLASS,
  useTaskNestDrag,
} from '@/hooks/useTaskNestDrag';

interface Props {
  appSettings: Pick<AppSettings, 'shrinkEmptyPastDays'>;
  tasks: Task[];
  subTaskMap: SubTaskProgressMap;
  loading: boolean;
  setTasks: React.Dispatch<React.SetStateAction<Task[]>>;
  openTaskModal: (task?: Partial<Task>) => void;
  onNestTask: (childId: string, targetParentId: string) => Promise<void>;
  onOpenStats: (date: Date) => void;
  onSyncStart: () => void;
  onSyncEnd: () => void;
}

export default function WeeklyView({
  appSettings,
  tasks,
  subTaskMap,
  loading,
  setTasks,
  openTaskModal,
  onNestTask,
  onOpenStats,
  onSyncStart,
  onSyncEnd,
}: Props) {
  const {
    draggingTaskId,
    nestTargetTaskId,
    clearDragState,
    getDragSourceProps,
    getDropTargetProps,
  } = useTaskNestDrag({ onNestTask });
  const { addToast } = useToast();

  const onDrop = async (newDateStr: string | null) => {
    if (!draggingTaskId || newDateStr === null) {
      clearDragState();
      return;
    }
    const task = tasks.find((t) => t.id === draggingTaskId);
    if (!task) {
      clearDragState();
      return;
    }

    if (task.start_date === newDateStr) {
      clearDragState();
      return;
    }
    const dateUpdates = getPieceDateRangeUpdate(
      task.start_date,
      task.end_date,
      newDateStr,
    );

    const previousTask = task;
    setTasks((prev) =>
      prev.map((t) =>
        t.id === draggingTaskId ? { ...t, ...dateUpdates } : t,
      ),
    );
    clearDragState();

    onSyncStart();
    try {
      const res = await atlasFetch(`/pieces/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...dateUpdates,
          source: task.source,
        }),
      });
      if (!res.ok) {
        throw new Error(`Failed to update task (${res.status})`);
      }
    } catch (err) {
      console.warn('Fetch Error', err);
      setTasks((prev) =>
        prev.map((t) => (t.id === previousTask.id ? previousTask : t)),
      );
      addToast('タスクの保存に失敗しました', 'alert');
    } finally {
      onSyncEnd();
    }
  };

  const weekColumns = useMemo(() => {
    const now = new Date();

    // 今日の日付文字列（YYYY-MM-DD）をJSTで取得
    const todayStr = getCalendarDateKey(now)!;

    // 今週の「月曜日」を取得（週の開始を月曜とする）
    const startOfWeek = getThisWeekMondayDateKey(now);

    // 月曜を起点(0)とした各曜日のオフセット日数
    const dayOffsets: Record<string, number> = {
      Mon: 0,
      Tue: 1,
      Wed: 2,
      Thu: 3,
      Fri: 4,
      Sat: 5,
      Sun: 6,
    };

    return COLUMNS.map((colName) => {
      if (colName === 'Overdue') {
        return {
          name: colName,
          date: null,
          dateStr: null,
          isToday: false,
          isOverdue: true,
        };
      }

      const dateStr = addCalendarDays(startOfWeek, dayOffsets[colName]);
      const [year, month, day] = dateStr.split('-').map(Number);
      const colDate = new Date(year, month - 1, day);

      return {
        name: colName,
        date: colDate,
        dateStr: dateStr,
        isToday: dateStr === todayStr,
        isOverdue: false,
      };
    });
  }, []);

  const handleRightClick = (e: React.MouseEvent, dateStr: string | null) => {
    e.preventDefault();
    if (dateStr) {
      openTaskModal && openTaskModal({ start_date: dateStr } as Task);
    }
  };

  return (
    <>
      <div className="flex-1 overflow-x-auto overflow-y-hidden px-2 snap-x snap-mandatory flex gap-5 pb-2 noir-scrollbar">
        {loading ? (
          <div className="flex items-center justify-center h-full w-full text-fg-muted animate-pulse">
            Loading Tasks...
          </div>
        ) : (
          weekColumns.map((col) => {
            // 1. 完了を除外 & 期限切れをピックアップ
            const filteredTasks = tasks.filter((t) => {
              if (t.status === 'Done') return false;
              if (col.isOverdue) return isOverdue(t.start_date);

              return (
                getCalendarDateKey(t.start_date) === col.dateStr
              );
            });

            // 2. ステータス順でソート
            const colTasks = sortTasksByStatus(filteredTasks);

            const todayIndex = weekColumns.findIndex((c) => c.isToday);
            const colIndex = weekColumns.indexOf(col);
            const shouldShrink =
              appSettings.shrinkEmptyPastDays &&
              todayIndex !== -1 &&
              colIndex <= todayIndex &&
              colTasks.length === 0;

            return (
              <div
                key={col.name}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => onDrop(col.dateStr)}
                onContextMenu={(e) => handleRightClick(e, col.dateStr)}
                className={`${shouldShrink ? 'w-28' : 'w-70'} ${col.isToday ? 'bg-neon/2 rounded-t-2xl' : ''} shrink-0 flex flex-col gap-4 h-full snap-start transition-[width] duration-300`}
              >
                <div
                  className={`text-sm font-medium pb-2 border-b flex justify-between items-center transition-all ${
                    col.isOverdue
                      ? 'text-status-danger border-red-500/30 cursor-default'
                      : `cursor-pointer hover:opacity-70 ${col.isToday ? 'text-neon border-neon/50 hover:brightness-110' : 'text-fg-muted border-glass-border hover:text-fg-secondary'}`
                  }`}
                  title={
                    col.isOverdue
                      ? undefined
                      : `${col.name}のパフォーマンスを見る`
                  }
                  onClick={() => {
                    if (col.isOverdue || !col.date) return;
                    onOpenStats(col.date);
                  }}
                >
                  <span>{col.name}</span>
                  <span className="text-xs bg-surface-hover px-2 py-0.5 rounded-full text-fg-secondary">
                    {colTasks.length}
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto pr-2 pb-12 flex flex-col gap-3 noir-scrollbar">
                  {colTasks.map((task) => {
                    const countData = subTaskMap[task.id];
                    const isNestTarget = nestTargetTaskId === task.id;
                    return (
                      <Card
                        key={task.id}
                        hoverable
                        {...getDragSourceProps(task.id)}
                        {...getDropTargetProps(task.id)}
                        className={`cursor-grab active:cursor-grabbing group flex flex-col gap-3 ${draggingTaskId === task.id ? 'opacity-30 scale-95' : 'opacity-100'} ${isNestTarget ? NEST_DROP_TARGET_CLASS : ''}`}
                      >
                        <div
                          className={`absolute left-0 top-2 bottom-2 w-0.5 rounded-full ${getStatusColor(task.status)} opacity-50`}
                        />
                        <div className="flex items-center gap-2.5">
                          <div className="flex items-center justify-center shrink-0">
                            <span
                              className={`noir-dot ${getStatusColor(task.status)}`}
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium leading-snug truncate">
                              {task.title}
                            </p>
                          </div>
                          {task.source === 'NOTION' && (
                            <IconButton
                              icon={<ExternalLink />}
                              href={getNotionLinkById(task.id, 'notion')}
                              target="_self"
                              iconClassName="w-4 h-4"
                            />
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-auto h-6">
                          <div className="flex flex-wrap items-center gap-1.5 overflow-hidden">
                            <TaskBadges
                              hasParent={Boolean(task.parent_id)}
                              subTaskProgress={countData}
                            />

                            {task.topics?.map((t) => (
                              <span
                                key={t}
                                className="text-[10px] px-2 py-0.5 rounded bg-surface-subtle border border-line text-fg-muted truncate max-w-20"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                          <button
                            onClick={() => openTaskModal(task)}
                            className="text-[10px] font-medium uppercase px-2 py-1 rounded bg-surface-subtle hover:bg-surface-hover text-fg-muted hover:text-fg shrink-0"
                          >
                            Detail
                          </button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      <FAB onClick={() => openTaskModal()} />
    </>
  );
}
