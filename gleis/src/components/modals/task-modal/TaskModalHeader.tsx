'use client';

import type { RefObject } from 'react';
import {
  ClipboardList,
  Copy,
  Flame,
  FolderKanban,
  HardDrive,
  Maximize2,
  MoreHorizontal,
  SquareArrowUp,
  Trash2,
  X,
} from 'lucide-react';
import type { Task } from '@/types';
import type { PieceShareAction } from '@atlas/shared/share';
import ShareMenuButton from './ShareMenuButton';

interface TaskModalHeaderProps {
  internalMode: 'create' | 'edit';
  source: string;
  task: Partial<Task> | null;
  shareActions: PieceShareAction[];
  isShareMenuOpen: boolean;
  shareMenuRef: RefObject<HTMLDivElement>;
  onToggleShareMenu: () => void;
  onCloseShareMenu: () => void;
  isMoreMenuOpen: boolean;
  moreMenuRef: RefObject<HTMLDivElement>;
  onToggleMoreMenu: () => void;
  onCloseMoreMenu: () => void;
  onClose: () => void;
  onEnterDetailMode: () => void;
  onSendToPC?: (url: string) => void;
  onSendToDevice?: (
    deviceId: string,
    deviceName: string,
    pieceId: string,
    source: 'NOTION' | 'LOCAL',
  ) => void;
  onOpenFocusModal: (task: Partial<Task>) => void;
  onOpenParentSelector: () => void;
  onOpenPresetModal: () => void;
  onDelete: () => void;
  onPromote: () => void;
  onDuplicate: () => void;
}

export default function TaskModalHeader({
  internalMode,
  source,
  task,
  shareActions,
  isShareMenuOpen,
  shareMenuRef,
  onToggleShareMenu,
  onCloseShareMenu,
  isMoreMenuOpen,
  moreMenuRef,
  onToggleMoreMenu,
  onCloseMoreMenu,
  onClose,
  onEnterDetailMode,
  onSendToPC,
  onSendToDevice,
  onOpenFocusModal,
  onOpenParentSelector,
  onOpenPresetModal,
  onDelete,
  onPromote,
  onDuplicate,
}: TaskModalHeaderProps) {
  const isEditingExistingTask = internalMode === 'edit' && Boolean(task?.id);

  return (
    <div className="flex items-center gap-2">
      <div className="flex flex-1 items-center gap-3">
        <h2 className="text-lg font-bold text-white">
          {internalMode === 'create' ? 'New Task' : 'Edit Task'}
        </h2>
        {internalMode === 'edit' && source === 'LOCAL' && (
          <HardDrive className="w-4 h-4 text-gray-400" />
        )}
      </div>

      <ShareMenuButton
        actions={shareActions}
        isOpen={isShareMenuOpen}
        menuRef={shareMenuRef}
        onToggle={onToggleShareMenu}
        onCloseMenu={onCloseShareMenu}
        onSendToPC={onSendToPC}
        onSendToDevice={onSendToDevice}
        onAfterSendToPC={onClose}
        iconClassName="w-5 h-5"
      />

      {internalMode === 'edit' && task && (
        <button
          type="button"
          onClick={() => onOpenFocusModal(task)}
          className="noir-icon-btn hidden md:flex"
          title="Focus"
          aria-label="Focus"
        >
          <Flame className="w-5 h-5 text-amber-500" />
        </button>
      )}

      <div className="relative" ref={moreMenuRef}>
        <button
          type="button"
          onClick={onToggleMoreMenu}
          className={`noir-icon-btn ${isMoreMenuOpen ? 'bg-white/10 text-white' : ''}`}
          title="その他"
          aria-label="その他"
          aria-haspopup="menu"
          aria-expanded={isMoreMenuOpen}
        >
          <MoreHorizontal className="w-5 h-5" />
        </button>

        {isMoreMenuOpen && (
          <div
            role="menu"
            className="noir-subglass absolute right-0 w-48 z-60 mt-2 py-1.5 rounded-xl"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCloseMoreMenu();
                onEnterDetailMode();
              }}
              className="w-full text-left px-4 py-3 text-sm text-sky-400 hover:bg-white/10 flex items-center gap-3 transition-colors"
            >
              <Maximize2 className="w-4 h-4" />
              詳細編集
            </button>

            {isEditingExistingTask && (
              <>
                {task && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseMoreMenu();
                      onOpenFocusModal(task);
                    }}
                    className="w-full text-left px-4 py-3 text-sm text-amber-500 hover:bg-white/10 flex items-center gap-3 transition-colors border-t border-white/5 md:hidden"
                  >
                    <Flame className="w-4 h-4" />
                    Focus
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onCloseMoreMenu();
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
                    onCloseMoreMenu();
                    onOpenPresetModal();
                  }}
                  className="w-full text-left px-4 py-3 text-sm text-cyan-400 hover:bg-white/10 flex items-center gap-3 transition-colors"
                >
                  <ClipboardList className="w-4 h-4" />
                  プリセットを追加
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onCloseMoreMenu();
                    onDelete();
                  }}
                  className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-white/10 flex items-center gap-3 transition-colors"
                  title="削除 (Delete)"
                >
                  <Trash2 className="w-4 h-4" />
                  削除
                </button>
                {source === 'LOCAL' && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCloseMoreMenu();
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
                    onCloseMoreMenu();
                    onDuplicate();
                  }}
                  className="w-full text-left px-4 py-3 text-sm text-blue-400 hover:bg-white/10 flex items-center gap-3 transition-colors border-t border-white/5"
                >
                  <Copy className="w-4 h-4" />
                  複製
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onClose}
        className="noir-icon-btn"
        title="閉じる (Esc)"
      >
        <X className="w-5 h-5" />
      </button>
    </div>
  );
}
