'use client';

import { useState, useEffect, useRef } from 'react';
import {
  Calendar,
  ChevronDown,
  CornerLeftUp,
  ExternalLink,
  FilePenLine,
  FolderKanban,
  LinkIcon,
  MessageSquare,
  MonitorUp,
  Text,
} from 'lucide-react';
import type { Task, TaskStatus } from '@/types';
import ConfirmModal from '@/components/modals/ConfirmModal';
import { useToast } from '@/components/ui/Toast';
import {
  getNotionLinkById,
  getPieceDateRangeUpdate,
  getStatusColor,
} from '@/utils/task';
import { extractPaperlessDocumentId } from '@/utils/paperless';
import {
  getDateFullString,
  getScheduleRangeValidation,
  normalizeScheduleForApi,
} from '@atlas/shared/date';
import { atlasFetch } from '@atlas/shared/api';
import {
  PIECE_NOTE_MAX_LENGTH,
  appendPieceMarkdownBlocks,
} from '@atlas/shared/notion';
import {
  appendLocalPieceBody,
  appendMarkdownBody,
} from '@atlas/shared/pieceBody';
import type { AtlasDevice } from '@atlas/shared/device';
import { buildPieceShareActions } from '@atlas/shared/share';
import { useClickOutside } from '@atlas/shared/hooks/useClickOutside';
import { useNotionBlocks } from '@atlas/shared/hooks/useNotionBlocks';
import { useLocalPieceBody } from '@atlas/shared/hooks/useLocalPieceBody';
import { triggerHaptics } from '@/lib/haptics';
import { useMarkdownEditor } from '@/hooks/useMarkdownEditor';
import { useConfirm } from '@atlas/shared/hooks/useConfirm';
import ApplyTaskPresetModal from '@/components/modals/ApplyTaskPresetModal';
import ParentTaskPickerModal from './task-modal/ParentTaskPickerModal';
import TaskDetailView, {
  type TaskEditFormState,
} from './task-modal/TaskDetailView';
import TaskModalHeader from './task-modal/TaskModalHeader';

const TASK_STATUSES = ['INBOX', 'Waiting', 'Going', 'Wrapper', 'Done'] as const;

type PieceArea = 'Work' | 'Life';

export interface TaskSavePayload {
  title: string;
  area: PieceArea;
  status: TaskStatus;
  start_date: string | null;
  end_date: string | null;
  start_time?: string | null;
  end_time?: string | null;
  type: string;
  topics: string[];
  fkw: string[];
  note: string;
  body?: string;
  url: string | null;
  source?: string;
  parent_id: string | null;
  duration_minutes?: number | null;
}

interface TaskModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  task: Partial<Task> | null;
  allTasks: Task[];
  subTaskMap: Record<string, { total: number; done: number }>;
  onClose: () => void;
  onSave: (taskId: string | null, payload: TaskSavePayload) => Promise<void>;
  onSuccess: () => void;
  onSyncStart: () => void;
  onSyncEnd: () => void;
  hasExtension?: boolean;
  otherDevices?: AtlasDevice[];
  onSendToPC?: (url: string) => void;
  onOpenDocumentOnPC?: (paperlessId: number) => Promise<boolean> | void;
  onSendToDevice?: (
    deviceId: string,
    deviceName: string,
    pieceId: string,
    source: 'NOTION' | 'LOCAL',
  ) => void;
  onOpenProjectModal: (task: Partial<Task>) => void;
  onOpenFocusModal: (task: Partial<Task>) => void;
  onOpenWysiwygModal?: (task: Partial<Task>) => void;
  openTaskModal: (task: Task) => void;
  handleGleisLink: (url: string, callback?: () => void) => void;
}

export default function TaskModal({
  isOpen,
  mode,
  task,
  allTasks,
  subTaskMap,
  onClose,
  onSave,
  onSuccess,
  onSyncStart,
  onSyncEnd,
  hasExtension = false,
  otherDevices = [],
  onSendToPC,
  onOpenDocumentOnPC,
  onSendToDevice,
  onOpenProjectModal,
  onOpenFocusModal,
  onOpenWysiwygModal,
  openTaskModal,
  handleGleisLink,
}: TaskModalProps) {
  const { addToast } = useToast();
  const { confirm, confirmProps } = useConfirm();

  const [editForm, setEditForm] = useState<TaskEditFormState>({
    title: '',
    note: '',
    body: '',
    area: 'Work',
    status: 'INBOX',
    start_date: '',
    start_time: null,
    end_date: null,
    end_time: null,
    source: 'LOCAL',
    id: '',
    url: '',
    topics: [],
    type: 'Task',
    fkw: [],
    parent_id: null,
    duration_minutes: null,
  });
  const [internalMode, setInternalMode] = useState(mode);
  const [isDetailMode, setIsDetailMode] = useState(false);
  const [isUrlInputOpen, setIsUrlInputOpen] = useState(false);

  const [isShareMenuOpen, setIsShareMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [isStatusMenuOpen, setIsStatusMenuOpen] = useState(false);
  const [isTaskPresetModalOpen, setIsTaskPresetModalOpen] = useState(false);

  const [isParentSelectorOpen, setIsParentSelectorOpen] = useState(false);
  const [parentSearchQuery, setParentSearchQuery] = useState('');

  const shareMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const compactDialogRef = useRef<HTMLDivElement>(null);
  const detailDialogRef = useRef<HTMLDivElement>(null);

  const [isMovingNoteToBody, setIsMovingNoteToBody] = useState(false);

  const isExistingNotionPiece = Boolean(
    internalMode === 'edit' &&
      task?.id &&
      editForm.id &&
      editForm.source === 'NOTION',
  );

  const isExistingLocalPiece = Boolean(
    internalMode === 'edit' &&
      task?.id &&
      editForm.id &&
      editForm.source === 'LOCAL',
  );

  const {
    blocks: notionBlocks,
    isLoading: isLoadingBlocks,
    error: blocksError,
    loadBlocks: loadNotionBlocks,
    resetBlocks: resetNotionBlocks,
  } = useNotionBlocks({
    pieceId: editForm.id,
    enabled: isOpen && isDetailMode && isExistingNotionPiece,
  });

  const {
    loadedBody: loadedLocalBody,
    isLoaded: isLocalBodyLoaded,
    isLoading: isLoadingLocalBody,
    error: localBodyError,
    loadBody: loadLocalBody,
    markSynced: markLocalBodySynced,
    resetBody: resetLocalBody,
  } = useLocalPieceBody({
    pieceId: editForm.id,
    enabled: isOpen && isDetailMode && isExistingLocalPiece,
    onLoaded: (fetchedBody) =>
      setEditForm((prev) => ({ ...prev, body: fetchedBody })),
  });

  const {
    editorMode: bodyEditorMode,
    setEditorMode: setBodyEditorMode,
    isFormatting: isFormattingBody,
    textareaRef: detailBodyTextareaRef,
    handleFormatMarkdown: handleFormatDetailBody,
    handleSwitchToPreview: handleSwitchDetailBodyToPreview,
    handleToggleChecklist: handleToggleDetailBodyChecklist,
    handleInsertChecklist: handleInsertDetailBodyChecklist,
    resetEditor: resetBodyEditor,
  } = useMarkdownEditor({
    value: editForm.body,
    onChange: (nextBody) => setEditForm((prev) => ({ ...prev, body: nextBody })),
    onChangeFromSnapshot: (snapshot, formatted) =>
      setEditForm((prev) =>
        prev.body === snapshot ? { ...prev, body: formatted } : prev,
      ),
    addToast,
  });

  useEffect(() => {
    let titleFocusTimer: ReturnType<typeof setTimeout> | undefined;
    if (isOpen) {
      setInternalMode(mode);
      setEditForm({
        id: task?.id || '',
        title: task?.title || '',
        area: task?.area === 'Life' ? 'Life' : 'Work',
        status: task?.status || 'INBOX',
        start_date: task?.start_date
          ? task.start_date.slice(0, 10)
          : mode === 'create'
            ? getDateFullString(new Date(), 'hyphen')
            : null,
        start_time: task?.start_time ?? null,
        end_date: task?.end_date?.slice(0, 10) ?? null,
        end_time: task?.end_time ?? null,
        type: task?.type || 'Task',
        topics: task?.topics || [],
        fkw: task?.fkw || [],
        note: task?.note || '',
        body: task?.body || '',
        url: task?.url || '',
        source: task?.source || 'LOCAL',
        parent_id: task?.parent_id || null,
        duration_minutes:
          typeof task?.duration_minutes === 'number'
            ? task.duration_minutes
            : null,
      });
      setIsUrlInputOpen(Boolean(task?.url));
      if ((task?.title || '') === '') {
        titleFocusTimer = setTimeout(() => {
          titleInputRef.current?.focus();
        }, 100);
      }
    }
    setIsDetailMode(false);
    setIsShareMenuOpen(false);
    setIsMoreMenuOpen(false);
    setIsStatusMenuOpen(false);
    if (!isOpen) setIsTaskPresetModalOpen(false);
    setIsParentSelectorOpen(false);
    setIsMovingNoteToBody(false);
    resetNotionBlocks();
    resetLocalBody();
    resetBodyEditor('edit');

    return () => {
      if (titleFocusTimer !== undefined) {
        clearTimeout(titleFocusTimer);
      }
    };
  }, [
    isOpen,
    mode,
    task,
    resetNotionBlocks,
    resetLocalBody,
    resetBodyEditor,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const dialogEl = isDetailMode
      ? detailDialogRef.current
      : compactDialogRef.current;
    if (dialogEl && !dialogEl.contains(document.activeElement)) {
      dialogEl.focus({ preventScroll: true });
    }
  }, [isOpen, isDetailMode, task]);

  const shareActions = buildPieceShareActions({
    pieceId: internalMode === 'edit' ? task?.id || editForm.id : null,
    source: editForm.source,
    hasExtension: Boolean(hasExtension && onSendToPC),
    otherDevices,
  });

  useClickOutside([
    { ref: shareMenuRef, onOutside: () => setIsShareMenuOpen(false) },
    { ref: moreMenuRef, onOutside: () => setIsMoreMenuOpen(false) },
    { ref: statusMenuRef, onOutside: () => setIsStatusMenuOpen(false) },
  ]);

  const { isInvalid: hasInvalidSchedule } = getScheduleRangeValidation({
    start_date: editForm.start_date,
    start_time: editForm.start_time,
    end_date: editForm.end_date,
    end_time: editForm.end_time,
  });

  const noteLength = editForm.note.length;
  const isNoteTooLong = noteLength > PIECE_NOTE_MAX_LENGTH;

  const handleSave = async () => {
    if (
      hasInvalidSchedule ||
      isMovingNoteToBody ||
      isFormattingBody ||
      isLoadingLocalBody
    ) {
      return;
    }
    if (isNoteTooLong) {
      addToast(
        `メモは${PIECE_NOTE_MAX_LENGTH}文字以内で入力してください`,
        'alert',
      );
      return;
    }
    if (!editForm.title.trim()) return alert('タイトルを入力してください');

    const isEdit = internalMode === 'edit' && task;
    const taskId = isEdit && task.id ? task.id : null;
    const normalizedSchedule = normalizeScheduleForApi({
      start_date: editForm.start_date,
      start_time: editForm.start_time,
      end_date: editForm.end_date,
      end_time: editForm.end_time,
    });

    const initialDurationMinutes =
      typeof task?.duration_minutes === 'number' ? task.duration_minutes : null;
    const shouldIncludeDuration = isEdit
      ? editForm.duration_minutes !== initialDurationMinutes
      : editForm.duration_minutes !== null;

    const resolvedSource = isEdit ? task.source : editForm.source || 'LOCAL';
    const shouldIncludeBody =
      resolvedSource === 'LOCAL' &&
      (isEdit
        ? isLocalBodyLoaded && editForm.body !== loadedLocalBody
        : editForm.body.length > 0);

    const payload: TaskSavePayload = {
      title: editForm.title || 'No Title',
      area: editForm.area,
      status: editForm.status || 'INBOX',
      ...normalizedSchedule,
      type: editForm.type || 'Task',
      topics: editForm.topics || [],
      fkw: editForm.fkw || [],
      note: editForm.note || '',
      ...(shouldIncludeBody ? { body: editForm.body } : {}),
      url: editForm.url || null,
      source: resolvedSource,
      parent_id: editForm.parent_id,
      ...(shouldIncludeDuration
        ? { duration_minutes: editForm.duration_minutes }
        : {}),
    };

    onClose();
    onSyncStart();

    try {
      await onSave(taskId, payload);
      onSuccess();
      if (payload.status === 'Done') triggerHaptics(12);
      addToast('タスクを保存しました', 'info');
    } catch (e) {
      console.warn(e);
      addToast('タスクの保存に失敗しました', 'alert');
    } finally {
      onSyncEnd();
    }
  };

  const handleMoveNoteToBody = async () => {
    if (isMovingNoteToBody || isLoadingLocalBody) return;
    const noteToMove = editForm.note;
    if (!noteToMove.trim()) return;

    if (editForm.source === 'LOCAL') {
      if (!isExistingLocalPiece) {
        const nextBody = appendMarkdownBody(editForm.body, noteToMove);
        setEditForm((prev) => ({ ...prev, note: '', body: nextBody }));
        triggerHaptics(10);
        addToast('Note を本文（Body）へ移動しました', 'info');
        return;
      }

      const confirmed = await confirm(
        '本文（Body）へ移動',
        <>
          現在の Note を本文の末尾へ追記し、
          <br />
          Note 欄を空にしますか？
        </>,
        'Body へ移動',
        'キャンセル',
      );
      if (!confirmed) return;

      setIsMovingNoteToBody(true);
      onSyncStart();
      try {
        let nextBody: string;
        if (isLocalBodyLoaded) {
          nextBody = appendMarkdownBody(editForm.body, noteToMove);
          const patchRes = await atlasFetch(
            `/pieces/${encodeURIComponent(editForm.id)}`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                note: '',
                body: nextBody,
                source: 'LOCAL',
              }),
            },
          );
          if (!patchRes.ok) {
            throw new Error(`本文への移動に失敗しました (${patchRes.status})`);
          }
        } else {
          nextBody = await appendLocalPieceBody(editForm.id, {
            markdown: noteToMove,
          });
          const patchRes = await atlasFetch(
            `/pieces/${encodeURIComponent(editForm.id)}`,
            {
              method: 'PATCH',
              body: JSON.stringify({ note: '', source: 'LOCAL' }),
            },
          );
          if (!patchRes.ok) {
            markLocalBodySynced(nextBody);
            setEditForm((prev) => ({ ...prev, body: nextBody }));
            throw new Error(`Note のクリアに失敗しました (${patchRes.status})`);
          }
        }

        setEditForm((prev) => ({ ...prev, note: '', body: nextBody }));
        markLocalBodySynced(nextBody);
        onSuccess();
        triggerHaptics(10);
        addToast('Note を本文（Body）へ移動しました', 'info');
      } catch (error) {
        console.error('Failed to move note to local body:', error);
        addToast(
          error instanceof Error
            ? error.message
            : '本文への移動に失敗しました',
          'alert',
        );
      } finally {
        setIsMovingNoteToBody(false);
        onSyncEnd();
      }
      return;
    }

    if (!isExistingNotionPiece) return;

    const confirmed = await confirm(
      'Notion 本文へ移動',
      <>
        現在の Note を Markdown ブロックに変換して Notion 本文の末尾に追記し、
        <br />
        Note 欄を空にしますか？
      </>,
      'Body へ移動',
      'キャンセル',
    );
    if (!confirmed) return;

    setIsMovingNoteToBody(true);
    onSyncStart();
    try {
      await appendPieceMarkdownBlocks(editForm.id, noteToMove);

      const patchRes = await atlasFetch(
        `/pieces/${encodeURIComponent(editForm.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ note: '', source: 'NOTION' }),
        },
      );
      if (!patchRes.ok) {
        await loadNotionBlocks(editForm.id);
        throw new Error(`Note のクリアに失敗しました (${patchRes.status})`);
      }

      setEditForm((prev) => ({ ...prev, note: '' }));
      onSuccess();
      await loadNotionBlocks(editForm.id);
      triggerHaptics(10);
      addToast('Note を Notion 本文へ移動しました', 'info');
    } catch (error) {
      console.error('Failed to move note to Notion body:', error);
      addToast(
        error instanceof Error
          ? error.message
          : 'Notion 本文への移動に失敗しました',
        'alert',
      );
    } finally {
      setIsMovingNoteToBody(false);
      onSyncEnd();
    }
  };

  const handleDelete = async () => {
    if (!task?.id) return;
    if (
      !(await confirm(
        'タスク削除確認',
        <>タスクを削除しますか？</>,
        '削除する',
        'キャンセル',
      ))
    )
      return;

    onClose();
    onSyncStart();

    atlasFetch(`/pieces/${task.id}`, { method: 'DELETE' })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(`Server Error: ${response.statusText}`);
        onSuccess();
        addToast('タスクを削除しました', 'info');
      })
      .catch((e) => {
        console.warn(e);
        addToast('タスクの削除に失敗しました', 'alert');
      })
      .finally(() => {
        onSyncEnd();
      });
  };

  const handlePromote = async () => {
    if (!task?.id) return;
    if (
      !(await confirm(
        'Notionへエクスポート',
        <>
          このタスクをNotionへエクスポートしますか？
          <br />
          <span className="text-xs text-fg-muted">
            （本文もNotionへ移行され、元のローカルタスクは削除されます）
          </span>
        </>,
        'エクスポート',
        'キャンセル',
      ))
    )
      return;

    onSyncStart();

    try {
      const response = await atlasFetch(`/pieces/${task.id}/promote`, {
        method: 'POST',
      });
      if (!response.ok) {
        const errorData: { message?: string } = await response
          .json()
          .catch(() => ({}));
        throw new Error(
          errorData.message || `Server Error: ${response.status}`,
        );
      }
      addToast('Notionへエクスポートしました', 'info');
      onSuccess();
    } catch (e) {
      console.warn(e);
      addToast('Notionへのエクスポートに失敗しました', 'alert');
    } finally {
      onSyncEnd();
    }
  };

  const handleDemote = async () => {
    if (!task?.id || editForm.source !== 'NOTION') return;
    if (
      !(await confirm(
        'ローカルへインポート',
        <>
          このタスクをローカルへインポートしますか？
          <br />
          <span className="text-xs text-fg-muted">
            （Notion本文をMarkdownとして取り込み、元のNotionページはアーカイブされます）
          </span>
        </>,
        'インポート',
        'キャンセル',
      ))
    )
      return;

    onSyncStart();

    try {
      const response = await atlasFetch(`/pieces/${task.id}/demote`, {
        method: 'POST',
      });
      if (!response.ok) {
        const errorData: { message?: string } = await response
          .json()
          .catch(() => ({}));
        throw new Error(
          errorData.message || `Server Error: ${response.status}`,
        );
      }
      addToast('ローカルへインポートしました', 'info');
      onSuccess();
    } catch (e) {
      console.warn(e);
      addToast('ローカルへのインポートに失敗しました', 'alert');
    } finally {
      onSyncEnd();
    }
  };

  const handleDuplicate = () => {
    if (!task?.id) return;
    setInternalMode('create');
    setEditForm((prev) => ({
      ...prev,
      id: '',
      duration_minutes: null,
    }));
    resetNotionBlocks();
    resetLocalBody();
    addToast('タスクを複製しました。編集して保存してください。', 'info');
  };

  const setDetailMode = (next: boolean) => {
    setIsShareMenuOpen(false);
    setIsMoreMenuOpen(false);
    setIsStatusMenuOpen(false);
    setIsDetailMode(next);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        !isOpen ||
        isParentSelectorOpen ||
        confirmProps.isOpen
      ) {
        return;
      }

      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      if (e.key === 'Delete') {
        const activeEl = document.activeElement;
        const isInputActive =
          activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT');

        if (!isInputActive && internalMode === 'edit' && task?.id) {
          e.preventDefault();
          void handleDelete();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (isTaskPresetModalOpen) {
          setIsTaskPresetModalOpen(false);
          return;
        }
        if (isShareMenuOpen || isMoreMenuOpen || isStatusMenuOpen) {
          setIsShareMenuOpen(false);
          setIsMoreMenuOpen(false);
          setIsStatusMenuOpen(false);
          return;
        }
        onClose();
        return;
      }

      if (cmdOrCtrl && e.key === 'Enter') {
        e.preventDefault();
        void handleSave();
        return;
      }

      if (cmdOrCtrl && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (internalMode === 'edit' && task?.id) {
          if (editForm.source === 'LOCAL') {
            void handlePromote();
          } else if (editForm.source === 'NOTION') {
            void handleDemote();
          }
        }
        return;
      }

      if (cmdOrCtrl && e.key.toLowerCase() === 'o') {
        if (editForm.source === 'NOTION' && task?.id) {
          e.preventDefault();
          window.location.assign(getNotionLinkById(task.id, 'notion'));
        }
        return;
      }

      if (cmdOrCtrl && e.key.toLowerCase() === 'e') {
        if (onSendToPC && editForm.source === 'NOTION' && task?.id) {
          e.preventDefault();
          onSendToPC(getNotionLinkById(task.id, 'https'));
          onClose();
        }
        return;
      }

      if (cmdOrCtrl && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setEditForm((prev) => ({ ...prev, status: 'Done' }));
        return;
      }

      if (
        cmdOrCtrl &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'i' &&
        !isTaskPresetModalOpen
      ) {
        e.preventDefault();
        setDetailMode(!isDetailMode);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isOpen,
    isParentSelectorOpen,
    confirmProps.isOpen,
    isDetailMode,
    internalMode,
    task,
    editForm,
    onClose,
    isShareMenuOpen,
    isMoreMenuOpen,
    isStatusMenuOpen,
    isTaskPresetModalOpen,
    onSendToPC,
    hasInvalidSchedule,
  ]);

  if (!isOpen) return null;

  const currentParentTask = editForm.parent_id
    ? allTasks.find((t) => t.id === editForm.parent_id)
    : null;

  const countData = task?.id ? subTaskMap[task.id] : null;
  const completedCount = countData?.done || 0;
  const totalCount = countData?.total || 0;

  const filteredPossibleParents = allTasks.filter((t) => {
    if (t.id === task?.id) return false;
    if (!parentSearchQuery) return true;
    return t.title.toLowerCase().includes(parentSearchQuery.toLowerCase());
  });

  const renderStatusSelect = () => (
    <div className="relative flex-1 min-w-0" ref={statusMenuRef}>
      <button
        type="button"
        aria-label="Status"
        aria-expanded={isStatusMenuOpen}
        onClick={() => setIsStatusMenuOpen(!isStatusMenuOpen)}
        title="ステータス (Ctrl+DでDone)"
        className={`w-full p-3 rounded-xl border bg-inset text-fg flex items-center justify-between transition-colors focus:outline-none ${
          isStatusMenuOpen
            ? 'border-neon'
            : 'border-line hover:border-line-strong'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${getStatusColor(editForm.status)}`}
          />
          <span className="text-sm tracking-wide font-medium truncate">
            {editForm.status}
          </span>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-fg-subtle shrink-0 transition-transform duration-300 ${
            isStatusMenuOpen ? 'rotate-180 text-neon' : ''
          }`}
        />
      </button>

      {isStatusMenuOpen && (
        <div
          role="listbox"
          aria-label="Status"
          className="noir-subglass absolute left-0 right-0 z-60 mt-2 p-1.5 rounded-xl flex flex-col gap-1"
        >
          {TASK_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              role="option"
              aria-selected={editForm.status === s}
              onClick={() => {
                setEditForm({ ...editForm, status: s });
                setIsStatusMenuOpen(false);
              }}
              className={`p-3 rounded-lg flex items-center gap-3 transition-all ${
                editForm.status === s
                  ? 'bg-surface-hover text-fg'
                  : 'text-fg-muted hover:bg-surface-subtle hover:text-fg'
              }`}
            >
              <div
                className={`w-2.5 h-2.5 rounded-full ${getStatusColor(s)}`}
              />
              <span className="text-sm font-medium">{s}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const sharedSubModals = (
    <>
      {isParentSelectorOpen && (
        <ParentTaskPickerModal
          searchQuery={parentSearchQuery}
          onChangeSearchQuery={setParentSearchQuery}
          currentParentId={editForm.parent_id}
          candidates={filteredPossibleParents}
          onSelectParent={(parentId) =>
            setEditForm({ ...editForm, parent_id: parentId })
          }
          onClose={() => setIsParentSelectorOpen(false)}
        />
      )}

      {task?.id && (
        <ApplyTaskPresetModal
          isOpen={isTaskPresetModalOpen}
          parentTask={{
            id: task.id,
            title: task.title || '',
            start_date: task.start_date || null,
          }}
          onClose={() => setIsTaskPresetModalOpen(false)}
          onApplied={onSuccess}
        />
      )}

      <ConfirmModal {...confirmProps} />
    </>
  );

  // ============================================================================
  // Detail Edit Mode (Fullscreen)
  // ============================================================================
  if (isDetailMode) {
    return (
      <TaskDetailView
        internalMode={internalMode}
        task={task}
        editForm={editForm}
        setEditForm={setEditForm}
        isExistingNotionPiece={isExistingNotionPiece}
        isExistingLocalPiece={isExistingLocalPiece}
        noteLength={noteLength}
        isNoteTooLong={isNoteTooLong}
        hasInvalidSchedule={hasInvalidSchedule}
        isMovingNoteToBody={isMovingNoteToBody}
        bodyEditorMode={bodyEditorMode}
        setBodyEditorMode={setBodyEditorMode}
        isFormattingBody={isFormattingBody}
        isLoadingLocalBody={isLoadingLocalBody}
        localBodyError={localBodyError}
        onRefreshLocalBody={() => void loadLocalBody(editForm.id)}
        detailBodyTextareaRef={detailBodyTextareaRef}
        handleFormatDetailBody={handleFormatDetailBody}
        handleSwitchDetailBodyToPreview={handleSwitchDetailBodyToPreview}
        handleToggleDetailBodyChecklist={handleToggleDetailBodyChecklist}
        handleInsertDetailBodyChecklist={handleInsertDetailBodyChecklist}
        handleMoveNoteToBody={handleMoveNoteToBody}
        notionBlocks={notionBlocks}
        isLoadingBlocks={isLoadingBlocks}
        blocksError={blocksError}
        onRefreshBlocks={() => void loadNotionBlocks(editForm.id)}
        shareActions={shareActions}
        isShareMenuOpen={isShareMenuOpen}
        setIsShareMenuOpen={setIsShareMenuOpen}
        shareMenuRef={shareMenuRef}
        isMoreMenuOpen={isMoreMenuOpen}
        setIsMoreMenuOpen={setIsMoreMenuOpen}
        moreMenuRef={moreMenuRef}
        setIsStatusMenuOpen={setIsStatusMenuOpen}
        onExitDetailMode={() => setDetailMode(false)}
        onSave={handleSave}
        onClose={onClose}
        onSendToPC={onSendToPC}
        onSendToDevice={onSendToDevice}
        onOpenFocusModal={onOpenFocusModal}
        onDuplicate={handleDuplicate}
        onOpenParentSelector={() => setIsParentSelectorOpen(true)}
        onOpenPresetModal={() => setIsTaskPresetModalOpen(true)}
        onPromote={handlePromote}
        onDemote={handleDemote}
        onDelete={handleDelete}
        renderStatusSelect={renderStatusSelect}
        sharedSubModals={sharedSubModals}
        dialogRef={detailDialogRef}
      />
    );
  }

  // ============================================================================
  // Compact Modal View (Default)
  // ============================================================================
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-backdrop backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={compactDialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        data-disable-view-shortcuts="true"
        className="noir-glass w-full max-w-md rounded-2xl p-6 flex flex-col gap-6 relative transition-all duration-300 focus:outline-none"
      >
        <TaskModalHeader
          internalMode={internalMode}
          source={editForm.source}
          task={task}
          shareActions={shareActions}
          isShareMenuOpen={isShareMenuOpen}
          shareMenuRef={shareMenuRef}
          onToggleShareMenu={() => {
            setIsMoreMenuOpen(false);
            setIsStatusMenuOpen(false);
            setIsShareMenuOpen((prev) => !prev);
          }}
          onCloseShareMenu={() => setIsShareMenuOpen(false)}
          isMoreMenuOpen={isMoreMenuOpen}
          moreMenuRef={moreMenuRef}
          onToggleMoreMenu={() => {
            setIsShareMenuOpen(false);
            setIsStatusMenuOpen(false);
            setIsMoreMenuOpen((prev) => !prev);
          }}
          onCloseMoreMenu={() => setIsMoreMenuOpen(false)}
          onClose={onClose}
          onEnterDetailMode={() => setDetailMode(true)}
          onOpenWysiwygModal={
            isExistingLocalPiece && task && onOpenWysiwygModal
              ? () => onOpenWysiwygModal(task)
              : undefined
          }
          onSendToPC={onSendToPC}
          onSendToDevice={onSendToDevice}
          onOpenFocusModal={onOpenFocusModal}
          onOpenParentSelector={() => setIsParentSelectorOpen(true)}
          onOpenPresetModal={() => setIsTaskPresetModalOpen(true)}
          onDelete={() => void handleDelete()}
          onPromote={() => void handlePromote()}
          onDemote={() => void handleDemote()}
          onDuplicate={handleDuplicate}
        />

        {/* === BODY === */}
        <div className="flex flex-col gap-4">
          {internalMode === 'create' && (
            <div className="flex gap-2 p-1 bg-surface-subtle rounded-xl border border-line-subtle">
              {(['LOCAL', 'NOTION'] as const).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setEditForm({ ...editForm, source: src })}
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

          {currentParentTask && (
            <div className="flex items-center -mb-2 pl-1">
              <button
                type="button"
                onClick={() => openTaskModal(currentParentTask)}
                className="flex items-center gap-1.5 text-xs font-medium text-fg-subtle hover:text-fg-secondary transition-all group"
                title="親プロジェクトを開く"
              >
                <CornerLeftUp className="w-3.5 h-3.5 text-orange-400 group-hover:-translate-y-0.5 group-hover:-translate-x-0.5 transition-transform duration-200" />
                <span className="truncate max-w-70 underline-offset-4 group-hover:underline">
                  {currentParentTask.title}
                </span>
              </button>
            </div>
          )}

          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Text className="h-4 w-4 text-fg-subtle" />
            </div>
            <input
              type="text"
              value={editForm.title}
              onChange={(e) =>
                setEditForm({ ...editForm, title: e.target.value })
              }
              className="w-full bg-inset border border-line rounded-xl p-3 pl-9 text-fg text-sm focus:border-neon focus:outline-none"
              placeholder="Task title..."
              ref={titleInputRef}
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="relative flex flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Calendar className="h-4 w-4 text-fg-subtle" />
              </div>
              <input
                type="date"
                value={editForm.start_date || ''}
                onChange={(e) => {
                  const dateUpdates = getPieceDateRangeUpdate(
                    editForm.start_date,
                    editForm.end_date,
                    e.target.value,
                  );
                  setEditForm({
                    ...editForm,
                    ...dateUpdates,
                    ...(!e.target.value
                      ? { start_time: null, end_time: null }
                      : {}),
                  });
                }}
                className="noir-input pl-9 w-full box-border appearance-none min-w-0"
              />
            </div>

            {renderStatusSelect()}
          </div>

          <div className="flex flex-col gap-1 flex-1">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 pt-3 flex items-start pointer-events-none">
                <MessageSquare className="h-4 w-4 text-fg-subtle" />
              </div>
              <textarea
                value={editForm.note}
                onChange={(e) =>
                  setEditForm({ ...editForm, note: e.target.value })
                }
                rows={2}
                className={`w-full bg-inset border rounded-xl p-3 pl-9 text-fg text-sm focus:outline-none resize-none noir-scrollbar ${
                  isNoteTooLong
                    ? 'border-red-500/60 focus:border-red-400'
                    : 'border-line focus:border-neon'
                }`}
                placeholder="Note... (optional)"
              />
            </div>
            <div className="flex items-center justify-between gap-2 px-1">
              {isNoteTooLong ? (
                <p role="alert" className="text-[11px] text-status-danger">
                  {PIECE_NOTE_MAX_LENGTH}文字以内にしてください
                  {isExistingNotionPiece ? '（詳細画面からBodyへ移動可）' : ''}
                </p>
              ) : (
                <span />
              )}
              <span
                className={`font-mono text-[10px] ${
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
          </div>

          {editForm.url || isUrlInputOpen ? (
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <LinkIcon className="h-4 w-4 text-fg-subtle" />
                </div>
                <input
                  type="url"
                  value={editForm.url}
                  onChange={(e) =>
                    setEditForm({ ...editForm, url: e.target.value })
                  }
                  onBlur={() => {
                    if (!editForm.url) setIsUrlInputOpen(false);
                  }}
                  className="w-full bg-inset border border-line rounded-xl py-3 pl-9 pr-3 text-fg text-sm focus:border-neon focus:outline-none"
                  placeholder="https://... (optional)"
                />
              </div>
              {editForm.url && (
                <>
                  {(() => {
                    const paperlessId = extractPaperlessDocumentId(editForm.url);
                    if (!paperlessId || !onOpenDocumentOnPC) return null;
                    return (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          void onOpenDocumentOnPC(paperlessId);
                          onClose();
                        }}
                        className="p-3 bg-surface-subtle border border-line hover:bg-surface-hover rounded-xl text-status-info hover:text-status-info transition-colors shrink-0"
                        title="PCで開く"
                        aria-label="PCで開く"
                      >
                        <MonitorUp className="w-4 h-4" />
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleGleisLink(editForm.url, onClose);
                    }}
                    className="p-3 bg-surface-subtle border border-line hover:bg-surface-hover rounded-xl text-fg-muted hover:text-fg transition-colors shrink-0"
                    title="開く"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsUrlInputOpen(true)}
              className="self-start flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-subtle border border-line text-xs text-fg-muted hover:text-fg hover:bg-surface-hover transition-colors"
              aria-label="URLを追加"
            >
              <LinkIcon className="w-3.5 h-3.5" />
              URL
              <span className="text-fg-subtle">+</span>
            </button>
          )}

          {isExistingLocalPiece && task && onOpenWysiwygModal && (
            <button
              type="button"
              onClick={() => onOpenWysiwygModal(task)}
              className="flex w-full items-center justify-between rounded-xl border border-line bg-surface-subtle px-3 py-2.5 text-xs font-semibold text-fg-secondary transition-colors hover:border-neon/40 hover:bg-surface-hover hover:text-fg group"
            >
              <span className="flex items-center gap-2">
                <FilePenLine className="h-4 w-4 text-neon" />
                <span>WYSIWYG 本文エディタ</span>
              </span>
              {task.has_body ? (
                <span className="rounded-md border border-neon/30 bg-neon/10 px-2 py-0.5 text-[10px] font-bold text-neon">
                  本文あり
                </span>
              ) : (
                <span className="text-[11px] font-normal text-fg-subtle group-hover:text-fg-muted">
                  開く
                </span>
              )}
            </button>
          )}

          {internalMode === 'edit' && (
            <div
              className={
                totalCount > 0
                  ? 'mt-2 border-t border-line pt-4'
                  : 'flex justify-start'
              }
            >
              <button
                type="button"
                onClick={() => onOpenProjectModal(task as Task)}
                className={`flex items-center justify-between transition-colors group ${
                  totalCount > 0
                    ? 'w-full p-3 rounded-lg bg-surface-subtle hover:bg-surface-hover border border-line-subtle'
                    : 'gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-subtle hover:bg-surface-hover border border-line text-xs text-fg-muted hover:text-fg'
                }`}
              >
                <div
                  className={`flex items-center gap-2 ${
                    totalCount > 0
                      ? 'text-sm font-bold text-fg-secondary group-hover:text-fg'
                      : ''
                  } transition-colors`}
                >
                  <FolderKanban
                    className={`w-4 h-4 ${
                      totalCount > 0 ? 'text-status-info' : 'text-fg-subtle'
                    }`}
                  />
                  Project Workspace
                  {totalCount === 0 && <span className="text-fg-subtle">+</span>}
                </div>

                {totalCount > 0 && (
                  <div
                    className={`text-xs font-mono px-2 py-1 rounded transition-colors ${
                      completedCount === totalCount
                        ? 'bg-emerald-500/20 text-status-success'
                        : 'bg-inset-subtle text-fg-muted group-hover:text-fg-secondary'
                    }`}
                  >
                    {completedCount} / {totalCount} Done
                  </div>
                )}
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={
            isMovingNoteToBody || hasInvalidSchedule || isNoteTooLong
          }
          title="Save Task (Ctrl+Enter)"
          className="w-full bg-neon text-on-accent font-bold py-3 rounded-xl disabled:opacity-50 flex items-center justify-center gap-2"
        >
          Save Task
        </button>
      </div>

      {sharedSubModals}
    </div>
  );
}
