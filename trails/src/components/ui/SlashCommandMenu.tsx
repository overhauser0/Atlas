'use client';

import { useEffect, useRef } from 'react';
import type { SlashCommandItem } from '@atlas/shared/markdownEditor';
import type { SlashMenuState } from '@atlas/shared/hooks/useMarkdownAssist';

interface SlashCommandMenuProps {
  menu: SlashMenuState;
  onSelect: (item: SlashCommandItem) => void;
  onHover: (index: number) => void;
}

export default function SlashCommandMenu({
  menu,
  onSelect,
  onHover,
}: SlashCommandMenuProps) {
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!menu.isOpen) return;
    activeItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [menu.isOpen, menu.activeIndex]);

  if (!menu.isOpen || menu.items.length === 0) return null;

  return (
    <div
      role="listbox"
      aria-label="Markdown コマンド"
      style={{ top: menu.position.top, left: menu.position.left }}
      className="absolute z-40 w-64 overflow-hidden rounded-2xl border border-gray-200 bg-white/95 shadow-xl backdrop-blur-md"
    >
      <div className="max-h-60 overflow-y-auto p-1 trails-scrollbar">
        {menu.items.map((item, index) => {
          const isActive = index === menu.activeIndex;
          return (
            <button
              key={item.id}
              ref={isActive ? activeItemRef : null}
              type="button"
              role="option"
              aria-selected={isActive}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => onHover(index)}
              onClick={() => onSelect(item)}
              className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                isActive
                  ? 'bg-primary-50 text-gray-900'
                  : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-6 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-[11px] font-bold ${
                  isActive
                    ? 'border-primary-200 bg-white text-primary-700'
                    : 'border-gray-200 bg-gray-50 text-gray-500'
                }`}
              >
                {item.badge}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold">
                  {item.label}
                </span>
                <span className="block truncate text-[10px] text-gray-400">
                  {item.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between border-t border-gray-100 bg-gray-50/90 px-3 py-1 text-[10px] text-gray-400">
        <span>↑↓ 選択</span>
        <span>Enter 挿入</span>
        <span>Esc 閉じる</span>
      </div>
    </div>
  );
}
