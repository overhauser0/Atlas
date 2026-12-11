import React from 'react';
import { ChevronRight } from 'lucide-react';
import { Task } from '@/types';
import { getStatusColor } from '@/utils/task';
import { getDateShortString } from '@atlas/shared/date';
import { NEST_DROP_TARGET_CLASS } from '@/hooks/useTaskNestDrag';

export type SimpleListItemTone = 'default' | 'amber' | 'emerald' | 'muted';

const CARD_TONE_CLASSES: Record<SimpleListItemTone, string> = {
  default:
    'border-white/5 bg-black/30 hover:border-neon/30 hover:bg-white/[0.06]',
  amber:
    'border-amber-500/20 bg-amber-500/[0.06] hover:border-amber-400/40 hover:bg-amber-500/10',
  emerald: 'border-emerald-400/35 bg-emerald-500/10 hover:bg-emerald-500/15',
  muted: 'border-white/5 bg-white/[0.02] opacity-70 hover:opacity-100',
};

export interface SimpleListProps {
  tasks: Task[];
  onTaskClick: (task: Task) => void;
  variant?: 'default' | 'card';
  density?: 'default' | 'compact';
  showStatusDot?: boolean;
  showFkw?: boolean;
  showNote?: boolean;
  showDate?: boolean;
  showChevron?: boolean;
  emptyState?: React.ReactNode;
  listClassName?: string;
  draggingTaskId?: string | null;
  highlightedTaskId?: string | null;
  getItemTone?: (task: Task) => SimpleListItemTone;
  getItemClassName?: (task: Task) => string;
  getTitleClassName?: (task: Task) => string;
  getItemDragProps?: (task: Task) => Partial<React.HTMLAttributes<HTMLElement>>;
  getItemDropProps?: (task: Task) => Partial<React.HTMLAttributes<HTMLElement>>;
  renderLeading?: (task: Task) => React.ReactNode;
  renderTitleSuffix?: (task: Task) => React.ReactNode;
  renderSubtitle?: (task: Task) => React.ReactNode;
  renderTrailing?: (task: Task) => React.ReactNode;
  renderBottom?: (task: Task) => React.ReactNode;
}

export default function SimpleList({
  tasks,
  onTaskClick,
  variant = 'default',
  density = 'default',
  showStatusDot = true,
  showFkw = variant === 'default',
  showNote = variant === 'default',
  showDate = variant === 'default',
  showChevron = variant === 'default',
  emptyState,
  listClassName,
  draggingTaskId,
  highlightedTaskId,
  getItemTone,
  getItemClassName,
  getTitleClassName,
  getItemDragProps,
  getItemDropProps,
  renderLeading,
  renderTitleSuffix,
  renderSubtitle,
  renderTrailing,
  renderBottom,
}: SimpleListProps) {
  if (!tasks || tasks.length === 0) {
    if (emptyState !== undefined) {
      return <>{emptyState}</>;
    }
    return (
      <div className="text-center p-6 text-sm text-gray-600 bg-black/20 rounded-xl border border-white/5">
        No tasks found.
      </div>
    );
  }

  const isCard = variant === 'card';
  const isCompact = density === 'compact';

  const defaultListClass = isCard
    ? isCompact
      ? 'space-y-1.5'
      : 'space-y-2'
    : 'space-y-1';

  const baseRowClass = isCard
    ? `${isCompact ? 'px-3 py-2' : 'px-3.5 py-3'} rounded-xl border transition-all`
    : 'p-3 rounded-lg border border-transparent hover:border-white/10 hover:bg-white/5 transition-all';

  return (
    <div className={listClassName ?? defaultListClass}>
      {tasks.map((task) => {
        const fkwList: string[] = task.fkw || [];
        const isDragging = draggingTaskId === task.id;
        const isNestTarget = highlightedTaskId === task.id;
        const dragProps = getItemDragProps ? getItemDragProps(task) : {};
        const dropProps = getItemDropProps ? getItemDropProps(task) : {};
        const isDraggable = Boolean(dragProps.draggable);

        const leading = renderLeading?.(task);
        const titleSuffix = renderTitleSuffix?.(task);
        const subtitle = renderSubtitle?.(task);
        const trailing = renderTrailing?.(task);
        const bottom = renderBottom?.(task);

        const toneClass = isCard
          ? CARD_TONE_CLASSES[getItemTone?.(task) ?? 'default']
          : '';
        const customRowClass = getItemClassName?.(task) ?? '';
        const customTitleClass = getTitleClassName?.(task);

        const defaultTitleClass = isCard
          ? isCompact
            ? 'text-xs font-medium text-gray-200 group-hover:text-white transition-colors truncate'
            : 'text-sm font-medium text-gray-100 group-hover:text-white transition-colors truncate'
          : 'text-sm font-medium text-gray-200 truncate group-hover:text-white transition-colors';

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
            {...dragProps}
            {...dropProps}
            className={`w-full group text-left ${
              isDraggable
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-pointer'
            } ${baseRowClass} ${toneClass} ${customRowClass} ${
              isDragging ? 'opacity-30 scale-[0.98]' : ''
            } ${isNestTarget ? NEST_DROP_TARGET_CLASS : ''}`}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {leading}

                {showStatusDot && (
                  <div className="shrink-0 flex items-center justify-center">
                    <span
                      className={`${
                        isCompact ? 'h-1.5 w-1.5' : 'h-2 w-2'
                      } rounded-full transition-colors ${getStatusColor(task.status)}`}
                    />
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div
                    className={`flex items-center gap-2 min-w-0 ${
                      !isCard && showNote && task.note ? 'mb-0.5' : ''
                    }`}
                  >
                    <span className={customTitleClass ?? defaultTitleClass}>
                      {task.title || 'Untitled'}
                    </span>

                    {titleSuffix}

                    {showFkw && fkwList.length > 0 && (
                      <div className="flex items-center gap-1 shrink-0 overflow-hidden">
                        {fkwList.map((kw, idx) => (
                          <span
                            key={idx}
                            className="text-[9px] px-1.5 py-0.5 rounded border border-white/10 text-gray-400 bg-white/5 truncate max-w-20"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {subtitle}

                  {showNote && task.note && (
                    <p className="text-xs text-gray-500 truncate max-w-full">
                      {task.note}
                    </p>
                  )}
                </div>
              </div>

              {(trailing || showDate || showChevron) && (
                <div className="flex items-center gap-2 shrink-0">
                  {trailing}
                  {showDate && (
                    <span className="text-xs font-mono text-gray-600 group-hover:text-gray-400 transition-colors">
                      {getDateShortString(task.start_date)}
                    </span>
                  )}
                  {showChevron && (
                    <ChevronRight className="w-4 h-4 text-gray-600 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                  )}
                </div>
              )}
            </div>

            {bottom && <div className="mt-2">{bottom}</div>}
          </div>
        );
      })}
    </div>
  );
}
