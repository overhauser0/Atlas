'use client';

import { useState, useEffect, useRef } from 'react';
import {
  Calendar,
  ChevronDown,
  CornerLeftUp,
  ExternalLink,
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
  extractTransferredPiece,
  getNotionLinkById,
  getPieceDateRangeUpdate,
  getStatusColor,
  mergeTransferredPieceIntoForm,
  sortByStartDate,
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
import type { OpenWysiwygPipParams } from '@/hooks/useWysiwygPipSession';
import { hasNonBodyTaskChanges } from '@/utils/documentPip';
import { useConfirm } from '@atlas/shared/hooks/useConfirm';
import ApplyTaskPresetModal from '@/components/modals/ApplyTaskPresetModal';
import ParentTaskPickerModal from './task-modal/ParentTaskPickerModal';
import TaskDetailView, {
  type DetailBodyViewMode,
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
  initialDetailMode?: boolean;
  pipBodySync?: {
    pieceId: string;
    body: string;
    saved: boolean;
    version: number;
  } | null;
  allTasks: Task[];
  subTaskMap: Record<string, { total: number; done: number }>;
  onClose: () => void;
  onSave: (
    taskId: string | null,
    payload: TaskSavePayload,
  ) => Promise<Partial<Task> | null | void>;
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
  openTaskModal: (task: Task) => void;
  handleGleisLink: (url: string, callback?: () => void) => void;
  isPipSupported?: boolean;
  activePipPieceId?: string | null;
  onOpenWysiwygPip?: (params: OpenWysiwygPipParams) => Promise<boolean>;
  onFocusWysiwygPip?: () => void;
  onCloseWysiwygPip?: () => Promise<void>;
  onReturnFromWysiwygPip?: () => Promise<void>;
  onSyncPipTitle?: (pieceId: string, nextTitle: string) => void;
}

export default function TaskModal({
  isOpen,
  mode,
  task,
  initialDetailMode = false,
  pipBodySync = null,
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
  openTaskModal,
  handleGleisLink,
  isPipSupported = false,
  activePipPieceId = null,
  onOpenWysiwygPip,
  onFocusWysiwygPip,
  onCloseWysiwygPip,
  onReturnFromWysiwygPip,
  onSyncPipTitle,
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
  const [savedTaskSnapshot, setSavedTaskSnapshot] =
    useState<Partial<Task> | null>(task);
  const [isSaving, setIsSaving] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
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
  const [bodyViewMode, setBodyViewMode] =
    useState<DetailBodyViewMode>('wysiwyg');
  const [bodySyncVersion, setBodySyncVersion] = useState(0);
  const [isBodyOverlayOpen, setIsBodyOverlayOpen] = useState(false);
  const [isBodyFullscreen, setIsBodyFullscreen] = useState(false);
  const lastPipSyncVersionRef = useRef<number>(0);

  const effectiveTask = savedTaskSnapshot ?? task;

  const isExistingNotionPiece = Boolean(
    internalMode === 'edit' &&
      editForm.id &&
      editForm.source === 'NOTION',
  );

  const isExistingLocalPiece = Boolean(
    internalMode === 'edit' &&
      editForm.id &&
      editForm.source === 'LOCAL',
  );

  const isActiveInPip = Boolean(
    isExistingLocalPiece && activePipPieceId && editForm.id === activePipPieceId,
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
    enabled: isOpen && isDetailMode && isExistingLocalPiece && !isActiveInPip,
    onLoaded: (fetchedBody) => {
      setEditForm((prev) => ({ ...prev, body: fetchedBody }));
      setBodySyncVersion((v) => v + 1);
    },
  });

  const {
    isFormatting: isFormattingBody,
    textareaRef: detailBodyTextareaRef,
    handleFormatMarkdown: handleFormatDetailBody,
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
      setSavedTaskSnapshot(task);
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
      if ((task?.title || '') === '' && !initialDetailMode) {
        titleFocusTimer = setTimeout(() => {
          titleInputRef.current?.focus();
        }, 100);
      }
    }
    setIsDetailMode(Boolean(isOpen && initialDetailMode));
    setIsSaving(false);
    setIsTransferring(false);
    setIsBodyFullscreen(false);
    setIsShareMenuOpen(false);
    setIsMoreMenuOpen(false);
    setIsStatusMenuOpen(false);
    if (!isOpen) setIsTaskPresetModalOpen(false);
    setIsParentSelectorOpen(false);
    setIsMovingNoteToBody(false);
    setBodyViewMode('wysiwyg');
    setBodySyncVersion((v) => v + 1);
    setIsBodyOverlayOpen(false);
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
    initialDetailMode,
    resetNotionBlocks,
    resetLocalBody,
    resetBodyEditor,
  ]);

  useEffect(() => {
    if (!isOpen || !pipBodySync) return;
    if (pipBodySync.version === lastPipSyncVersionRef.current) return;
    if (editForm.id !== pipBodySync.pieceId) return;

    lastPipSyncVersionRef.current = pipBodySync.version;
    setEditForm((prev) => ({ ...prev, body: pipBodySync.body }));
    // 未保存のまま戻した場合はサーバーからの再取得上書きを防ぎつつ dirty 状態を維持する
    markLocalBodySynced(
      pipBodySync.saved
        ? pipBodySync.body
        : `${pipBodySync.body}\0__unsaved_from_pip__`,
    );
    setBodySyncVersion((v) => v + 1);
    setIsDetailMode(true);
  }, [isOpen, pipBodySync, editForm.id, markLocalBodySynced]);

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
    pieceId: internalMode === 'edit' ? editForm.id || effectiveTask?.id : null,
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
      isSaving ||
      isTransferring ||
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

    const isEdit = internalMode === 'edit' && Boolean(editForm.id);
    const taskId = isEdit ? editForm.id : null;
    const normalizedSchedule = normalizeScheduleForApi({
      start_date: editForm.start_date,
      start_time: editForm.start_time,
      end_date: editForm.end_date,
      end_time: editForm.end_time,
    });

    const initialDurationMinutes =
      typeof effectiveTask?.duration_minutes === 'number'
        ? effectiveTask.duration_minutes
        : null;
    const shouldIncludeDuration = isEdit
      ? editForm.duration_minutes !== initialDurationMinutes
      : editForm.duration_minutes !== null;

    const resolvedSource = isEdit
      ? effectiveTask?.source || editForm.source || 'LOCAL'
      : editForm.source || 'LOCAL';
    const shouldIncludeBody =
      resolvedSource === 'LOCAL' &&
      !isActiveInPip &&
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

    const keepOpenAfterSave = isDetailMode;
    if (!keepOpenAfterSave) {
      onClose();
    } else {
      setIsSaving(true);
    }
    onSyncStart();

    try {
      const savedPiece = await onSave(taskId, payload);
      const resolvedId =
        taskId || (typeof savedPiece?.id === 'string' ? savedPiece.id : '');

      if (keepOpenAfterSave) {
        const nextSource: 'NOTION' | 'LOCAL' =
          (savedPiece?.source || resolvedSource) === 'NOTION'
            ? 'NOTION'
            : 'LOCAL';
        if (!isEdit && resolvedId) {
          setInternalMode('edit');
          setEditForm((prev) => ({
            ...prev,
            id: resolvedId,
            source: nextSource,
          }));
        }
        setSavedTaskSnapshot((prev) => ({
          ...(prev ?? {}),
          ...(savedPiece ?? {}),
          ...(resolvedId ? { id: resolvedId } : {}),
          title: payload.title,
          area: payload.area,
          status: payload.status,
          start_date: payload.start_date,
          start_time: payload.start_time ?? null,
          end_date: payload.end_date,
          end_time: payload.end_time ?? null,
          type: payload.type,
          topics: payload.topics,
          fkw: payload.fkw,
          note: payload.note,
          url: payload.url ?? '',
          source: nextSource,
          parent_id: payload.parent_id,
          duration_minutes: editForm.duration_minutes,
        }));
        if (
          resolvedSource === 'LOCAL' &&
          !isActiveInPip &&
          (shouldIncludeBody || !isEdit)
        ) {
          markLocalBodySynced(editForm.body);
        }
      }

      if (resolvedId && isActiveInPip) {
        onSyncPipTitle?.(resolvedId, payload.title);
      }
      onSuccess();
      if (payload.status === 'Done') triggerHaptics(12);
      addToast('タスクを保存しました', 'info');
    } catch (e) {
      console.warn(e);
      addToast('タスクの保存に失敗しました', 'alert');
    } finally {
      if (keepOpenAfterSave) {
        setIsSaving(false);
      }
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
        setBodySyncVersion((v) => v + 1);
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
            setBodySyncVersion((v) => v + 1);
            throw new Error(`Note のクリアに失敗しました (${patchRes.status})`);
          }
        }

        setEditForm((prev) => ({ ...prev, note: '', body: nextBody }));
        setBodySyncVersion((v) => v + 1);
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
    const targetId = editForm.id || effectiveTask?.id;
    if (!targetId) return;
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

    atlasFetch(`/pieces/${targetId}`, { method: 'DELETE' })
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

  const applyTransferredPiece = (
    transferred: Partial<Task> | null,
    targetSource: 'NOTION' | 'LOCAL',
  ) => {
    setIsShareMenuOpen(false);
    setIsMoreMenuOpen(false);
    setIsStatusMenuOpen(false);
    setIsBodyOverlayOpen(false);
    setIsBodyFullscreen(false);

    if (!transferred?.id) {
      onClose();
      return;
    }

    const nextId = transferred.id;
    resetNotionBlocks();
    resetBodyEditor('edit');

    if (targetSource === 'LOCAL') {
      if (typeof transferred.body === 'string') {
        markLocalBodySynced(transferred.body);
      } else {
        resetLocalBody();
      }
    } else {
      resetLocalBody();
    }

    setInternalMode('edit');
    setSavedTaskSnapshot((prev) => ({
      ...(prev ?? {}),
      ...transferred,
      id: nextId,
      source: targetSource,
      ...(targetSource === 'NOTION' ? { body: undefined } : {}),
    }));
    setEditForm((prev) =>
      mergeTransferredPieceIntoForm(prev, transferred, targetSource),
    );
    if (transferred.url !== undefined) {
      setIsUrlInputOpen(Boolean(transferred.url));
    }
    setBodySyncVersion((v) => v + 1);
  };

  const handlePromote = async () => {
    if (isTransferring || isSaving || isMovingNoteToBody) return;
    const targetId = editForm.id || effectiveTask?.id;
    if (!targetId || editForm.source !== 'LOCAL') return;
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

    setIsTransferring(true);
    onSyncStart();

    try {
      if (isActiveInPip) {
        await onCloseWysiwygPip?.();
      }

      const response = await atlasFetch(`/pieces/${targetId}/promote`, {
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
      const responseData: unknown = await response.json().catch(() => null);
      const promotedPiece = extractTransferredPiece(responseData);
      applyTransferredPiece(promotedPiece, 'NOTION');
      addToast('Notionへエクスポートしました', 'info');
      onSuccess();
    } catch (e) {
      console.warn(e);
      addToast('Notionへのエクスポートに失敗しました', 'alert');
    } finally {
      setIsTransferring(false);
      onSyncEnd();
    }
  };

  const handleDemote = async () => {
    if (isTransferring || isSaving || isMovingNoteToBody) return;
    const targetId = editForm.id || effectiveTask?.id;
    if (!targetId || editForm.source !== 'NOTION') return;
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

    setIsTransferring(true);
    onSyncStart();

    try {
      const response = await atlasFetch(`/pieces/${targetId}/demote`, {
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
      const responseData: unknown = await response.json().catch(() => null);
      const demotedPiece = extractTransferredPiece(responseData);
      applyTransferredPiece(demotedPiece, 'LOCAL');
      addToast('ローカルへインポートしました', 'info');
      onSuccess();
    } catch (e) {
      console.warn(e);
      addToast('ローカルへのインポートに失敗しました', 'alert');
    } finally {
      setIsTransferring(false);
      onSyncEnd();
    }
  };

  const handleDuplicate = () => {
    if (!editForm.id && !effectiveTask?.id) return;
    setInternalMode('create');
    setSavedTaskSnapshot(null);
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
    setIsBodyOverlayOpen(false);
    if (!next) {
      setIsBodyFullscreen(false);
    }
    setIsDetailMode(next);
  };

  const handleOpenBodyPip = () => {
    if (!isExistingLocalPiece || !onOpenWysiwygPip || isActiveInPip) return;
    const isBodyDirty = isLocalBodyLoaded && editForm.body !== loadedLocalBody;
    const hasOtherChanges = hasNonBodyTaskChanges(effectiveTask, editForm);

    void onOpenWysiwygPip({
      pieceId: editForm.id,
      title: editForm.title,
      initialBody: editForm.body,
      isDirty: isBodyDirty,
    }).then((opened) => {
      if (!opened) return;
      if (!hasOtherChanges) {
        onClose();
      } else {
        setIsBodyFullscreen(false);
        addToast(
          '他項目の未保存変更が残っているため詳細モーダルを維持しました',
          'info',
        );
      }
    });
  };

  const handleChangeBodyViewMode = (nextMode: DetailBodyViewMode) => {
    if (nextMode === bodyViewMode) return;
    if (nextMode === 'wysiwyg') {
      setBodySyncVersion((v) => v + 1);
    } else {
      setIsBodyOverlayOpen(false);
    }
    setBodyViewMode(nextMode);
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

      const activeEl = document.activeElement as HTMLElement | null;
      const isEditableActive = Boolean(
        activeEl &&
          (activeEl.tagName === 'INPUT' ||
            activeEl.tagName === 'TEXTAREA' ||
            activeEl.tagName === 'SELECT' ||
            activeEl.isContentEditable),
      );

      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      if (e.key === 'Delete') {
        if (!isEditableActive && internalMode === 'edit' && editForm.id) {
          e.preventDefault();
          void handleDelete();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (isBodyOverlayOpen) {
          return;
        }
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
        if (isDetailMode && isBodyFullscreen) {
          setIsBodyFullscreen(false);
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
        if (internalMode === 'edit' && editForm.id) {
          if (editForm.source === 'LOCAL') {
            void handlePromote();
          } else if (editForm.source === 'NOTION') {
            void handleDemote();
          }
        }
        return;
      }

      if (cmdOrCtrl && e.key.toLowerCase() === 'o') {
        if (editForm.source === 'NOTION' && editForm.id) {
          e.preventDefault();
          window.location.assign(getNotionLinkById(editForm.id, 'notion'));
        }
        return;
      }

      if (cmdOrCtrl && e.key.toLowerCase() === 'e') {
        if (onSendToPC && editForm.source === 'NOTION' && editForm.id) {
          e.preventDefault();
          onSendToPC(getNotionLinkById(editForm.id, 'https'));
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
        !isTaskPresetModalOpen &&
        !activeEl?.isContentEditable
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
    isBodyFullscreen,
    isBodyOverlayOpen,
    isSaving,
    isTransferring,
    internalMode,
    task,
    savedTaskSnapshot,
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

  const activeTaskId = editForm.id || effectiveTask?.id || null;
  const countData = activeTaskId ? subTaskMap[activeTaskId] : null;
  const completedCount = countData?.done || 0;
  const totalCount = countData?.total || 0;

  const filteredPossibleParents = allTasks.filter((t) => {
    if (activeTaskId && t.id === activeTaskId) return false;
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

      {effectiveTask?.id && (
        <ApplyTaskPresetModal
          isOpen={isTaskPresetModalOpen}
          parentTask={{
            id: effectiveTask.id,
            title: effectiveTask.title || '',
            start_date: effectiveTask.start_date || null,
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
    const childTasks =
      internalMode === 'edit' && editForm.id
        ? sortByStartDate(allTasks.filter((t) => t.parent_id === editForm.id))
        : [];

    return (
      <TaskDetailView
        internalMode={internalMode}
        task={effectiveTask}
        editForm={editForm}
        setEditForm={setEditForm}
        childTasks={childTasks}
        onSelectChildTask={openTaskModal}
        onOpenProjectModal={onOpenProjectModal}
        isExistingNotionPiece={isExistingNotionPiece}
        isExistingLocalPiece={isExistingLocalPiece}
        noteLength={noteLength}
        isNoteTooLong={isNoteTooLong}
        hasInvalidSchedule={hasInvalidSchedule}
        isSaving={isSaving || isTransferring}
        isMovingNoteToBody={isMovingNoteToBody}
        bodyViewMode={bodyViewMode}
        onChangeBodyViewMode={handleChangeBodyViewMode}
        bodySyncKey={`${editForm.id || 'new'}:${bodySyncVersion}`}
        onEditorOverlayOpenChange={setIsBodyOverlayOpen}
        isBodyFullscreen={isBodyFullscreen}
        onToggleBodyFullscreen={setIsBodyFullscreen}
        isPipSupported={isPipSupported}
        isActiveInPip={isActiveInPip}
        onOpenBodyPip={handleOpenBodyPip}
        onFocusBodyPip={() => onFocusWysiwygPip?.()}
        onReturnFromBodyPip={() => {
          void onReturnFromWysiwygPip?.();
        }}
        isFormattingBody={isFormattingBody}
        isLoadingLocalBody={isLoadingLocalBody}
        localBodyError={localBodyError}
        onRefreshLocalBody={() => void loadLocalBody(editForm.id)}
        detailBodyTextareaRef={detailBodyTextareaRef}
        handleFormatDetailBody={handleFormatDetailBody}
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
        onOpenUrl={(url, closeAfter) =>
          handleGleisLink(url, closeAfter ? onClose : undefined)
        }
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
          task={effectiveTask}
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

          {internalMode === 'edit' && (
            <div
              className={
                totalCount > 0
                  ? 'mt-6 border-t border-line pt-4'
                  : 'flex justify-start'
              }
            >
              <button
                type="button"
                onClick={() => {
                  if (effectiveTask) onOpenProjectModal(effectiveTask);
                }}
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
            isSaving ||
            isTransferring ||
            isMovingNoteToBody ||
            hasInvalidSchedule ||
            isNoteTooLong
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
