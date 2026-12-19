'use client';

import type { RefObject } from 'react';
import { FilePenLine, HardDrive, Maximize2, X } from 'lucide-react';
import type { Task } from '@/types';
import type { PieceShareAction } from '@atlas/shared/share';
import ShareMenuButton from './ShareMenuButton';
import TaskMoreMenuButton from './TaskMoreMenuButton';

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
  onOpenWysiwygModal?: () => void;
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
  onDemote: () => void;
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
  onOpenWysiwygModal,
  onSendToPC,
  onSendToDevice,
  onOpenFocusModal,
  onOpenParentSelector,
  onOpenPresetModal,
  onDelete,
  onPromote,
  onDemote,
  onDuplicate,
}: TaskModalHeaderProps) {
  const isEditingExistingTask = internalMode === 'edit' && Boolean(task?.id);
  const canOpenWysiwyg =
    isEditingExistingTask && source === 'LOCAL' && Boolean(onOpenWysiwygModal);

  return (
    <div className="flex items-center gap-2">
      <div className="flex flex-1 items-center gap-3">
        <h2 className="text-lg font-bold text-fg">
          {internalMode === 'create' ? 'New Task' : 'Edit Task'}
        </h2>
        {internalMode === 'edit' && source === 'LOCAL' && (
          <HardDrive className="w-4 h-4 text-fg-muted" />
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

      {canOpenWysiwyg && (
        <button
          type="button"
          onClick={onOpenWysiwygModal}
          className={`noir-icon-btn ${task?.has_body ? 'text-neon hover:text-neon' : ''}`}
          title="WYSIWYG本文エディタを開く"
          aria-label="WYSIWYG本文エディタを開く"
        >
          <FilePenLine className="w-5 h-5" />
        </button>
      )}

      <button
        type="button"
        onClick={onEnterDetailMode}
        className="noir-icon-btn"
        title="詳細画面 (Ctrl+I)"
        aria-label="詳細画面"
      >
        <Maximize2 className="w-5 h-5" />
      </button>

      {isEditingExistingTask && task && (
        <TaskMoreMenuButton
          source={source}
          isOpen={isMoreMenuOpen}
          menuRef={moreMenuRef}
          onToggle={onToggleMoreMenu}
          onCloseMenu={onCloseMoreMenu}
          onOpenFocus={() => onOpenFocusModal(task)}
          onDuplicate={onDuplicate}
          onOpenParentSelector={onOpenParentSelector}
          onOpenPresetModal={onOpenPresetModal}
          onPromote={onPromote}
          onDemote={onDemote}
          onDelete={onDelete}
          iconClassName="w-5 h-5"
        />
      )}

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
