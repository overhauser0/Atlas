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
      className="noir-subglass absolute z-40 w-64 overflow-hidden rounded-xl border border-line-strong bg-popover/95 shadow-2xl backdrop-blur-xl"
    >
      <div className="max-h-60 overflow-y-auto p-1 noir-scrollbar">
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
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                isActive
                  ? 'bg-neon/15 text-fg'
                  : 'text-fg-secondary hover:bg-surface-hover'
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-6 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-[11px] font-bold ${
                  isActive
                    ? 'border-neon/40 bg-neon/15 text-neon'
                    : 'border-line bg-inset text-fg-muted'
                }`}
              >
                {item.badge}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold">
                  {item.label}
                </span>
                <span className="block truncate text-[10px] text-fg-subtle">
                  {item.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between border-t border-line-subtle bg-inset/80 px-2.5 py-1 text-[10px] text-fg-subtle">
        <span>↑↓ 選択</span>
        <span>Enter 挿入</span>
        <span>Esc 閉じる</span>
      </div>
    </div>
  );
}
