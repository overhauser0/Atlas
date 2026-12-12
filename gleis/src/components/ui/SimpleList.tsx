import React from 'react';
import { ChevronRight } from 'lucide-react';
import { Task } from '@/types';
import { getStatusColor } from '@/utils/task';
import { getDateShortString } from '@atlas/shared/date';
import { NEST_DROP_TARGET_CLASS } from '@/hooks/useTaskNestDrag';

export interface SimpleListProps {
  tasks: Task[];
  onTaskClick: (task: Task) => void;
  highlightedTaskId?: string | null;
  getItemDropProps?: (task: Task) => Partial<React.HTMLAttributes<HTMLElement>>;
}

export default function SimpleList({
  tasks,
  onTaskClick,
  highlightedTaskId,
  getItemDropProps,
}: SimpleListProps) {
  if (!tasks || tasks.length === 0) {
    return (
      <div className="text-center p-6 text-sm text-fg-faint bg-inset-subtle rounded-xl border border-line-subtle">
        No tasks found.
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {tasks.map((task) => {
        const fkwList: string[] = task.fkw || [];
        const isNestTarget = highlightedTaskId === task.id;
        const dropProps = getItemDropProps ? getItemDropProps(task) : {};

        return (
          <div
            key={task.id}
            role="button"
            tabIndex={0}
            onClick={() => onTaskClick(task)}
            onKeyDown={(e) => {
              if (
                (e.key === 'Enter' || e.key === ' ') &&
                e.target === e.currentTarget
              ) {
                e.preventDefault();
                onTaskClick(task);
              }
            }}
            {...dropProps}
            className={`w-full group text-left cursor-pointer p-3 rounded-lg border border-transparent hover:border-line hover:bg-surface-subtle transition-all ${
              isNestTarget ? NEST_DROP_TARGET_CLASS : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="shrink-0 flex items-center justify-center">
                  <span
                    className={`h-2 w-2 rounded-full transition-colors ${getStatusColor(task.status)}`}
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div
                    className={`flex items-center gap-2 min-w-0 ${
                      task.note ? 'mb-0.5' : ''
                    }`}
                  >
                    <span className="text-sm font-medium text-fg-secondary truncate group-hover:text-fg transition-colors">
                      {task.title || 'Untitled'}
                    </span>

                    {fkwList.length > 0 && (
                      <div className="flex items-center gap-1 shrink-0 overflow-hidden">
                        {fkwList.map((kw, idx) => (
                          <span
                            key={idx}
                            className="text-[9px] px-1.5 py-0.5 rounded border border-line text-fg-muted bg-surface-subtle truncate max-w-20"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {task.note && (
                    <p className="text-xs text-fg-subtle truncate max-w-full">
                      {task.note}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-mono text-fg-faint group-hover:text-fg-muted transition-colors">
                  {getDateShortString(task.start_date)}
                </span>
                <ChevronRight className="w-4 h-4 text-fg-faint opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
