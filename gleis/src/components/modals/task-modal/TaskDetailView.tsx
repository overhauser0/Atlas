'use client';

import React from 'react';
import {
  AlignLeft,
  ArrowDownToLine,
  Briefcase,
  Calendar,
  CheckSquare,
  ChevronDown,
  Eye,
  FileText,
  ImagePlus,
  Info,
  Leaf,
  ListTodo,
  Loader2,
  Minimize2,
  PenLine,
  RefreshCw,
  Save,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type { Task } from '@/types';
import { ALLOWED_MEDIA_ACCEPT } from '@atlas/shared/media';
import { useLocalPieceImageUpload } from '@atlas/shared/hooks/useLocalPieceImageUpload';
import {
  PIECE_NOTE_MAX_LENGTH,
  fetchPieceBlocks,
  type NotionBlock,
} from '@atlas/shared/notion';
import type { PieceShareAction } from '@atlas/shared/share';
import type { MarkdownEditorMode } from '@/hooks/useMarkdownEditor';
import MarkdownPreview from '@/components/ui/MarkdownPreview';
import { useToast } from '@/components/ui/Toast';
import NotionBodyViewer from './NotionBodyViewer';
import ShareMenuButton from './ShareMenuButton';
import TaskMoreMenuButton from './TaskMoreMenuButton';
import TaskScheduleSection from './TaskScheduleSection';
import TaskDurationSection from './TaskDurationSection';

const PIECE_AREAS = ['Work', 'Life'] as const;
const PIECE_TYPES = ['Task', 'Event', 'Note', 'Memo'] as const;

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
  isExistingNotionPiece: boolean;
  isExistingLocalPiece: boolean;
  noteLength: number;
  isNoteTooLong: boolean;
  hasInvalidSchedule: boolean;
  isMovingNoteToBody: boolean;
  noteEditorMode: MarkdownEditorMode;
  setNoteEditorMode: (mode: MarkdownEditorMode) => void;
  isFormattingNote: boolean;
  detailNoteTextareaRef: React.RefObject<HTMLTextAreaElement>;
  handleFormatDetailNote: () => Promise<void>;
  handleSwitchDetailNoteToPreview: () => Promise<void>;
  handleToggleDetailNoteChecklist: (lineIndex: number) => void;
  handleInsertDetailNoteChecklist: () => void;
  bodyEditorMode: MarkdownEditorMode;
  setBodyEditorMode: (mode: MarkdownEditorMode) => void;
  isFormattingBody: boolean;
  isLoadingLocalBody: boolean;
  localBodyError: string;
  onRefreshLocalBody: () => void;
  detailBodyTextareaRef: React.RefObject<HTMLTextAreaElement>;
  handleFormatDetailBody: () => Promise<void>;
  handleSwitchDetailBodyToPreview: () => Promise<void>;
  handleToggleDetailBodyChecklist: (lineIndex: number) => void;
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
}

export default function TaskDetailView({
  internalMode,
  task,
  editForm,
  setEditForm,
  isExistingNotionPiece,
  isExistingLocalPiece,
  noteLength,
  isNoteTooLong,
  hasInvalidSchedule,
  isMovingNoteToBody,
  noteEditorMode,
  setNoteEditorMode,
  isFormattingNote,
  detailNoteTextareaRef,
  handleFormatDetailNote,
  handleSwitchDetailNoteToPreview,
  handleToggleDetailNoteChecklist,
  handleInsertDetailNoteChecklist,
  bodyEditorMode,
  setBodyEditorMode,
  isFormattingBody,
  isLoadingLocalBody,
  localBodyError,
  onRefreshLocalBody,
  detailBodyTextareaRef,
  handleFormatDetailBody,
  handleSwitchDetailBodyToPreview,
  handleToggleDetailBodyChecklist,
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
}: TaskDetailViewProps) {
  const { addToast } = useToast();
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
      isLoadingLocalBody || isFormattingBody || editForm.source !== 'LOCAL',
    onUploaded: () => addToast('画像をアップロードしました', 'info'),
    onError: (message) => addToast(message, 'alert'),
  });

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
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-detail-modal-title"
      className="fixed inset-0 z-50 flex flex-col bg-canvas/95 backdrop-blur-xl text-fg"
    >
      <div className="mx-auto flex h-full w-full max-w-7xl flex-col overflow-hidden px-4 pt-3.5 md:px-8 md:pt-6 md:pb-6">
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
              disabled={
                isMovingNoteToBody ||
                isFormattingNote ||
                hasInvalidSchedule ||
                isNoteTooLong
              }
              title="Save Task (Ctrl+Enter)"
              className="bg-neon text-on-accent font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 text-xs md:text-sm shadow-accent-md hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none"
            >
              <Save className="h-4 w-4" />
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

        {/* Body: 2-pane responsive grid */}
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto noir-scrollbar md:overflow-hidden">
          <div className="grid w-full flex-1 grid-cols-1 gap-4 pb-10 md:h-full md:grid-cols-12 md:gap-5 md:overflow-hidden md:pb-0">
            {/* Left Pane: Basic Info & Schedule */}
            <div className="md:col-span-5 lg:col-span-4 space-y-4 md:overflow-y-auto noir-scrollbar md:pr-1">
              <section className="rounded-2xl border border-line bg-surface-faint p-5 space-y-4">
                <span className="noir-label block">Basic Info</span>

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

                {/* Area */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-fg-muted">
                    Area
                  </span>
                  <div
                    role="group"
                    aria-label="Area"
                    className="grid grid-cols-2 gap-1.5 p-1 bg-inset rounded-xl border border-line"
                  >
                    {PIECE_AREAS.map((area) => {
                      const isSelected = editForm.area === area;
                      return (
                        <button
                          key={area}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setEditForm({ ...editForm, area })}
                          className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold tracking-wide transition-all ${
                            isSelected
                              ? 'bg-surface-hover text-fg shadow-sm'
                              : 'text-fg-subtle hover:text-fg-secondary'
                          }`}
                        >
                          {area === 'Work' ? (
                            <Briefcase className="w-3.5 h-3.5 text-status-info" />
                          ) : (
                            <Leaf className="w-3.5 h-3.5 text-status-success" />
                          )}
                          {area}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Status & Type */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1.5 min-w-0">
                    <span className="text-[11px] font-semibold text-fg-muted">
                      Status
                    </span>
                    {renderStatusSelect()}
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

              {/* Schedule */}
              <TaskScheduleSection
                startDate={editForm.start_date}
                startTime={editForm.start_time}
                endDate={editForm.end_date}
                endTime={editForm.end_time}
                onChange={(updates) =>
                  setEditForm((prev) => ({ ...prev, ...updates }))
                }
              />

              {/* Duration */}
              <TaskDurationSection
                durationMinutes={editForm.duration_minutes}
                onChange={(durationMinutes) =>
                  setEditForm((prev) => ({
                    ...prev,
                    duration_minutes: durationMinutes,
                  }))
                }
              />
            </div>

            {/* Right Pane: Note & Notion Body */}
            <div className="md:col-span-7 lg:col-span-8 flex flex-col gap-4 md:overflow-y-auto noir-scrollbar md:pr-1">
              <section
                className={`rounded-2xl border border-line bg-surface-faint p-5 md:p-6 flex flex-col gap-3 ${
                  isExistingNotionPiece ? '' : 'flex-1'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2">
                    <AlignLeft className="w-3.5 h-3.5 text-neon" />
                    <label
                      htmlFor="gleis-detail-note-textarea"
                      className="noir-label"
                    >
                      Note
                    </label>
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
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <div className="flex items-center bg-inset p-0.5 rounded-xl border border-line">
                      <button
                        type="button"
                        onClick={() => setNoteEditorMode('edit')}
                        disabled={isFormattingNote}
                        className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-60 ${
                          noteEditorMode === 'edit'
                            ? 'bg-surface-strong text-fg'
                            : 'text-fg-muted hover:text-fg-secondary'
                        }`}
                        title="編集モード"
                      >
                        <PenLine className="w-3 h-3" />
                        <span className="hidden sm:inline">Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSwitchDetailNoteToPreview()}
                        disabled={isFormattingNote}
                        className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-60 ${
                          noteEditorMode === 'preview'
                            ? 'bg-neon/20 text-neon'
                            : 'text-fg-muted hover:text-fg-secondary'
                        }`}
                        title="Markdown プレビュー（切替時に整形・チェックリスト操作可）"
                      >
                        <Eye className="w-3 h-3" />
                        <span className="hidden sm:inline">Preview</span>
                      </button>
                    </div>

                    {noteEditorMode === 'edit' && (
                      <>
                        <button
                          type="button"
                          onClick={handleInsertDetailNoteChecklist}
                          className="p-1.5 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-lg transition-colors"
                          title="チェックリスト行を挿入 (- [ ])"
                          aria-label="チェックリスト行を挿入"
                        >
                          <ListTodo className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleFormatDetailNote()}
                          disabled={
                            isFormattingNote ||
                            isMovingNoteToBody ||
                            !editForm.note.trim()
                          }
                          className="p-1.5 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-lg transition-colors disabled:opacity-40 disabled:pointer-events-none"
                          title="Markdown を整形 (Prettier)"
                          aria-label="Markdown を整形"
                        >
                          <Sparkles
                            className={`w-3.5 h-3.5 ${
                              isFormattingNote ? 'animate-pulse text-neon' : ''
                            }`}
                          />
                        </button>
                      </>
                    )}

                    {(isExistingNotionPiece || editForm.source === 'LOCAL') &&
                      editForm.note.trim() && (
                        <button
                          type="button"
                          onClick={() => void handleMoveNoteToBody()}
                          disabled={
                            isMovingNoteToBody ||
                            isFormattingNote ||
                            isFormattingBody ||
                            isLoadingLocalBody
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neon/35 bg-neon/10 px-2.5 py-1 text-xs font-semibold text-status-info hover:bg-neon/20 disabled:opacity-50 transition-colors"
                          title={
                            isExistingNotionPiece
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
                {noteEditorMode === 'edit' ? (
                  <textarea
                    ref={detailNoteTextareaRef}
                    id="gleis-detail-note-textarea"
                    value={editForm.note}
                    onChange={(e) =>
                      setEditForm({ ...editForm, note: e.target.value })
                    }
                    placeholder="Add a note... (- [ ] でチェックリスト作成)"
                    className={`w-full rounded-xl border bg-inset p-3.5 text-sm md:text-base leading-relaxed text-fg placeholder:text-fg-faint focus:outline-none noir-scrollbar ${
                      isNoteTooLong
                        ? 'border-red-500/60 focus:border-red-400'
                        : 'border-line focus:border-neon'
                    } ${
                      isExistingNotionPiece || editForm.source === 'LOCAL'
                        ? 'min-h-[140px] resize-y'
                        : 'flex-1 min-h-[300px] resize-y md:resize-none'
                    }`}
                  />
                ) : (
                  <div
                    className={`w-full rounded-xl border bg-inset p-3.5 overflow-y-auto noir-scrollbar ${
                      isNoteTooLong ? 'border-red-500/60' : 'border-line'
                    } ${
                      isExistingNotionPiece || editForm.source === 'LOCAL'
                        ? 'min-h-[140px] max-h-[320px]'
                        : 'flex-1 min-h-[300px]'
                    }`}
                  >
                    <MarkdownPreview
                      content={editForm.note}
                      onToggleChecklist={handleToggleDetailNoteChecklist}
                    />
                  </div>
                )}
                {isNoteTooLong && (
                  <p role="alert" className="text-xs text-status-danger">
                    メモは{PIECE_NOTE_MAX_LENGTH}文字以内で入力してください。
                    {isExistingNotionPiece || editForm.source === 'LOCAL'
                      ? '「Bodyへ移動」で本文へ退避できます。'
                      : ''}
                  </p>
                )}
              </section>

              {editForm.source === 'LOCAL' && (
                <section className="rounded-2xl border border-line bg-surface-faint p-4 md:p-5 flex flex-col gap-3 flex-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-neon" />
                      <label
                        htmlFor="gleis-detail-body-textarea"
                        className="noir-label"
                      >
                        Body (Markdown)
                      </label>
                      <span className="font-mono text-[11px] text-fg-subtle">
                        {editForm.body.length.toLocaleString()} chars
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <div className="flex items-center bg-inset p-0.5 rounded-xl border border-line">
                        <button
                          type="button"
                          onClick={() => setBodyEditorMode('edit')}
                          disabled={isFormattingBody || isLoadingLocalBody}
                          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-60 ${
                            bodyEditorMode === 'edit'
                              ? 'bg-surface-strong text-fg'
                              : 'text-fg-muted hover:text-fg-secondary'
                          }`}
                          title="編集モード"
                        >
                          <PenLine className="w-3 h-3" />
                          <span className="hidden sm:inline">Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSwitchDetailBodyToPreview()}
                          disabled={isFormattingBody || isLoadingLocalBody}
                          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-60 ${
                            bodyEditorMode === 'preview'
                              ? 'bg-neon/20 text-neon'
                              : 'text-fg-muted hover:text-fg-secondary'
                          }`}
                          title="Markdown プレビュー（切替時に整形・チェックリスト操作可）"
                        >
                          <Eye className="w-3 h-3" />
                          <span className="hidden sm:inline">Preview</span>
                        </button>
                      </div>

                      {bodyEditorMode === 'edit' && (
                        <>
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
                            onClick={openBodyImagePicker}
                            disabled={
                              isLoadingLocalBody ||
                              isFormattingBody ||
                              isUploadingBodyImage
                            }
                            className="p-1.5 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-lg transition-colors disabled:opacity-40"
                            title="画像を挿入（貼り付け・D&D対応 / 最大10MB）"
                            aria-label="本文に画像を挿入"
                          >
                            {isUploadingBodyImage ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-neon" />
                            ) : (
                              <ImagePlus className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={handleInsertDetailBodyChecklist}
                            disabled={isLoadingLocalBody}
                            className="p-1.5 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-lg transition-colors disabled:opacity-40"
                            title="チェックリスト行を挿入 (- [ ])"
                            aria-label="本文にチェックリスト行を挿入"
                          >
                            <ListTodo className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleFormatDetailBody()}
                            disabled={
                              isFormattingBody ||
                              isMovingNoteToBody ||
                              isLoadingLocalBody ||
                              isUploadingBodyImage ||
                              !editForm.body.trim()
                            }
                            className="p-1.5 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-lg transition-colors disabled:opacity-40 disabled:pointer-events-none"
                            title="Markdown を整形 (Prettier)"
                            aria-label="本文の Markdown を整形"
                          >
                            <Sparkles
                              className={`w-3.5 h-3.5 ${
                                isFormattingBody
                                  ? 'animate-pulse text-neon'
                                  : ''
                              }`}
                            />
                          </button>
                        </>
                      )}

                      {isExistingLocalPiece && (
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
                    </div>
                  </div>

                  {isLoadingLocalBody ? (
                    <div className="flex items-center gap-2 rounded-xl border border-line bg-inset px-4 py-8 text-xs text-fg-muted justify-center">
                      <Loader2 className="w-4 h-4 animate-spin text-neon" />
                      <span>本文を読み込み中...</span>
                    </div>
                  ) : localBodyError ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-status-danger">
                      <span>{localBodyError}</span>
                      <button
                        type="button"
                        onClick={onRefreshLocalBody}
                        className="rounded-lg border border-red-400/40 px-2.5 py-1 text-xs font-semibold hover:bg-red-500/20"
                      >
                        再試行
                      </button>
                    </div>
                  ) : bodyEditorMode === 'edit' ? (
                    <div className="relative flex flex-1 flex-col">
                      <textarea
                        ref={detailBodyTextareaRef}
                        id="gleis-detail-body-textarea"
                        value={editForm.body}
                        onChange={(e) =>
                          setEditForm({ ...editForm, body: e.target.value })
                        }
                        onPaste={handleBodyPaste}
                        onDragOver={handleBodyDragOver}
                        onDragLeave={handleBodyDragLeave}
                        onDrop={handleBodyDrop}
                        placeholder="Markdown で本文を記入...（画像の貼り付け・ドラッグ＆ドロップ対応）"
                        className={`w-full flex-1 min-h-[260px] resize-y rounded-xl border bg-inset p-3.5 text-sm md:text-base leading-relaxed text-fg placeholder:text-fg-faint focus:border-neon focus:outline-none noir-scrollbar transition-colors ${
                          isBodyImageDragOver
                            ? 'border-neon bg-neon/5'
                            : 'border-line'
                        }`}
                      />
                      {isUploadingBodyImage && (
                        <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1.5 rounded-lg border border-neon/30 bg-canvas/90 px-2.5 py-1 text-[11px] font-medium text-neon backdrop-blur-sm">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span>画像をアップロード中...</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="w-full flex-1 min-h-[260px] rounded-xl border border-line bg-inset p-3.5 overflow-y-auto noir-scrollbar">
                      {editForm.body.trim() ? (
                        <MarkdownPreview
                          content={editForm.body}
                          onToggleChecklist={handleToggleDetailBodyChecklist}
                        />
                      ) : (
                        <p className="text-sm text-fg-faint italic">
                          本文はまだありません
                        </p>
                      )}
                    </div>
                  )}
                </section>
              )}

              {isExistingNotionPiece && (
                <NotionBodyViewer
                  blocks={notionBlocks}
                  isLoading={isLoadingBlocks}
                  error={blocksError}
                  onRefresh={onRefreshBlocks}
                  onFetchChildren={(blockId) =>
                    fetchPieceBlocks(blockId, { depth: 1 })
                  }
                />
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
