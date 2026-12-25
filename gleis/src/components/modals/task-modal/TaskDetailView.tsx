'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlignLeft,
  ArrowDownToLine,
  Briefcase,
  Calendar,
  CheckSquare,
  ChevronDown,
  Code2,
  ExternalLink,
  FileText,
  FolderKanban,
  Hourglass,
  ImagePlus,
  Info,
  Leaf,
  ListTodo,
  Loader2,
  Maximize2,
  Minimize2,
  PenLine,
  PictureInPicture2,
  RefreshCw,
  Save,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type { Task } from '@/types';
import { resolveTaskLink } from '@/utils/scheme';
import { formatDurationMinutes } from '@/utils/task';
import { getChecklistStats } from '@atlas/shared/markdown';
import { ALLOWED_MEDIA_ACCEPT } from '@atlas/shared/media';
import { useLocalPieceImageUpload } from '@atlas/shared/hooks/useLocalPieceImageUpload';
import { useMarkdownAssist } from '@atlas/shared/hooks/useMarkdownAssist';
import {
  PIECE_NOTE_MAX_LENGTH,
  fetchPieceBlocks,
  type NotionBlock,
} from '@atlas/shared/notion';
import type { PieceShareAction } from '@atlas/shared/share';
import SimpleList from '@/components/ui/SimpleList';
import SlashCommandMenu from '@/components/ui/SlashCommandMenu';
import WysiwygEditor from '@/components/ui/WysiwygEditor';
import { useToast } from '@/components/ui/Toast';
import NotionBodyViewer from './NotionBodyViewer';
import ShareMenuButton from './ShareMenuButton';
import TaskMoreMenuButton from './TaskMoreMenuButton';
import TaskScheduleSection from './TaskScheduleSection';
import TaskDurationSection from './TaskDurationSection';

const PIECE_AREAS = ['Work', 'Life'] as const;
const PIECE_TYPES = ['Task', 'Event', 'Note', 'Memo'] as const;

export type DetailBodyViewMode = 'wysiwyg' | 'markdown';
type DetailTimeTab = 'schedule' | 'duration';
type DetailInfoTab = 'note' | 'child';

export interface TaskEditFormState {
  id: string;
  title: string;
  area: 'Work' | 'Life';
  status: Task['status'];
  start_date: string | null;
  start_time: string | null;
  end_date: string | null;
  end_time: string | null;
  type: string;
  topics: string[];
  fkw: string[];
  note: string;
  body: string;
  url: string;
  source: string;
  parent_id: string | null;
  duration_minutes: number | null;
}

interface TaskDetailViewProps {
  internalMode: 'create' | 'edit';
  task?: Partial<Task> | null;
  editForm: TaskEditFormState;
  setEditForm: React.Dispatch<React.SetStateAction<TaskEditFormState>>;
  childTasks: Task[];
  onSelectChildTask: (task: Task) => void;
  onOpenProjectModal?: (task: Partial<Task>) => void;
  isExistingNotionPiece: boolean;
  isExistingLocalPiece: boolean;
  noteLength: number;
  isNoteTooLong: boolean;
  hasInvalidSchedule: boolean;
  isSaving: boolean;
  isMovingNoteToBody: boolean;
  bodyViewMode: DetailBodyViewMode;
  onChangeBodyViewMode: (mode: DetailBodyViewMode) => void;
  bodySyncKey: string;
  onEditorOverlayOpenChange: (isOpen: boolean) => void;
  isBodyFullscreen: boolean;
  onToggleBodyFullscreen: (next: boolean) => void;
  isPipSupported: boolean;
  isActiveInPip: boolean;
  onOpenBodyPip: () => void;
  onFocusBodyPip: () => void;
  onReturnFromBodyPip: () => void;
  isFormattingBody: boolean;
  isLoadingLocalBody: boolean;
  localBodyError: string;
  onRefreshLocalBody: () => void;
  detailBodyTextareaRef: React.RefObject<HTMLTextAreaElement>;
  handleFormatDetailBody: () => Promise<void>;
  handleInsertDetailBodyChecklist: () => void;
  handleMoveNoteToBody: () => Promise<void>;
  notionBlocks: NotionBlock[] | null;
  isLoadingBlocks: boolean;
  blocksError: string;
  onRefreshBlocks: () => void;
  shareActions: PieceShareAction[];
  isShareMenuOpen: boolean;
  setIsShareMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  shareMenuRef: React.RefObject<HTMLDivElement>;
  isMoreMenuOpen: boolean;
  setIsMoreMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  moreMenuRef: React.RefObject<HTMLDivElement>;
  setIsStatusMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onExitDetailMode: () => void;
  onOpenUrl: (url: string, closeAfter?: boolean) => void;
  onSave: () => Promise<void>;
  onClose: () => void;
  onSendToPC?: (url: string) => void;
  onSendToDevice?: (
    deviceId: string,
    deviceName: string,
    pieceId: string,
    source: 'NOTION' | 'LOCAL',
  ) => void;
  onOpenFocusModal: (task: Partial<Task>) => void;
  onDuplicate: () => void;
  onOpenParentSelector: () => void;
  onOpenPresetModal: () => void;
  onPromote: () => Promise<void>;
  onDemote: () => Promise<void>;
  onDelete: () => Promise<void>;
  renderStatusSelect: () => React.ReactNode;
  sharedSubModals: React.ReactNode;
  dialogRef: React.RefObject<HTMLDivElement>;
}

export default function TaskDetailView({
  internalMode,
  task,
  editForm,
  setEditForm,
  childTasks,
  onSelectChildTask,
  onOpenProjectModal,
  isExistingNotionPiece,
  isExistingLocalPiece,
  noteLength,
  isNoteTooLong,
  hasInvalidSchedule,
  isSaving,
  isMovingNoteToBody,
  bodyViewMode,
  onChangeBodyViewMode,
  bodySyncKey,
  onEditorOverlayOpenChange,
  isBodyFullscreen,
  onToggleBodyFullscreen,
  isPipSupported,
  isActiveInPip,
  onOpenBodyPip,
  onFocusBodyPip,
  onReturnFromBodyPip,
  isFormattingBody,
  isLoadingLocalBody,
  localBodyError,
  onRefreshLocalBody,
  detailBodyTextareaRef,
  handleFormatDetailBody,
  handleInsertDetailBodyChecklist,
  handleMoveNoteToBody,
  notionBlocks,
  isLoadingBlocks,
  blocksError,
  onRefreshBlocks,
  shareActions,
  isShareMenuOpen,
  setIsShareMenuOpen,
  shareMenuRef,
  isMoreMenuOpen,
  setIsMoreMenuOpen,
  moreMenuRef,
  setIsStatusMenuOpen,
  onExitDetailMode,
  onOpenUrl,
  onSave,
  onClose,
  onSendToPC,
  onSendToDevice,
  onOpenFocusModal,
  onDuplicate,
  onOpenParentSelector,
  onOpenPresetModal,
  onPromote,
  onDemote,
  onDelete,
  renderStatusSelect,
  sharedSubModals,
  dialogRef,
}: TaskDetailViewProps) {
  const { addToast } = useToast();
  const [timeTab, setTimeTab] = useState<DetailTimeTab>('schedule');
  const [infoTab, setInfoTab] = useState<DetailInfoTab>('note');

  useEffect(() => {
    setTimeTab('schedule');
    setInfoTab('note');
  }, [editForm.id]);

  const completedChildCount = useMemo(
    () => childTasks.filter((t) => t.status === 'Done').length,
    [childTasks],
  );

  const formattedDurationBadge =
    editForm.duration_minutes !== null
      ? formatDurationMinutes(editForm.duration_minutes)
      : '';

  const {
    isUploading: isUploadingBodyImage,
    isDragOver: isBodyImageDragOver,
    fileInputRef: bodyImageFileInputRef,
    handlePaste: handleBodyPaste,
    handleDragOver: handleBodyDragOver,
    handleDragLeave: handleBodyDragLeave,
    handleDrop: handleBodyDrop,
    handleFileInputChange: handleBodyImageFileChange,
    openFilePicker: openBodyImagePicker,
  } = useLocalPieceImageUpload({
    pieceId: isExistingLocalPiece ? editForm.id : null,
    value: editForm.body,
    onChange: (nextBody) =>
      setEditForm((prev) => ({ ...prev, body: nextBody })),
    textareaRef: detailBodyTextareaRef,
    disabled:
      isLoadingLocalBody ||
      isFormattingBody ||
      isActiveInPip ||
      bodyViewMode !== 'markdown' ||
      editForm.source !== 'LOCAL',
    onUploaded: () => addToast('画像をアップロードしました', 'info'),
    onError: (message) => addToast(message, 'alert'),
  });

  const bodyAssist = useMarkdownAssist({
    value: editForm.body,
    onChange: (nextBody) =>
      setEditForm((prev) => ({ ...prev, body: nextBody })),
    textareaRef: detailBodyTextareaRef,
    disabled:
      isLoadingLocalBody ||
      isFormattingBody ||
      isActiveInPip ||
      bodyViewMode !== 'markdown' ||
      editForm.source !== 'LOCAL',
    onInsertImage: openBodyImagePicker,
  });

  const checklistStats = useMemo(
    () => getChecklistStats(editForm.body),
    [editForm.body],
  );

  const canPopOutPip =
    isPipSupported && isExistingLocalPiece && !isActiveInPip;

  const isSaveDisabled =
    isSaving ||
    isMovingNoteToBody ||
    isFormattingBody ||
    isLoadingLocalBody ||
    hasInvalidSchedule ||
    isNoteTooLong;

  const renderLocalBodyToolbarControls = (mode: 'detail' | 'fullscreen') => (
    <div className="flex items-center gap-1.5 flex-wrap">
      <div className="flex items-center bg-inset p-0.5 rounded-xl border border-line">
        <button
          type="button"
          onClick={() => onChangeBodyViewMode('wysiwyg')}
          disabled={isFormattingBody || isLoadingLocalBody || isActiveInPip}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-60 ${
            bodyViewMode === 'wysiwyg'
              ? 'bg-neon/20 text-neon'
              : 'text-fg-muted hover:text-fg-secondary'
          }`}
          title="WYSIWYG 編集モード"
        >
          <PenLine className="w-3 h-3" />
          <span className={mode === 'fullscreen' ? 'hidden min-[420px]:inline' : ''}>
            WYSIWYG
          </span>
        </button>
        <button
          type="button"
          onClick={() => onChangeBodyViewMode('markdown')}
          disabled={isFormattingBody || isLoadingLocalBody || isActiveInPip}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-60 ${
            bodyViewMode === 'markdown'
              ? 'bg-surface-strong text-fg'
              : 'text-fg-muted hover:text-fg-secondary'
          }`}
          title="Markdown ソース編集モード"
        >
          <Code2 className="w-3 h-3" />
          <span className={mode === 'fullscreen' ? 'hidden min-[420px]:inline' : ''}>
            Markdown
          </span>
        </button>
      </div>

      {isExistingLocalPiece && !isActiveInPip && (
        <button
          type="button"
          onClick={onRefreshLocalBody}
          disabled={isLoadingLocalBody}
          className="p-1.5 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-lg transition-colors disabled:opacity-40"
          title="本文を再読み込み"
          aria-label="本文を再読み込み"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${
              isLoadingLocalBody ? 'animate-spin text-neon' : ''
            }`}
          />
        </button>
      )}

      {canPopOutPip && (
        <button
          type="button"
          onClick={onOpenBodyPip}
          disabled={isLoadingLocalBody || isFormattingBody}
          className="p-1.5 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-lg transition-colors disabled:opacity-40"
          title="最前面ミニウィンドウ (PiP) で開く"
          aria-label="最前面ミニウィンドウで開く"
        >
          <PictureInPicture2 className="w-3.5 h-3.5" />
        </button>
      )}

      {mode === 'detail' && !isActiveInPip && (
        <button
          type="button"
          onClick={() => onToggleBodyFullscreen(true)}
          disabled={isLoadingLocalBody}
          className="p-1.5 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-lg transition-colors disabled:opacity-40"
          title="Body をフルウィンドウ表示"
          aria-label="Body をフルウィンドウ表示"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  const renderLocalBodyContent = (variant: 'card' | 'fullscreen') => {
    const isFull = variant === 'fullscreen';

    if (isActiveInPip) {
      return (
        <div
          key="detail-body-pip-lock"
          className="flex flex-1 min-h-[280px] flex-col items-center justify-center gap-4 rounded-2xl border border-neon/25 bg-inset px-6 py-10 text-center"
        >
          <div className="rounded-2xl border border-neon/30 bg-neon/10 p-3 text-neon">
            <PictureInPicture2 className="h-6 w-6" />
          </div>
          <div className="space-y-1 max-w-sm">
            <p className="text-sm font-bold text-fg">
              最前面ミニウィンドウ (PiP) で編集中
            </p>
            <p className="text-xs leading-relaxed text-fg-muted">
              二重編集による上書きを防ぐため、この欄はロックしています。変更は小窓側で自動保存されます。
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={onReturnFromBodyPip}
              className="inline-flex items-center gap-1.5 rounded-xl bg-neon px-3.5 py-2 text-xs font-bold text-on-accent shadow-accent-sm hover:brightness-110 transition-all"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>ここへ戻して編集する</span>
            </button>
            <button
              type="button"
              onClick={onFocusBodyPip}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3.5 py-2 text-xs font-semibold text-fg-secondary hover:bg-surface-hover hover:text-fg transition-colors"
            >
              <PictureInPicture2 className="h-3.5 w-3.5" />
              <span>小窓にフォーカス</span>
            </button>
          </div>
        </div>
      );
    }

    if (isLoadingLocalBody) {
      return (
        <div
          key="detail-body-loading"
          className={`flex flex-1 min-h-[280px] items-center gap-2 px-4 py-8 text-xs text-fg-muted justify-center ${
            isFull ? 'bg-canvas' : 'rounded-2xl border border-line bg-inset'
          }`}
        >
          <Loader2 className="w-4 h-4 animate-spin text-neon" />
          <span>本文を読み込み中...</span>
        </div>
      );
    }

    if (localBodyError) {
      return (
        <div
          key="detail-body-error"
          className={`flex items-center justify-between gap-2 border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-status-danger ${
            isFull ? 'm-4 rounded-xl' : 'rounded-xl'
          }`}
        >
          <span>{localBodyError}</span>
          <button
            type="button"
            onClick={onRefreshLocalBody}
            className="rounded-lg border border-red-400/40 px-2.5 py-1 text-xs font-semibold hover:bg-red-500/20"
          >
            再試行
          </button>
        </div>
      );
    }

    if (bodyViewMode === 'wysiwyg') {
      return (
        <div
          key="detail-body-wysiwyg"
          className={`flex flex-1 flex-col ${
            isFull ? 'min-h-0' : 'min-h-[360px] md:min-h-0'
          }`}
        >
          <WysiwygEditor
            initialMarkdown={editForm.body}
            contentKey={bodySyncKey}
            onChangeMarkdown={(nextBody) =>
              setEditForm((prev) => ({ ...prev, body: nextBody }))
            }
            pieceId={isExistingLocalPiece ? editForm.id : null}
            disabled={isLoadingLocalBody || isFormattingBody}
            variant={variant}
            onToast={addToast}
            onOverlayOpenChange={onEditorOverlayOpenChange}
          />
        </div>
      );
    }

    return (
      <div
        key="detail-body-markdown"
        className={`relative flex flex-1 flex-col overflow-hidden transition-colors ${
          isFull
            ? `min-h-0 ${
                isBodyImageDragOver
                  ? 'bg-neon/5 ring-1 ring-inset ring-neon'
                  : 'bg-canvas'
              }`
            : `min-h-[360px] md:min-h-0 rounded-2xl border bg-inset ${
                isBodyImageDragOver ? 'border-neon bg-neon/5' : 'border-line'
              }`
        }`}
      >
        {/* Markdown 専用ツールバー（WysiwygEditor のツールバーと揃えた高さ・スタイル） */}
        <div className="shrink-0 border-b border-line bg-surface-subtle/70">
          <div
            role="toolbar"
            aria-label="Markdown ツールバー"
            className="flex items-center gap-0.5 overflow-x-auto px-2.5 py-2 noir-scrollbar-hidden"
          >
            <input
              ref={bodyImageFileInputRef}
              type="file"
              accept={ALLOWED_MEDIA_ACCEPT}
              multiple
              onChange={handleBodyImageFileChange}
              className="hidden"
              aria-hidden="true"
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleInsertDetailBodyChecklist}
              disabled={isLoadingLocalBody || isFormattingBody}
              title="チェックリスト行を挿入 (- [ ])"
              aria-label="本文にチェックリスト行を挿入"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors disabled:pointer-events-none disabled:opacity-35"
            >
              <ListTodo className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={openBodyImagePicker}
              disabled={
                isLoadingLocalBody || isFormattingBody || isUploadingBodyImage
              }
              title="画像をアップロードして挿入（貼り付け・D&D対応 / 最大10MB）"
              aria-label="本文に画像を挿入"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors disabled:pointer-events-none disabled:opacity-35"
            >
              {isUploadingBodyImage ? (
                <Loader2 className="h-4 w-4 animate-spin text-neon" />
              ) : (
                <ImagePlus className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => void handleFormatDetailBody()}
              disabled={
                isFormattingBody ||
                isMovingNoteToBody ||
                isLoadingLocalBody ||
                isUploadingBodyImage ||
                !editForm.body.trim()
              }
              title="Markdown を整形 (Prettier)"
              aria-label="本文の Markdown を整形"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors disabled:pointer-events-none disabled:opacity-35"
            >
              <Sparkles
                className={`h-4 w-4 ${
                  isFormattingBody ? 'animate-pulse text-neon' : ''
                }`}
              />
            </button>
          </div>
        </div>

        <div className="relative flex flex-1 flex-col min-h-0">
          <textarea
            ref={detailBodyTextareaRef}
            id="gleis-detail-body-textarea"
            value={editForm.body}
            onChange={bodyAssist.handleChange}
            onKeyDown={bodyAssist.handleKeyDown}
            onSelect={bodyAssist.handleSelect}
            onBlur={bodyAssist.handleBlur}
            onCompositionStart={bodyAssist.handleCompositionStart}
            onCompositionEnd={bodyAssist.handleCompositionEnd}
            onPaste={(e) => {
              handleBodyPaste(e);
              bodyAssist.handlePaste(e);
            }}
            onDragOver={handleBodyDragOver}
            onDragLeave={handleBodyDragLeave}
            onDrop={handleBodyDrop}
            placeholder="Markdown で本文を記入...（行頭 / コマンド・Tab インデント・Ctrl+B/K・画像貼付対応）"
            className="w-full flex-1 resize-none bg-transparent p-4 font-mono text-sm leading-relaxed text-fg placeholder:text-fg-faint focus:outline-none noir-scrollbar"
          />
          <SlashCommandMenu
            menu={bodyAssist.slashMenu}
            onSelect={bodyAssist.selectSlashItem}
            onHover={bodyAssist.setActiveSlashIndex}
          />
        </div>

        {isUploadingBodyImage && (
          <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1.5 rounded-lg border border-neon/30 bg-canvas/90 px-2.5 py-1 text-[11px] font-medium text-neon backdrop-blur-sm">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>画像をアップロード中...</span>
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // Full-Window Body Mode (Zen / Compact Window Friendly)
  // ============================================================================
  if (isBodyFullscreen && editForm.source === 'LOCAL' && !isActiveInPip) {
    return (
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-body-fullscreen-title"
        tabIndex={-1}
        data-disable-view-shortcuts="true"
        className="fixed inset-0 z-50 flex flex-col bg-canvas text-fg focus:outline-none"
      >
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line bg-surface-elevated px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-neon" />
            <h2
              id="task-body-fullscreen-title"
              className="truncate text-xs sm:text-sm font-bold text-fg"
              title={editForm.title || '詳細編集'}
            >
              {editForm.title ||
                (internalMode === 'edit' ? '詳細編集' : '新規作成')}
            </h2>
            <span className="hidden md:inline font-mono text-[11px] text-fg-subtle shrink-0">
              {editForm.body.length.toLocaleString()} chars
            </span>
            {checklistStats && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-line bg-inset px-1.5 py-0.5 font-mono text-[11px] text-fg-muted shrink-0">
                <CheckSquare className="h-3 w-3 text-neon" />
                {checklistStats.checked}/{checklistStats.total}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {renderLocalBodyToolbarControls('fullscreen')}

            <button
              type="button"
              onClick={() => void onSave()}
              disabled={isSaveDisabled}
              title="Save Task (Ctrl+Enter)"
              className="bg-neon text-on-accent font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-xs shadow-accent-sm hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Save</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleBodyFullscreen(false)}
              className="p-1.5 text-fg-muted hover:text-fg bg-surface-subtle hover:bg-surface-hover rounded-lg transition-colors shrink-0"
              title="詳細画面へ戻る (Esc)"
              aria-label="詳細画面へ戻る"
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {renderLocalBodyContent('fullscreen')}
        </main>

        {sharedSubModals}
      </div>
    );
  }

  const headerLink = resolveTaskLink(editForm.url);

  const detailIcon =
    editForm.type === 'Event' ? (
      <Calendar className="w-5 h-5" />
    ) : editForm.type === 'Note' || editForm.type === 'Memo' ? (
      <FileText className="w-5 h-5" />
    ) : (
      <CheckSquare className="w-5 h-5" />
    );

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-detail-modal-title"
      tabIndex={-1}
      data-disable-view-shortcuts="true"
      className="fixed inset-0 z-50 flex flex-col bg-canvas/95 backdrop-blur-xl text-fg focus:outline-none"
    >
      <div className="flex h-full w-full flex-col overflow-hidden px-4 pt-3.5 md:px-6 md:pt-5 md:pb-5">
        {/* Header */}
        <header className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-3.5 shrink-0">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="rounded-xl border border-neon/25 bg-neon/10 p-2 text-neon shrink-0">
              {detailIcon}
            </div>
            <div className="min-w-0">
              <h2
                id="task-detail-modal-title"
                className="truncate text-base md:text-lg font-bold text-fg"
              >
                {editForm.title ||
                  (internalMode === 'edit' ? '詳細編集' : '新規作成')}
              </h2>
              <p className="text-[11px] font-medium text-fg-subtle">
                {editForm.source === 'NOTION' ? 'Notion Piece' : 'Local Piece'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {headerLink &&
              (headerLink.kind === 'external-anchor' ? (
                <a
                  href={headerLink.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="リンクを開く"
                  title={`リンクを開く (${headerLink.url})`}
                  className="noir-icon-btn inline-flex items-center justify-center"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenUrl(headerLink.url, headerLink.shouldCloseDetailModal);
                  }}
                  aria-label="リンクを開く"
                  title={`リンクを開く (${headerLink.url})`}
                  className="noir-icon-btn"
                >
                  <ExternalLink className="h-4 w-4" />
                </button>
              ))}

            <button
              type="button"
              onClick={onExitDetailMode}
              aria-label="コンパクト表示に戻す"
              title="コンパクト表示に戻す (Ctrl+I)"
              className="noir-icon-btn"
            >
              <Minimize2 className="h-4 w-4" />
            </button>

            <ShareMenuButton
              actions={shareActions}
              isOpen={isShareMenuOpen}
              menuRef={shareMenuRef}
              onToggle={() => {
                setIsMoreMenuOpen(false);
                setIsStatusMenuOpen(false);
                setIsShareMenuOpen((prev) => !prev);
              }}
              onCloseMenu={() => setIsShareMenuOpen(false)}
              onSendToPC={onSendToPC}
              onSendToDevice={onSendToDevice}
              onAfterSendToPC={onClose}
              iconClassName="h-4 w-4"
            />

            {internalMode === 'edit' && task?.id && (
              <TaskMoreMenuButton
                source={editForm.source}
                isOpen={isMoreMenuOpen}
                menuRef={moreMenuRef}
                onToggle={() => {
                  setIsShareMenuOpen(false);
                  setIsStatusMenuOpen(false);
                  setIsMoreMenuOpen((prev) => !prev);
                }}
                onCloseMenu={() => setIsMoreMenuOpen(false)}
                onOpenFocus={() => onOpenFocusModal(task)}
                onDuplicate={onDuplicate}
                onOpenParentSelector={onOpenParentSelector}
                onOpenPresetModal={onOpenPresetModal}
                onPromote={() => void onPromote()}
                onDemote={() => void onDemote()}
                onDelete={() => void onDelete()}
                iconClassName="h-4 w-4"
              />
            )}

            <button
              type="button"
              onClick={() => void onSave()}
              disabled={isSaveDisabled}
              title="Save Task (Ctrl+Enter)"
              className="bg-neon text-on-accent font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 text-xs md:text-sm shadow-accent-md hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Save</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="noir-icon-btn"
              title="閉じる (Esc)"
              aria-label="閉じる"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Body: Full-width 2-pane responsive grid */}
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto noir-scrollbar md:overflow-hidden">
          <div className="grid w-full flex-1 grid-cols-1 gap-4 pb-10 md:h-full md:grid-cols-[360px_minmax(0,1fr)] lg:grid-cols-[400px_minmax(0,1fr)] md:gap-5 md:overflow-hidden md:pb-0">
            {/* Left Pane: Card 1 (Basic Info), Card 2 (Schedule / Duration), Card 3 (Note / Child) */}
            <div className="space-y-4 md:overflow-y-auto noir-scrollbar md:pr-1">
              {/* Card 1: Basic Info */}
              <section className="rounded-2xl border border-line bg-surface-faint p-5 space-y-4">
                <input
                  type="text"
                  value={editForm.title}
                  onChange={(e) =>
                    setEditForm({ ...editForm, title: e.target.value })
                  }
                  placeholder="Task title..."
                  aria-label="Title"
                  className="w-full bg-transparent font-bold text-xl text-fg placeholder:text-fg-faint focus:outline-none border-b border-line focus:border-neon pb-2 transition-colors"
                />

                {internalMode === 'create' && (
                  <div className="flex gap-2 p-1 bg-inset rounded-xl border border-line">
                    {(['LOCAL', 'NOTION'] as const).map((src) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() =>
                          setEditForm({ ...editForm, source: src })
                        }
                        className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold tracking-[0.2em] transition-all ${
                          editForm.source === src
                            ? 'bg-surface-hover text-fg shadow-sm'
                            : 'text-fg-subtle hover:text-fg-secondary'
                        }`}
                      >
                        {src}
                      </button>
                    ))}
                  </div>
                )}

                {/* Status */}
                <div className="space-y-1.5 min-w-0">
                  <span className="text-[11px] font-semibold text-fg-muted">
                    Status
                  </span>
                  {renderStatusSelect()}
                </div>

                {/* Area & Type Selectors */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1.5 min-w-0">
                    <label
                      htmlFor="gleis-detail-area-select"
                      className="block text-[11px] font-semibold text-fg-muted"
                    >
                      Area
                    </label>
                    <div className="relative">
                      {editForm.area === 'Work' ? (
                        <Briefcase className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-status-info" />
                      ) : (
                        <Leaf className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-status-success" />
                      )}
                      <select
                        id="gleis-detail-area-select"
                        aria-label="Area"
                        value={editForm.area}
                        onChange={(e) =>
                          setEditForm({
                            ...editForm,
                            area: e.target.value === 'Life' ? 'Life' : 'Work',
                          })
                        }
                        className="w-full appearance-none rounded-xl border border-line bg-inset py-3 pl-9 pr-8 text-sm font-medium text-fg transition-colors hover:border-line-strong focus:border-neon focus:outline-none"
                      >
                        {PIECE_AREAS.map((area) => (
                          <option
                            key={area}
                            value={area}
                            className="bg-popover text-fg"
                          >
                            {area}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                    </div>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <label
                      htmlFor="gleis-detail-type-select"
                      className="block text-[11px] font-semibold text-fg-muted"
                    >
                      Type
                    </label>
                    <div className="relative">
                      <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                      <select
                        id="gleis-detail-type-select"
                        aria-label="Type"
                        value={editForm.type || 'Task'}
                        onChange={(e) =>
                          setEditForm({ ...editForm, type: e.target.value })
                        }
                        className="w-full appearance-none rounded-xl border border-line bg-inset py-3 pl-9 pr-8 text-sm font-medium text-fg transition-colors hover:border-line-strong focus:border-neon focus:outline-none"
                      >
                        {PIECE_TYPES.map((pieceType) => (
                          <option
                            key={pieceType}
                            value={pieceType}
                            className="bg-popover text-fg"
                          >
                            {pieceType}
                          </option>
                        ))}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                    </div>
                  </div>
                </div>
              </section>

              {/* Card 2: Schedule / Duration Tabs */}
              <section className="rounded-2xl border border-line bg-surface-faint p-5 space-y-4">
                <div
                  role="tablist"
                  aria-label="Schedule and Duration"
                  className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-inset p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={timeTab === 'schedule'}
                    onClick={() => setTimeTab('schedule')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-bold transition-all ${
                      timeTab === 'schedule'
                        ? 'bg-surface-hover text-fg shadow-sm'
                        : 'text-fg-subtle hover:text-fg-secondary'
                    }`}
                  >
                    <Calendar
                      className={`h-3.5 w-3.5 ${
                        timeTab === 'schedule' ? 'text-neon' : ''
                      }`}
                    />
                    <span>Schedule</span>
                    {hasInvalidSchedule && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-status-danger"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={timeTab === 'duration'}
                    onClick={() => setTimeTab('duration')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-bold transition-all ${
                      timeTab === 'duration'
                        ? 'bg-surface-hover text-fg shadow-sm'
                        : 'text-fg-subtle hover:text-fg-secondary'
                    }`}
                  >
                    <Hourglass
                      className={`h-3.5 w-3.5 ${
                        timeTab === 'duration' ? 'text-neon' : ''
                      }`}
                    />
                    <span>Duration</span>
                    {formattedDurationBadge && (
                      <span className="rounded-md bg-neon/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neon">
                        {formattedDurationBadge}
                      </span>
                    )}
                  </button>
                </div>

                <div role="tabpanel">
                  {timeTab === 'schedule' ? (
                    <TaskScheduleSection
                      embedded
                      startDate={editForm.start_date}
                      startTime={editForm.start_time}
                      endDate={editForm.end_date}
                      endTime={editForm.end_time}
                      onChange={(updates) =>
                        setEditForm((prev) => ({ ...prev, ...updates }))
                      }
                    />
                  ) : (
                    <TaskDurationSection
                      embedded
                      durationMinutes={editForm.duration_minutes}
                      onChange={(durationMinutes) =>
                        setEditForm((prev) => ({
                          ...prev,
                          duration_minutes: durationMinutes,
                        }))
                      }
                    />
                  )}
                </div>
              </section>

              {/* Card 3: Note / Child Tabs */}
              <section className="rounded-2xl border border-line bg-surface-faint p-5 flex flex-col gap-3">
                <div
                  role="tablist"
                  aria-label="Note and Child Tasks"
                  className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-inset p-1 shrink-0"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={infoTab === 'note'}
                    onClick={() => setInfoTab('note')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-bold transition-all ${
                      infoTab === 'note'
                        ? 'bg-surface-hover text-fg shadow-sm'
                        : 'text-fg-subtle hover:text-fg-secondary'
                    }`}
                  >
                    <AlignLeft
                      className={`h-3.5 w-3.5 ${
                        infoTab === 'note' ? 'text-neon' : ''
                      }`}
                    />
                    <span>Note</span>
                    {isNoteTooLong && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-status-danger"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={infoTab === 'child'}
                    onClick={() => setInfoTab('child')}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 px-2 text-xs font-bold transition-all ${
                      infoTab === 'child'
                        ? 'bg-surface-hover text-fg shadow-sm'
                        : 'text-fg-subtle hover:text-fg-secondary'
                    }`}
                  >
                    <FolderKanban
                      className={`h-3.5 w-3.5 ${
                        infoTab === 'child' ? 'text-neon' : ''
                      }`}
                    />
                    <span>Child</span>
                    {childTasks.length > 0 && (
                      <span className="rounded-md bg-neon/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-neon">
                        {childTasks.length}
                      </span>
                    )}
                  </button>
                </div>

                <div role="tabpanel" className="flex flex-col gap-2.5">
                  {infoTab === 'note' ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                        <span
                          className={`font-mono text-[11px] ${
                            isNoteTooLong
                              ? 'text-status-danger font-bold'
                              : noteLength >= 800
                                ? 'text-status-warning'
                                : 'text-fg-subtle'
                          }`}
                        >
                          {noteLength} / {PIECE_NOTE_MAX_LENGTH}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(isExistingNotionPiece ||
                            editForm.source === 'LOCAL') &&
                            editForm.note.trim() && (
                              <button
                                type="button"
                                onClick={() => void handleMoveNoteToBody()}
                                disabled={
                                  isMovingNoteToBody ||
                                  isFormattingBody ||
                                  isLoadingLocalBody ||
                                  isActiveInPip
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-neon/35 bg-neon/10 px-2.5 py-1 text-xs font-semibold text-status-info hover:bg-neon/20 disabled:opacity-50 transition-colors"
                                title={
                                  isActiveInPip
                                    ? '最前面ミニウィンドウで編集中は、詳細モーダルへ戻してから移動できます'
                                    : isExistingNotionPiece
                                      ? 'Note を Markdown ブロックに変換して Notion 本文へ移動し、Note 欄を空にします'
                                      : 'Note を本文（Body）の末尾へ追記し、Note 欄を空にします'
                                }
                              >
                                {isMovingNoteToBody ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <ArrowDownToLine className="w-3.5 h-3.5" />
                                )}
                                <span>Bodyへ移動</span>
                              </button>
                            )}
                        </div>
                      </div>
                      <textarea
                        id="gleis-detail-note-textarea"
                        aria-label="Note"
                        rows={4}
                        value={editForm.note}
                        onChange={(e) =>
                          setEditForm({ ...editForm, note: e.target.value })
                        }
                        placeholder="Add a note..."
                        className={`w-full resize-y rounded-xl border bg-inset px-3.5 py-2.5 text-sm leading-relaxed text-fg placeholder:text-fg-faint focus:outline-none noir-scrollbar ${
                          isNoteTooLong
                            ? 'border-red-500/60 focus:border-red-400'
                            : 'border-line focus:border-neon'
                        }`}
                      />
                      {isNoteTooLong && (
                        <p role="alert" className="text-xs text-status-danger">
                          メモは{PIECE_NOTE_MAX_LENGTH}文字以内で入力してください。
                          {isExistingNotionPiece || editForm.source === 'LOCAL'
                            ? '「Bodyへ移動」で本文へ退避できます。'
                            : ''}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2 text-[11px] text-fg-subtle">
                        <span className="font-mono">
                          {childTasks.length > 0
                            ? `${completedChildCount} / ${childTasks.length} Done`
                            : '0 tasks'}
                        </span>
                        {internalMode === 'edit' &&
                          task?.id &&
                          onOpenProjectModal && (
                            <button
                              type="button"
                              onClick={() => onOpenProjectModal(task)}
                              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-subtle px-2 py-1 text-[11px] font-semibold text-fg-muted hover:border-neon/40 hover:bg-surface-hover hover:text-fg transition-colors"
                              title="Project Workspace を開く"
                            >
                              <FolderKanban className="h-3 w-3 text-status-info" />
                              <span>Workspace</span>
                            </button>
                          )}
                      </div>
                      <div className="max-h-72 overflow-y-auto noir-scrollbar">
                        <SimpleList
                          tasks={childTasks}
                          onTaskClick={onSelectChildTask}
                        />
                      </div>
                    </>
                  )}
                </div>
              </section>
            </div>

            {/* Right Pane: Body (WYSIWYG / Markdown or Notion Blocks) */}
            <div className="flex min-h-0 flex-1 flex-col md:overflow-hidden">
              {editForm.source === 'LOCAL' && (
                <section className="rounded-2xl border border-line bg-surface-faint p-4 md:p-5 flex min-h-0 flex-1 flex-col gap-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
                    <div className="flex items-center gap-2.5">
                      <FileText className="w-3.5 h-3.5 text-neon" />
                      <span className="noir-label">Body</span>
                      <span className="font-mono text-[11px] text-fg-subtle">
                        {editForm.body.length.toLocaleString()} chars
                      </span>
                      {checklistStats && !isActiveInPip && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-line bg-inset px-1.5 py-0.5 font-mono text-[11px] text-fg-muted">
                          <CheckSquare className="h-3 w-3 text-neon" />
                          {checklistStats.checked}/{checklistStats.total}
                        </span>
                      )}
                    </div>
                    {renderLocalBodyToolbarControls('detail')}
                  </div>

                  {renderLocalBodyContent('card')}
                </section>
              )}

              {isExistingNotionPiece && (
                <div className="min-h-0 flex-1 overflow-y-auto noir-scrollbar">
                  <NotionBodyViewer
                    blocks={notionBlocks}
                    isLoading={isLoadingBlocks}
                    error={blocksError}
                    onRefresh={onRefreshBlocks}
                    onFetchChildren={(blockId) =>
                      fetchPieceBlocks(blockId, { depth: 1 })
                    }
                  />
                </div>
              )}

              {internalMode === 'create' && editForm.source === 'NOTION' && (
                <div className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface-faint px-4 py-3 text-xs text-fg-muted">
                  <Info className="w-4 h-4 shrink-0 text-neon" />
                  <span>
                    保存後に Notion 本文の閲覧が利用できるようになります。
                  </span>
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      {sharedSubModals}
    </div>
  );
}
