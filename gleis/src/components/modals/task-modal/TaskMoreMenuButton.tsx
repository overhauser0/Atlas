'use client';

import type { RefObject } from 'react';
import {
  ClipboardList,
  Copy,
  Flame,
  FolderKanban,
  MoreHorizontal,
  SquareArrowUp,
  Trash2,
} from 'lucide-react';

interface TaskMoreMenuButtonProps {
  source: string;
  isOpen: boolean;
  menuRef: RefObject<HTMLDivElement>;
  onToggle: () => void;
  onCloseMenu: () => void;
  onOpenFocus: () => void;
  onDuplicate: () => void;
  onOpenParentSelector: () => void;
  onOpenPresetModal: () => void;
  onPromote: () => void;
  onDelete: () => void;
  iconClassName?: string;
}

export default function TaskMoreMenuButton({
  source,
  isOpen,
  menuRef,
  onToggle,
  onCloseMenu,
  onOpenFocus,
  onDuplicate,
  onOpenParentSelector,
  onOpenPresetModal,
  onPromote,
  onDelete,
  iconClassName = 'w-5 h-5',
}: TaskMoreMenuButtonProps) {
  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={onToggle}
        className={`noir-icon-btn ${isOpen ? 'bg-white/10 text-white' : ''}`}
        title="その他"
        aria-label="その他"
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        <MoreHorizontal className={iconClassName} />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="noir-subglass absolute right-0 w-48 z-60 mt-2 py-1.5 rounded-xl"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseMenu();
              onOpenFocus();
            }}
            className="w-full text-left px-4 py-3 text-sm text-amber-500 hover:bg-white/10 flex items-center gap-3 transition-colors"
          >
            <Flame className="w-4 h-4" />
            集中モード
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseMenu();
              onDuplicate();
            }}
            className="w-full text-left px-4 py-3 text-sm text-blue-400 hover:bg-white/10 flex items-center gap-3 transition-colors"
          >
            <Copy className="w-4 h-4" />
            複製
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseMenu();
              onOpenParentSelector();
            }}
            className="w-full text-left px-4 py-3 text-sm text-violet-400 hover:bg-white/10 flex items-center gap-3 transition-colors border-t border-white/5"
          >
            <FolderKanban className="w-4 h-4 text-violet-400" />
            プロジェクト設定
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseMenu();
              onOpenPresetModal();
            }}
            className="w-full text-left px-4 py-3 text-sm text-cyan-400 hover:bg-white/10 flex items-center gap-3 transition-colors"
          >
            <ClipboardList className="w-4 h-4" />
            プリセットを追加
          </button>
          {source === 'LOCAL' && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCloseMenu();
                onPromote();
              }}
              className="w-full text-left px-4 py-3 text-sm text-green-400 hover:bg-white/10 flex items-center gap-3 transition-colors border-t border-white/5"
              title="Notionに昇格 (Ctrl+P)"
            >
              <SquareArrowUp className="w-4 h-4" />
              Notionに昇格
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCloseMenu();
              onDelete();
            }}
            className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-white/10 flex items-center gap-3 transition-colors border-t border-white/5"
            title="削除 (Delete)"
          >
            <Trash2 className="w-4 h-4" />
            削除
          </button>
        </div>
      )}
    </div>
  );
}
