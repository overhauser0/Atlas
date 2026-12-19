'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  Code2,
  FilePenLine,
  Loader2,
  PenLine,
  RefreshCw,
  Save,
  X,
} from 'lucide-react';
import type { Task } from '@/types';
import { atlasFetch } from '@atlas/shared/api';
import { getChecklistStats } from '@atlas/shared/markdown';
import { useLocalPieceBody } from '@atlas/shared/hooks/useLocalPieceBody';
import { useConfirm } from '@atlas/shared/hooks/useConfirm';
import ConfirmModal from '@/components/modals/ConfirmModal';
import WysiwygEditor from '@/components/ui/WysiwygEditor';
import { useToast } from '@/components/ui/Toast';
import { getStatusColor } from '@/utils/task';
import { triggerHaptics } from '@/lib/haptics';

type EditorViewMode = 'wysiwyg' | 'markdown';

export interface WysiwygBodyModalProps {
  isOpen: boolean;
  task: Partial<Task> | null;
  allTasks: Task[];
  onClose: () => void;
  onBackToTask: (task: Partial<Task>) => void;
  onSuccess: () => void;
  onSyncStart: () => void;
  onSyncEnd: () => void;
}

export default function WysiwygBodyModal({
  isOpen,
  task,
  allTasks,
  onClose,
  onBackToTask,
  onSuccess,
  onSyncStart,
  onSyncEnd,
}: WysiwygBodyModalProps) {
  const { addToast } = useToast();
  const { confirm, confirmProps } = useConfirm();

  const pieceId = task?.id || '';
  const [draftBody, setDraftBody] = useState('');
  const [viewMode, setViewMode] = useState<EditorViewMode>('wysiwyg');
  const [editorSyncVersion, setEditorSyncVersion] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditorOverlayOpen, setIsEditorOverlayOpen] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);

  const {
    loadedBody,
    isLoaded,
    isLoading,
    error: loadError,
    loadBody,
    markSynced,
    resetBody,
  } = useLocalPieceBody({
    pieceId,
    enabled: isOpen && Boolean(pieceId),
    onLoaded: (fetchedBody) => {
      setDraftBody(fetchedBody);
      setEditorSyncVersion((v) => v + 1);
    },
  });

  useEffect(() => {
    if (!isOpen) {
      resetBody();
      setDraftBody('');
      setViewMode('wysiwyg');
      setIsSaving(false);
      setIsEditorOverlayOpen(false);
      return;
    }

    resetBody();
    setDraftBody('');
    setViewMode('wysiwyg');
    setEditorSyncVersion((v) => v + 1);
    setIsEditorOverlayOpen(false);
  }, [isOpen, pieceId, resetBody]);

  useEffect(() => {
    if (!isOpen) return;
    const dialogEl = dialogRef.current;
    if (dialogEl && !dialogEl.contains(document.activeElement)) {
      dialogEl.focus({ preventScroll: true });
    }
  }, [isOpen, pieceId]);

  const isDirty = isLoaded && draftBody !== loadedBody;

  const checklistStats = useMemo(
    () => getChecklistStats(draftBody),
    [draftBody],
  );

  const confirmDiscardIfDirty = useCallback(async (): Promise<boolean> => {
    if (!isDirty) return true;
    return confirm(
      '未保存の変更があります',
      <>
        本文に未保存の変更があります。
        <br />
        変更を破棄してもよろしいですか？
      </>,
      '破棄する',
      '編集を続ける',
    );
  }, [confirm, isDirty]);

  const handleSave = useCallback(async () => {
    if (!pieceId || !isLoaded || isLoading || isSaving) return;

    setIsSaving(true);
    onSyncStart();
    try {
      const response = await atlasFetch(
        `/pieces/${encodeURIComponent(pieceId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            body: draftBody,
            source: 'LOCAL',
          }),
        },
      );

      if (!response.ok) {
        const errorData = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(
          errorData?.message || `本文の保存に失敗しました (${response.status})`,
        );
      }

      markSynced(draftBody);
      onSuccess();
      triggerHaptics(10);
      addToast('本文を保存しました', 'info');
    } catch (error) {
      console.error('Failed to save piece body:', error);
      addToast(
        error instanceof Error ? error.message : '本文の保存に失敗しました',
        'alert',
      );
    } finally {
      setIsSaving(false);
      onSyncEnd();
    }
  }, [
    pieceId,
    isLoaded,
    isLoading,
    isSaving,
    draftBody,
    markSynced,
    onSuccess,
    onSyncStart,
    onSyncEnd,
    addToast,
  ]);

  const handleRequestClose = useCallback(async () => {
    if (isSaving) return;
    if (!(await confirmDiscardIfDirty())) return;
    onClose();
  }, [isSaving, confirmDiscardIfDirty, onClose]);

  const handleRequestBackToTask = useCallback(async () => {
    if (isSaving || !task) return;
    if (!(await confirmDiscardIfDirty())) return;
    const latestTask = allTasks.find((t) => t.id === task.id) ?? task;
    onBackToTask({
      ...latestTask,
      has_body: loadedBody.trim().length > 0,
    });
  }, [
    isSaving,
    task,
    confirmDiscardIfDirty,
    allTasks,
    loadedBody,
    onBackToTask,
  ]);

  const handleRefreshBody = useCallback(async () => {
    if (!pieceId || isLoading || isSaving) return;
    if (!(await confirmDiscardIfDirty())) return;
    void loadBody(pieceId);
  }, [pieceId, isLoading, isSaving, confirmDiscardIfDirty, loadBody]);

  const handleSwitchViewMode = useCallback(
    (nextMode: EditorViewMode) => {
      if (nextMode === viewMode) return;
      if (nextMode === 'wysiwyg') {
        setEditorSyncVersion((v) => v + 1);
      }
      setViewMode(nextMode);
    },
    [viewMode],
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleCaptureKeyDown = (e: KeyboardEvent) => {
      if (confirmProps.isOpen) return;

      const isMac = navigator.platform.toUpperCase().includes('MAC');
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      if (cmdOrCtrl && (e.key.toLowerCase() === 's' || e.key === 'Enter')) {
        e.preventDefault();
        e.stopPropagation();
        void handleSave();
      }
    };

    const handleBubbleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || confirmProps.isOpen) return;

      if (e.key === 'Escape') {
        if (isEditorOverlayOpen) return;
        e.preventDefault();
        void handleRequestClose();
      }
    };

    window.addEventListener('keydown', handleCaptureKeyDown, true);
    window.addEventListener('keydown', handleBubbleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleCaptureKeyDown, true);
      window.removeEventListener('keydown', handleBubbleKeyDown);
    };
  }, [
    isOpen,
    confirmProps.isOpen,
    isEditorOverlayOpen,
    handleSave,
    handleRequestClose,
  ]);

  if (!isOpen || !task || !pieceId) return null;

  const editorContentKey = `${pieceId}:${editorSyncVersion}`;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="wysiwyg-body-modal-title"
      tabIndex={-1}
      data-disable-view-shortcuts="true"
      className="fixed inset-0 z-50 flex flex-col bg-canvas/95 text-fg backdrop-blur-xl focus:outline-none"
    >
      <div className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden px-4 pt-3.5 pb-4 md:px-8 md:pt-5 md:pb-6">
        {/* Header */}
        <header className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5 border-b border-line pb-3.5 shrink-0">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleRequestBackToTask()}
              disabled={isSaving}
              className="noir-icon-btn inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold"
              title="タスクモーダルへ戻る"
              aria-label="タスクモーダルへ戻る"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">タスクへ戻る</span>
            </button>

            <div className="rounded-xl border border-neon/25 bg-neon/10 p-2 text-neon shrink-0">
              <FilePenLine className="h-4 w-4" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2
                  id="wysiwyg-body-modal-title"
                  className="truncate text-sm font-bold text-fg md:text-base"
                >
                  {task.title || '無題のタスク'}
                </h2>
                {isDirty && (
                  <span className="shrink-0 rounded-md border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-status-warning">
                    未保存
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-fg-subtle">
                {task.status && (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`h-2 w-2 rounded-full ${getStatusColor(task.status)}`}
                    />
                    <span>{task.status}</span>
                  </span>
                )}
                <span>•</span>
                <span>WYSIWYG Body Editor</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* View Mode Toggle (WYSIWYG / Raw Markdown) */}
            <div className="flex items-center rounded-xl border border-line bg-inset p-0.5">
              <button
                type="button"
                onClick={() => handleSwitchViewMode('wysiwyg')}
                disabled={isLoading || isSaving}
                className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors disabled:opacity-50 ${
                  viewMode === 'wysiwyg'
                    ? 'bg-neon/20 text-neon'
                    : 'text-fg-muted hover:text-fg-secondary'
                }`}
                title="WYSIWYG 編集モード"
              >
                <PenLine className="h-3 w-3" />
                <span className="hidden sm:inline">WYSIWYG</span>
              </button>
              <button
                type="button"
                onClick={() => handleSwitchViewMode('markdown')}
                disabled={isLoading || isSaving}
                className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors disabled:opacity-50 ${
                  viewMode === 'markdown'
                    ? 'bg-surface-strong text-fg'
                    : 'text-fg-muted hover:text-fg-secondary'
                }`}
                title="Markdown ソース編集モード"
              >
                <Code2 className="h-3 w-3" />
                <span className="hidden sm:inline">Markdown</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleRefreshBody()}
              disabled={isLoading || isSaving}
              className="noir-icon-btn"
              title="本文を再読み込み"
              aria-label="本文を再読み込み"
            >
              <RefreshCw
                className={`h-4 w-4 ${isLoading ? 'animate-spin text-neon' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={!isLoaded || isLoading || isSaving || !isDirty}
              title="本文を保存 (Ctrl+S / Ctrl+Enter)"
              className="flex items-center gap-1.5 rounded-xl bg-neon px-3.5 py-2 text-xs font-bold text-on-accent shadow-accent-md transition-all hover:brightness-110 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 md:text-sm"
            >
              {isSaving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">保存</span>
            </button>

            <button
              type="button"
              onClick={() => void handleRequestClose()}
              disabled={isSaving}
              className="noir-icon-btn"
              title="閉じる (Esc)"
              aria-label="閉じる"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Main Editor Area */}
        <main className="flex min-h-0 flex-1 flex-col">
          {isLoading && !isLoaded ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-inset text-sm text-fg-muted">
              <Loader2 className="h-5 w-5 animate-spin text-neon" />
              <span>本文を読み込み中...</span>
            </div>
          ) : loadError ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-center">
              <p className="text-sm text-status-danger">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadBody(pieceId)}
                className="rounded-xl border border-red-400/40 px-4 py-2 text-xs font-bold text-status-danger hover:bg-red-500/20 transition-colors"
              >
                再試行
              </button>
            </div>
          ) : viewMode === 'wysiwyg' ? (
            <WysiwygEditor
              initialMarkdown={draftBody}
              contentKey={editorContentKey}
              onChangeMarkdown={setDraftBody}
              pieceId={pieceId}
              disabled={isLoading || isSaving}
              onToast={addToast}
              onOverlayOpenChange={setIsEditorOverlayOpen}
            />
          ) : (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-inset">
              <textarea
                value={draftBody}
                onChange={(e) => setDraftBody(e.target.value)}
                disabled={isLoading || isSaving}
                aria-label="Markdown 本文"
                placeholder="Markdown ソースを入力..."
                className="h-full w-full flex-1 resize-none bg-transparent p-4 font-mono text-sm leading-relaxed text-fg placeholder:text-fg-faint focus:outline-none noir-scrollbar md:p-6"
              />
            </div>
          )}
        </main>

        {/* Footer Status Bar */}
        <footer className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-fg-subtle shrink-0">
          <div className="flex items-center gap-3">
            <span className="font-mono">
              {draftBody.length.toLocaleString()} chars
            </span>
            {checklistStats && (
              <span className="inline-flex items-center gap-1 font-mono text-fg-muted">
                <CheckSquare className="h-3.5 w-3.5 text-neon" />
                {checklistStats.checked} / {checklistStats.total}
              </span>
            )}
          </div>
          <div className="hidden items-center gap-3 sm:flex">
            <span>行頭 / でブロック挿入</span>
            <span>•</span>
            <span>Ctrl+S / Ctrl+Enter で保存</span>
          </div>
        </footer>
      </div>

      <ConfirmModal {...confirmProps} />
    </div>
  );
}
