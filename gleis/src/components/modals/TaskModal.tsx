'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  AlignLeft,
  ArrowDownToLine,
  Briefcase,
  Calendar,
  CheckSquare,
  ChevronDown,
  ClipboardList,
  Copy,
  CornerLeftUp,
  ExternalLink,
  Eye,
  FileText,
  Flame,
  FolderKanban,
  Info,
  Leaf,
  LinkIcon,
  ListTodo,
  Loader2,
  Minimize2,
  MessageSquare,
  MonitorUp,
  MoreHorizontal,
  PenLine,
  Save,
  Sparkles,
  SquareArrowUp,
  Tag,
  Text,
  Trash2,
  X,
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
import { toggleChecklistLine } from '@atlas/shared/markdown';
import {
  PIECE_NOTE_MAX_LENGTH,
  appendPieceMarkdownBlocks,
  fetchPieceBlocks,
  type NotionBlock,
} from '@atlas/shared/notion';
import type { AtlasDevice } from '@atlas/shared/hooks/useAtlasWebSocket';
import { buildPieceShareActions } from '@atlas/shared/share';
import { triggerHaptics } from '@/lib/haptics';
import { formatMarkdown } from '@/utils/formatMarkdown';
import { useConfirm } from '@atlas/shared/hooks/useConfirm';
import ApplyTaskPresetModal from '@/components/modals/ApplyTaskPresetModal';
import MarkdownPreview from '@/components/ui/MarkdownPreview';
import NotionBodyViewer from './task-modal/NotionBodyViewer';
import ParentTaskPickerModal from './task-modal/ParentTaskPickerModal';
import ShareMenuButton from './task-modal/ShareMenuButton';
import TaskModalHeader from './task-modal/TaskModalHeader';
import TaskScheduleSection from './task-modal/TaskScheduleSection';

const TASK_STATUSES = ['INBOX', 'Waiting', 'Going', 'Wrapper', 'Done'] as const;
const PIECE_AREAS = ['Work', 'Life'] as const;
const PIECE_TYPES = ['Task', 'Event', 'Note', 'Memo'] as const;

type PieceArea = (typeof PIECE_AREAS)[number];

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
  url: string | null;
  source?: string;
  parent_id: string | null;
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
  openTaskModal,
  handleGleisLink,
}: TaskModalProps) {
  const { addToast } = useToast();
  const { confirm, confirmProps } = useConfirm();

  const [editForm, setEditForm] = useState<{
    title: string;
    note: string;
    area: PieceArea;
    status: TaskStatus;
    start_date: string | null;
    start_time: string | null;
    end_date: string | null;
    end_time: string | null;
    source: string;
    id: string;
    url: string;
    topics: string[];
    type: string;
    fkw: string[];
    parent_id: string | null;
  }>({
    title: '',
    note: '',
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
  });
  const [isSaving] = useState(false);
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
  const focusTitleInput = () => {
    setTimeout(() => {
      titleInputRef.current?.focus();
    }, 100);
  };

  // Notion Body Blocks state (詳細編集モード用：最大2階層一括取得、3階層以降はボタン取得)
  const [notionBlocks, setNotionBlocks] = useState<NotionBlock[] | null>(null);
  const [isLoadingBlocks, setIsLoadingBlocks] = useState(false);
  const [blocksError, setBlocksError] = useState('');
  const [isMovingNoteToBody, setIsMovingNoteToBody] = useState(false);
  const [noteEditorMode, setNoteEditorMode] = useState<'edit' | 'preview'>(
    'edit',
  );
  const [isFormattingNote, setIsFormattingNote] = useState(false);
  const loadedBlocksPieceIdRef = useRef<string | null>(null);
  const detailNoteTextareaRef = useRef<HTMLTextAreaElement>(null);
  const isFormattingNoteRef = useRef(false);
  const isMountedRef = useRef(true);
  const noteValueRef = useRef(editForm.note);
  const noteEditorModeRef = useRef(noteEditorMode);

  noteValueRef.current = editForm.note;
  noteEditorModeRef.current = noteEditorMode;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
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
        url: task?.url || '',
        source: task?.source || 'LOCAL',
        parent_id: task?.parent_id || null,
      });
      setIsUrlInputOpen(Boolean(task?.url));
      if ((task?.title || '') === '') focusTitleInput();
    }
    setIsDetailMode(false);
    setIsShareMenuOpen(false);
    setIsMoreMenuOpen(false);
    setIsStatusMenuOpen(false);
    if (!isOpen) setIsTaskPresetModalOpen(false);
    setIsParentSelectorOpen(false);
    setNotionBlocks(null);
    setBlocksError('');
    setIsLoadingBlocks(false);
    setIsMovingNoteToBody(false);
    setNoteEditorMode('edit');
    setIsFormattingNote(false);
    isFormattingNoteRef.current = false;
    loadedBlocksPieceIdRef.current = null;
  }, [isOpen, mode, task]);

  const isExistingNotionPiece = Boolean(
    internalMode === 'edit' &&
      task?.id &&
      editForm.id &&
      editForm.source === 'NOTION',
  );

  const shareActions = buildPieceShareActions({
    pieceId: internalMode === 'edit' ? task?.id || editForm.id : null,
    source: editForm.source,
    hasExtension: Boolean(hasExtension && onSendToPC),
    otherDevices,
  });

  const loadNotionBlocks = useCallback(
    async (pieceId: string, signal?: AbortSignal) => {
      setIsLoadingBlocks(true);
      setBlocksError('');
      try {
        const blocks = await fetchPieceBlocks(pieceId, { depth: 2, signal });
        if (signal?.aborted) return;
        setNotionBlocks(blocks);
        loadedBlocksPieceIdRef.current = pieceId;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        console.error('Failed to load Notion blocks:', error);
        setBlocksError('Notion 本文の取得に失敗しました');
      } finally {
        if (!signal?.aborted) {
          setIsLoadingBlocks(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!isOpen || !isDetailMode || !isExistingNotionPiece) return;
    if (loadedBlocksPieceIdRef.current === editForm.id) return;

    const controller = new AbortController();
    void loadNotionBlocks(editForm.id, controller.signal);
    return () => controller.abort();
  }, [
    isOpen,
    isDetailMode,
    isExistingNotionPiece,
    editForm.id,
    loadNotionBlocks,
  ]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        shareMenuRef.current &&
        !shareMenuRef.current.contains(event.target as Node)
      ) {
        setIsShareMenuOpen(false);
      }
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(event.target as Node)
      ) {
        setIsMoreMenuOpen(false);
      }
      if (
        statusMenuRef.current &&
        !statusMenuRef.current.contains(event.target as Node)
      ) {
        setIsStatusMenuOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const { isInvalid: hasInvalidSchedule } = getScheduleRangeValidation({
    start_date: editForm.start_date,
    start_time: editForm.start_time,
    end_date: editForm.end_date,
    end_time: editForm.end_time,
  });

  const noteLength = editForm.note.length;
  const isNoteTooLong = noteLength > PIECE_NOTE_MAX_LENGTH;

  const handleSave = async () => {
    if (hasInvalidSchedule || isMovingNoteToBody || isFormattingNote) return;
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

    const payload: TaskSavePayload = {
      title: editForm.title || 'No Title',
      area: editForm.area,
      status: editForm.status || 'INBOX',
      ...normalizedSchedule,
      type: editForm.type || 'Task',
      topics: editForm.topics || [],
      fkw: editForm.fkw || [],
      note: editForm.note || '',
      url: editForm.url || null,
      source: isEdit ? task.source : editForm.source || 'LOCAL',
      parent_id: editForm.parent_id,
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
    if (!isExistingNotionPiece || isMovingNoteToBody) return;
    const noteToMove = editForm.note;
    if (!noteToMove.trim()) return;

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
      setNoteEditorMode('edit');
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

  const handleFormatDetailNote = useCallback(async () => {
    if (isFormattingNoteRef.current) return;
    const snapshot = noteValueRef.current;
    if (!snapshot.trim()) return;

    isFormattingNoteRef.current = true;
    setIsFormattingNote(true);
    try {
      const el = detailNoteTextareaRef.current;
      const cursorOffset = el?.selectionStart ?? undefined;
      const result = await formatMarkdown(snapshot, { cursorOffset });

      if (!isMountedRef.current) return;

      if (result.changed) {
        if (noteValueRef.current !== snapshot) return;
        setEditForm((prev) =>
          prev.note === snapshot ? { ...prev, note: result.formatted } : prev,
        );
        triggerHaptics(8);
        addToast('Markdown を整形しました', 'info');

        if (el && typeof result.cursorOffset === 'number') {
          const nextCursor = result.cursorOffset;
          requestAnimationFrame(() => {
            if (isMountedRef.current && noteEditorModeRef.current === 'edit') {
              el.focus();
              el.setSelectionRange(nextCursor, nextCursor);
            }
          });
        }
      } else {
        addToast('すでに整形済みです', 'info');
      }
    } catch (error) {
      console.error('Detail note Markdown format failed:', error);
      if (isMountedRef.current) {
        addToast('Markdown の整形に失敗しました', 'alert');
      }
    } finally {
      isFormattingNoteRef.current = false;
      if (isMountedRef.current) {
        setIsFormattingNote(false);
      }
    }
  }, [addToast]);

  const handleSwitchDetailNoteToPreview = useCallback(async () => {
    if (noteEditorModeRef.current === 'preview' || isFormattingNoteRef.current)
      return;

    const snapshot = noteValueRef.current;
    if (!snapshot.trim()) {
      setNoteEditorMode('preview');
      return;
    }

    isFormattingNoteRef.current = true;
    setIsFormattingNote(true);
    try {
      const result = await formatMarkdown(snapshot);
      if (!isMountedRef.current) return;
      if (result.changed) {
        setEditForm((prev) =>
          prev.note === snapshot ? { ...prev, note: result.formatted } : prev,
        );
      }
    } catch (error) {
      console.error('Detail note auto-format on preview failed:', error);
    } finally {
      isFormattingNoteRef.current = false;
      if (isMountedRef.current) {
        setIsFormattingNote(false);
        setNoteEditorMode('preview');
      }
    }
  }, []);

  const handleToggleDetailNoteChecklist = useCallback((lineIndex: number) => {
    setEditForm((prev) => {
      const nextNote = toggleChecklistLine(prev.note, lineIndex);
      if (nextNote === prev.note) return prev;
      return { ...prev, note: nextNote };
    });
  }, []);

  const handleInsertDetailNoteChecklist = useCallback(() => {
    const el = detailNoteTextareaRef.current;
    const currentNote = noteValueRef.current;
    if (!el) {
      setEditForm((prev) => ({
        ...prev,
        note: prev.note ? `${prev.note.trimEnd()}\n- [ ] ` : '- [ ] ',
      }));
      return;
    }
    const start = el.selectionStart ?? currentNote.length;
    const end = el.selectionEnd ?? currentNote.length;
    const prefix =
      start > 0 && currentNote[start - 1] !== '\n' ? '\n- [ ] ' : '- [ ] ';
    const next = `${currentNote.slice(0, start)}${prefix}${currentNote.slice(end)}`;
    setEditForm((prev) => ({ ...prev, note: next }));
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + prefix.length;
      el.setSelectionRange(cursor, cursor);
    });
  }, []);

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
        'タスク昇格確認',
        <>タスクをNotionに昇格させますか？</>,
        '昇格する',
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
      addToast('タスクを昇格させました', 'info');
      onSuccess();
    } catch (e) {
      console.warn(e);
      addToast('タスクの昇格に失敗しました', 'alert');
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
    }));
    setNotionBlocks(null);
    setBlocksError('');
    loadedBlocksPieceIdRef.current = null;
    addToast('タスクを複製しました。編集して保存してください。', 'info');
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen || isParentSelectorOpen) return;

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
        if (
          editForm.source === 'LOCAL' &&
          internalMode === 'edit' &&
          task?.id
        ) {
          void handlePromote();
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
        setEditForm({ ...editForm, status: 'Done' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isOpen,
    isParentSelectorOpen,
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
        className={`w-full p-3 rounded-xl border bg-black/50 text-white flex items-center justify-between transition-colors focus:outline-none ${
          isStatusMenuOpen
            ? 'border-neon'
            : 'border-white/10 hover:border-white/30'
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
          className={`w-4 h-4 text-gray-500 shrink-0 transition-transform duration-300 ${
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
                  ? 'bg-white/10 text-white'
                  : 'text-gray-400 hover:bg-white/5 hover:text-white'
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
        className="fixed inset-0 z-50 flex flex-col bg-black/95 backdrop-blur-xl text-white"
      >
        <div className="mx-auto flex h-full w-full max-w-7xl flex-col overflow-hidden px-4 pt-3.5 md:px-8 md:pt-6 md:pb-6">
          {/* Header */}
          <header className="mb-4 flex items-center justify-between gap-3 border-b border-white/10 pb-3.5 shrink-0">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div className="rounded-xl border border-neon/25 bg-neon/10 p-2 text-neon shrink-0">
                {detailIcon}
              </div>
              <div className="min-w-0">
                <h2
                  id="task-detail-modal-title"
                  className="truncate text-base md:text-lg font-bold text-white"
                >
                  {editForm.title ||
                    (internalMode === 'edit' ? '詳細編集' : '新規作成')}
                </h2>
                <p className="text-[11px] font-medium text-gray-500">
                  {editForm.source === 'NOTION'
                    ? 'Notion Piece'
                    : 'Local Piece'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsShareMenuOpen(false);
                  setIsMoreMenuOpen(false);
                  setIsStatusMenuOpen(false);
                  setIsDetailMode(false);
                }}
                aria-label="コンパクト表示に戻す"
                title="コンパクト表示に戻す"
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

              {internalMode === 'edit' && task && (
                <button
                  type="button"
                  onClick={() => onOpenFocusModal(task)}
                  className="noir-icon-btn hidden md:flex"
                  title="Focus"
                  aria-label="Focus"
                >
                  <Flame className="h-4 w-4 text-amber-500" />
                </button>
              )}

              {internalMode === 'edit' && task?.id && (
                <div className="relative" ref={moreMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsShareMenuOpen(false);
                      setIsMoreMenuOpen((prev) => !prev);
                    }}
                    className={`noir-icon-btn ${isMoreMenuOpen ? 'bg-white/10 text-white' : ''}`}
                    title="その他"
                    aria-label="その他"
                    aria-haspopup="menu"
                    aria-expanded={isMoreMenuOpen}
                  >
                    <MoreHorizontal className="h-4 w-4" />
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
                          setIsMoreMenuOpen(false);
                          onOpenFocusModal(task);
                        }}
                        className="w-full text-left px-4 py-3 text-sm text-amber-500 hover:bg-white/10 flex items-center gap-3 transition-colors md:hidden"
                      >
                        <Flame className="w-4 h-4" />
                        Focus
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          setIsParentSelectorOpen(true);
                        }}
                        className="w-full text-left px-4 py-3 text-sm text-violet-400 hover:bg-white/10 flex items-center gap-3 transition-colors"
                      >
                        <FolderKanban className="w-4 h-4 text-violet-400" />
                        プロジェクト設定
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          setIsTaskPresetModalOpen(true);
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
                          setIsMoreMenuOpen(false);
                          void handleDelete();
                        }}
                        className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-white/10 flex items-center gap-3 transition-colors"
                        title="削除 (Delete)"
                      >
                        <Trash2 className="w-4 h-4" />
                        削除
                      </button>
                      {editForm.source === 'LOCAL' && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsMoreMenuOpen(false);
                            void handlePromote();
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
                          setIsMoreMenuOpen(false);
                          handleDuplicate();
                        }}
                        className="w-full text-left px-4 py-3 text-sm text-blue-400 hover:bg-white/10 flex items-center gap-3 transition-colors border-t border-white/5"
                      >
                        <Copy className="w-4 h-4" />
                        複製
                      </button>
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={
                  isSaving ||
                  isMovingNoteToBody ||
                  isFormattingNote ||
                  hasInvalidSchedule ||
                  isNoteTooLong
                }
                title="Save Task (Ctrl+Enter)"
                className="bg-neon text-white font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 text-xs md:text-sm shadow-[0_0_15px_rgba(0,112,243,0.3)] hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none"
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
              {/* Left Pane: Basic Info (Title / Area / Status / Type) & Schedule */}
              <div className="md:col-span-5 lg:col-span-4 space-y-4 md:overflow-y-auto noir-scrollbar md:pr-1">
                <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 space-y-4">
                  <span className="noir-label block">Basic Info</span>

                  <input
                    type="text"
                    value={editForm.title}
                    onChange={(e) =>
                      setEditForm({ ...editForm, title: e.target.value })
                    }
                    placeholder="Task title..."
                    aria-label="Title"
                    className="w-full bg-transparent font-bold text-xl text-white placeholder:text-gray-600 focus:outline-none border-b border-white/10 focus:border-neon pb-2 transition-colors"
                  />

                  {internalMode === 'create' && (
                    <div className="flex gap-2 p-1 bg-black/50 rounded-xl border border-white/10">
                      {(['LOCAL', 'NOTION'] as const).map((src) => (
                        <button
                          key={src}
                          type="button"
                          onClick={() =>
                            setEditForm({ ...editForm, source: src })
                          }
                          className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold tracking-[0.2em] transition-all ${
                            editForm.source === src
                              ? 'bg-white/10 text-white shadow-sm'
                              : 'text-gray-500 hover:text-gray-300'
                          }`}
                        >
                          {src}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Area */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-gray-400">
                      Area
                    </span>
                    <div
                      role="group"
                      aria-label="Area"
                      className="grid grid-cols-2 gap-1.5 p-1 bg-black/50 rounded-xl border border-white/10"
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
                                ? 'bg-white/12 text-white shadow-sm'
                                : 'text-gray-500 hover:text-gray-300'
                            }`}
                          >
                            {area === 'Work' ? (
                              <Briefcase className="w-3.5 h-3.5 text-sky-400" />
                            ) : (
                              <Leaf className="w-3.5 h-3.5 text-emerald-400" />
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
                      <span className="text-[11px] font-semibold text-gray-400">
                        Status
                      </span>
                      {renderStatusSelect()}
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <label
                        htmlFor="gleis-detail-type-select"
                        className="block text-[11px] font-semibold text-gray-400"
                      >
                        Type
                      </label>
                      <div className="relative">
                        <Tag className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                        <select
                          id="gleis-detail-type-select"
                          aria-label="Type"
                          value={editForm.type || 'Task'}
                          onChange={(e) =>
                            setEditForm({ ...editForm, type: e.target.value })
                          }
                          className="w-full appearance-none rounded-xl border border-white/10 bg-black/50 py-3 pl-9 pr-8 text-sm font-medium text-white scheme-dark transition-colors hover:border-white/30 focus:border-neon focus:outline-none"
                        >
                          {PIECE_TYPES.map((pieceType) => (
                            <option
                              key={pieceType}
                              value={pieceType}
                              className="bg-zinc-900 text-white"
                            >
                              {pieceType}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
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
              </div>

              {/* Right Pane: Note & Notion Body */}
              <div className="md:col-span-7 lg:col-span-8 flex flex-col gap-4 md:overflow-y-auto noir-scrollbar md:pr-1">
                {/* Note Card */}
                <section
                  className={`rounded-2xl border border-white/10 bg-white/[0.04] p-5 md:p-6 flex flex-col gap-3 ${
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
                            ? 'text-red-400 font-bold'
                            : noteLength >= 800
                              ? 'text-amber-400'
                              : 'text-gray-500'
                        }`}
                      >
                        {noteLength} / {PIECE_NOTE_MAX_LENGTH}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {/* Edit / Preview 切替 */}
                      <div className="flex items-center bg-black/40 p-0.5 rounded-xl border border-white/10">
                        <button
                          type="button"
                          onClick={() => setNoteEditorMode('edit')}
                          disabled={isFormattingNote}
                          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-60 ${
                            noteEditorMode === 'edit'
                              ? 'bg-white/15 text-white'
                              : 'text-gray-400 hover:text-gray-200'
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
                              : 'text-gray-400 hover:text-gray-200'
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
                            className="p-1.5 text-gray-400 hover:text-neon hover:bg-white/5 rounded-lg transition-colors"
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
                            className="p-1.5 text-gray-400 hover:text-neon hover:bg-white/5 rounded-lg transition-colors disabled:opacity-40 disabled:pointer-events-none"
                            title="Markdown を整形 (Prettier)"
                            aria-label="Markdown を整形"
                          >
                            <Sparkles
                              className={`w-3.5 h-3.5 ${
                                isFormattingNote
                                  ? 'animate-pulse text-neon'
                                  : ''
                              }`}
                            />
                          </button>
                        </>
                      )}

                      {isExistingNotionPiece && editForm.note.trim() && (
                        <button
                          type="button"
                          onClick={() => void handleMoveNoteToBody()}
                          disabled={isMovingNoteToBody || isFormattingNote}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-neon/35 bg-neon/10 px-2.5 py-1 text-xs font-semibold text-sky-300 hover:bg-neon/20 disabled:opacity-50 transition-colors"
                          title="Note を Markdown ブロックに変換して Notion 本文へ移動し、Note 欄を空にします"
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
                      className={`w-full rounded-xl border bg-black/40 p-3.5 text-sm md:text-base leading-relaxed text-gray-100 placeholder:text-gray-600 focus:outline-none noir-scrollbar ${
                        isNoteTooLong
                          ? 'border-red-500/60 focus:border-red-400'
                          : 'border-white/10 focus:border-neon'
                      } ${
                        isExistingNotionPiece
                          ? 'min-h-[160px] resize-y'
                          : 'flex-1 min-h-[300px] resize-y md:resize-none'
                      }`}
                    />
                  ) : (
                    <div
                      className={`w-full rounded-xl border bg-black/40 p-3.5 overflow-y-auto noir-scrollbar ${
                        isNoteTooLong
                          ? 'border-red-500/60'
                          : 'border-white/10'
                      } ${
                        isExistingNotionPiece
                          ? 'min-h-[160px] max-h-[360px]'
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
                    <p role="alert" className="text-xs text-red-400">
                      メモは{PIECE_NOTE_MAX_LENGTH}文字以内で入力してください。
                      {isExistingNotionPiece
                        ? '「Bodyへ移動」で Notion 本文へ退避できます。'
                        : ''}
                    </p>
                  )}
                </section>

                {/* Notion Body (最大2階層一括取得、3階層以降は + NESTED ボタンで都度取得) */}
                {isExistingNotionPiece && (
                  <NotionBodyViewer
                    blocks={notionBlocks}
                    isLoading={isLoadingBlocks}
                    error={blocksError}
                    onRefresh={() => void loadNotionBlocks(editForm.id)}
                    onFetchChildren={(blockId) =>
                      fetchPieceBlocks(blockId, { depth: 1 })
                    }
                  />
                )}

                {internalMode === 'create' && editForm.source === 'NOTION' && (
                  <div className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-gray-400">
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

  // ============================================================================
  // Compact Modal View (Default)
  // ============================================================================
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="noir-glass w-full max-w-md rounded-2xl p-6 flex flex-col gap-6 relative transition-all duration-300">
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
            setIsMoreMenuOpen((prev) => !prev);
          }}
          onCloseMoreMenu={() => setIsMoreMenuOpen(false)}
          onClose={onClose}
          onEnterDetailMode={() => {
            setIsShareMenuOpen(false);
            setIsStatusMenuOpen(false);
            setIsDetailMode(true);
          }}
          onSendToPC={onSendToPC}
          onSendToDevice={onSendToDevice}
          onOpenFocusModal={onOpenFocusModal}
          onOpenParentSelector={() => setIsParentSelectorOpen(true)}
          onOpenPresetModal={() => setIsTaskPresetModalOpen(true)}
          onDelete={() => void handleDelete()}
          onPromote={() => void handlePromote()}
          onDuplicate={handleDuplicate}
        />

        {/* === BODY === */}
        <div className="flex flex-col gap-4">
          {internalMode === 'create' && (
            <div className="flex gap-2 p-1 bg-white/5 rounded-xl border border-white/5">
              {(['LOCAL', 'NOTION'] as const).map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setEditForm({ ...editForm, source: src })}
                  className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold tracking-[0.2em] transition-all ${
                    editForm.source === src
                      ? 'bg-white/10 text-white shadow-sm'
                      : 'text-gray-500 hover:text-gray-300'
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
                className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-200 transition-all group"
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
              <Text className="h-4 w-4 text-gray-500" />
            </div>
            <input
              type="text"
              value={editForm.title}
              onChange={(e) =>
                setEditForm({ ...editForm, title: e.target.value })
              }
              className="w-full bg-black/50 border border-white/10 rounded-xl p-3 pl-9 text-white text-sm focus:border-neon focus:outline-none"
              placeholder="Task title..."
              ref={titleInputRef}
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="relative flex flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Calendar className="h-4 w-4 text-gray-500" />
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
                <MessageSquare className="h-4 w-4 text-gray-500" />
              </div>
              <textarea
                value={editForm.note}
                onChange={(e) =>
                  setEditForm({ ...editForm, note: e.target.value })
                }
                rows={2}
                className={`w-full bg-black/50 border rounded-xl p-3 pl-9 text-white text-sm focus:outline-none resize-none noir-scrollbar ${
                  isNoteTooLong
                    ? 'border-red-500/60 focus:border-red-400'
                    : 'border-white/10 focus:border-neon'
                }`}
                placeholder="Note... (optional)"
              />
            </div>
            <div className="flex items-center justify-between gap-2 px-1">
              {isNoteTooLong ? (
                <p role="alert" className="text-[11px] text-red-400">
                  {PIECE_NOTE_MAX_LENGTH}文字以内にしてください
                  {isExistingNotionPiece ? '（詳細画面からBodyへ移動可）' : ''}
                </p>
              ) : (
                <span />
              )}
              <span
                className={`font-mono text-[10px] ${
                  isNoteTooLong
                    ? 'text-red-400 font-bold'
                    : noteLength >= 800
                      ? 'text-amber-400'
                      : 'text-gray-500'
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
                  <LinkIcon className="h-4 w-4 text-gray-500" />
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
                  className="w-full bg-black/50 border border-white/10 rounded-xl py-3 pl-9 pr-3 text-white text-sm focus:border-neon focus:outline-none"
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
                        className="p-3 bg-white/5 border border-white/10 hover:bg-white/10 rounded-xl text-sky-400 hover:text-sky-300 transition-colors shrink-0"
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
                    className="p-3 bg-white/5 border border-white/10 hover:bg-white/10 rounded-xl text-gray-400 hover:text-white transition-colors shrink-0"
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
              className="self-start flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
              aria-label="URLを追加"
            >
              <LinkIcon className="w-3.5 h-3.5" />
              URL
              <span className="text-gray-500">+</span>
            </button>
          )}

          {internalMode === 'edit' && (
            <div
              className={
                totalCount > 0
                  ? 'mt-6 border-t border-white/10 pt-4'
                  : 'flex justify-start'
              }
            >
              <button
                type="button"
                onClick={() => onOpenProjectModal(task as Task)}
                className={`flex items-center justify-between transition-colors group ${
                  totalCount > 0
                    ? 'w-full p-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/5'
                    : 'gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-zinc-400 hover:text-white'
                }`}
              >
                <div
                  className={`flex items-center gap-2 ${
                    totalCount > 0
                      ? 'text-sm font-bold text-zinc-300 group-hover:text-white'
                      : ''
                  } transition-colors`}
                >
                  <FolderKanban
                    className={`w-4 h-4 ${
                      totalCount > 0 ? 'text-blue-400' : 'text-zinc-500'
                    }`}
                  />
                  Project Workspace
                  {totalCount === 0 && <span className="text-zinc-500">+</span>}
                </div>

                {totalCount > 0 && (
                  <div
                    className={`text-xs font-mono px-2 py-1 rounded transition-colors ${
                      completedCount === totalCount
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-black/30 text-zinc-400 group-hover:text-zinc-300'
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
            isMovingNoteToBody ||
            hasInvalidSchedule ||
            isNoteTooLong
          }
          title="Save Task (Ctrl+Enter)"
          className="w-full bg-neon text-white font-bold py-3 rounded-xl disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {isSaving ? 'Saving...' : 'Save Task'}
        </button>
      </div>

      {sharedSubModals}
    </div>
  );
}
