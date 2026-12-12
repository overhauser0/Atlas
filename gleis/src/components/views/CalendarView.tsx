'use client';
import { useState } from 'react';
import { AppSettings, Task } from '@/types';
import { getCalendarDateKey } from '@atlas/shared/date';
import {
  getPieceDateRangeUpdate,
  getStatusColor,
  sortTasksByStatus,
} from '@/utils/task';
import { atlasFetch } from '@atlas/shared/api';
import MonthSelector from '@/components/ui/MonthSelector';
import FAB from '@/components/ui/FAB';
import { useToast } from '@/components/ui/Toast';
import {
  NEST_DROP_TARGET_CLASS,
  useTaskNestDrag,
} from '@/hooks/useTaskNestDrag';

interface Props {
  appSettings: AppSettings;
  setAppSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  tasks: Task[];
  completedTasks: Task[];
  loading: boolean;
  setTasks: React.Dispatch<React.SetStateAction<Task[]>>;
  openTaskModal: (task?: Partial<Task>) => void;
  onNestTask: (childId: string, targetParentId: string) => Promise<void>;
  onOpenStats: (date: Date) => void;
  onSyncStart: () => void;
  onSyncEnd: () => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function CalendarView({
  appSettings,
  setAppSettings,
  tasks,
  completedTasks,
  loading,
  setTasks,
  openTaskModal,
  onNestTask,
  onOpenStats,
  onSyncStart,
  onSyncEnd,
}: Props) {
  const [targetDate, setTargetDate] = useState(new Date());
  const {
    draggingTaskId,
    nestTargetTaskId,
    clearDragState,
    getDragSourceProps,
    getDropTargetProps,
  } = useTaskNestDrag({ onNestTask });
  const { addToast } = useToast();

  // トグルの状態管理（設定に保存）
  const showCompleted = appSettings?.showCompletedInCalendar ?? false;

  // 表示するタスクの結合
  const displayTasks = showCompleted ? [...tasks, ...completedTasks] : tasks;

  // カレンダー計算ロジック
  const year = targetDate.getFullYear();
  const month = targetDate.getMonth();
  const firstDayOfMonth = new Date(year, month, 1);
  const lastDayOfMonth = new Date(year, month + 1, 0);
  const daysInMonth = lastDayOfMonth.getDate();
  const startingDayOfWeek = firstDayOfMonth.getDay();
  const todayDateKey = getCalendarDateKey(new Date());

  // D&D処理
  const onDrop = async (newDateStr: string) => {
    if (!draggingTaskId) return;
    const task = displayTasks.find((t) => t.id === draggingTaskId);

    if (!task || getCalendarDateKey(task.start_date) === newDateStr) {
      clearDragState();
      return;
    }

    const previousTask = task;
    const dateUpdates = getPieceDateRangeUpdate(
      task.start_date,
      task.end_date,
      newDateStr,
    );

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
        throw new Error(`Failed to update task date (${res.status})`);
      }
    } catch (err) {
      console.warn('Calendar drop update failed:', err);
      setTasks((prev) =>
        prev.map((t) => (t.id === previousTask.id ? previousTask : t)),
      );
      addToast('タスクの保存に失敗しました', 'alert');
    } finally {
      onSyncEnd();
    }
  };

  const handleRightClick = (e: React.MouseEvent, dateStr: string) => {
    e.preventDefault();
    openTaskModal && openTaskModal({ start_date: dateStr } as Task);
  };

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* カレンダーヘッダー */}
      <div className="flex items-center justify-between mb-4 px-2">
        <MonthSelector currentDate={targetDate} onChange={setTargetDate} />
      </div>

      {/* 曜日ヘッダー */}
      <div className="grid grid-cols-7 gap-2 mb-2 px-2">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="text-center text-xs font-medium text-fg-subtle uppercase tracking-wider"
          >
            {day}
          </div>
        ))}
      </div>

      {/* カレンダーグリッド */}
      <div className="flex-1 overflow-y-auto px-2 pb-24 noir-scrollbar-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-full w-full text-fg-muted animate-pulse">
            Loading Calendar...
          </div>
        ) : (
          <div className="grid grid-cols-7 gap-2 auto-rows-[minmax(100px,auto)]">
            {/* 前月の余白 */}
            {Array.from({ length: startingDayOfWeek }).map((_, i) => (
              <div
                key={`empty-${i}`}
                className="p-2 rounded-xl border border-transparent bg-surface-faint opacity-50"
              />
            ))}

            {/* 当月の日付 */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

              // この日のタスクをフィルタリング (表示対象のタスク群から)
              const dayTasks = sortTasksByStatus(
                displayTasks.filter(
                  (t) => getCalendarDateKey(t.start_date) === dateStr,
                ),
              );
              const isToday = todayDateKey === dateStr;

              return (
                <div
                  key={day}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => onDrop(dateStr)}
                  onContextMenu={(e) => handleRightClick(e, dateStr)}
                  className={`p-2 rounded-xl border ${isToday ? 'border-neon/50 bg-neon/5' : 'border-line-subtle noir-glass'} flex flex-col gap-1.5 transition-colors hover:border-line min-h-25 overflow-hidden`}
                >
                  <div
                    className={`text-xs font-medium text-right cursor-pointer ${isToday ? 'text-neon' : 'text-fg-muted'}`}
                    title="Open Stats"
                    onClick={() => {
                      onOpenStats(new Date(year, month, day));
                    }}
                  >
                    {day}
                  </div>
                  <div className="flex flex-col gap-0.5 overflow-y-auto noir-scrollbar">
                    {dayTasks.map((task) => {
                      // 完了済みタスクかどうかの判定（opacityを下げたりドラッグ不可にするため）
                      const isCompleted = completedTasks.some(
                        (ct) => ct.id === task.id,
                      );
                      const isNestTarget = nestTargetTaskId === task.id;

                      return (
                        <div
                          key={task.id}
                          {...getDragSourceProps(task.id, !isCompleted)}
                          {...getDropTargetProps(task.id, !isCompleted)}
                          onClick={() => openTaskModal(task)}
                          className={`text-[10px] leading-tight p-1 rounded border border-transparent transition-all truncate flex items-center justify-between gap-1 group 
                            ${isCompleted ? 'opacity-50 cursor-pointer hover:bg-surface-subtle' : 'hover:bg-surface-hover cursor-grab active:cursor-grabbing'} 
                            ${draggingTaskId === task.id ? 'opacity-30' : ''}
                            ${isNestTarget ? NEST_DROP_TARGET_CLASS : ''}`}
                          style={{
                            borderLeftColor: isNestTarget
                              ? undefined
                              : `var(--${task.status.toLowerCase()}-color, #888)`,
                          }}
                        >
                          <div className="flex items-center gap-1 flex-1 min-w-0">
                            <div
                              className={`noir-dot ${getStatusColor(task.status)}`}
                            />
                            <span
                              className={`truncate overflow-hidden ${isCompleted ? 'text-fg-muted line-through' : 'text-fg-secondary'}`}
                            >
                              {task.title}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <FAB onClick={() => openTaskModal()} />
    </div>
  );
}
