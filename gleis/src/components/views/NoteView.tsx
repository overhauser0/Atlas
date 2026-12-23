'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  Pin,
  Trash2,
  SquareArrowUp,
  Link as LinkIcon,
  ExternalLink,
  FileText,
  ArrowRight,
  PenLine,
  Code2,
  ListTodo,
  CheckSquare,
  Sparkles,
  Mic,
  MicOff,
  ImagePlus,
  Loader2,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Save,
} from 'lucide-react';
import type { LocalNote } from '@/types';
import { atlasFetch } from '@atlas/shared/api';
import { getChecklistStats } from '@atlas/shared/markdown';
import { ALLOWED_MEDIA_ACCEPT } from '@atlas/shared/media';
import { useLocalPieceImageUpload } from '@atlas/shared/hooks/useLocalPieceImageUpload';
import { useMarkdownAssist } from '@atlas/shared/hooks/useMarkdownAssist';
import { appendPieceMarkdownBlocks } from '@atlas/shared/notion';
import { formatMarkdown } from '@/utils/formatMarkdown';
import { triggerHaptics } from '@/lib/haptics';
import { useVoiceDictation } from '@/hooks/useVoiceDictation';
import type { OpenWysiwygPipParams } from '@/hooks/useWysiwygPipSession';
import { useToast } from '@/components/ui/Toast';
import { IconButton } from '@/components/ui/IconButton';
import FAB from '@/components/ui/FAB';
import SearchBar from '@/components/ui/SearchBar';
import SlashCommandMenu from '@/components/ui/SlashCommandMenu';
import WysiwygEditor from '@/components/ui/WysiwygEditor';

// ==========================================
// 1. Types
// ==========================================

export interface PipNoteSyncPayload {
  noteId: string;
  content: string;
  saved: boolean;
  version: number;
}

type NoteEditorMode = 'wysiwyg' | 'markdown';

interface NoteViewProps {
  notes: LocalNote[];
  isLoading: boolean;
  onRefresh: () => Promise<void>;
  selectedNote: LocalNote | null;
  onNoteOpened: () => void;
  onSyncStart?: () => void;
  onSyncEnd?: () => void;
  confirm: (
    title: string,
    message: React.ReactNode,
    confirmText?: string,
    cancelText?: string,
  ) => Promise<boolean>;
  isPipSupported?: boolean;
  activePipNoteId?: string | null;
  pipNoteSync?: PipNoteSyncPayload | null;
  onOpenNotePip?: (params: OpenWysiwygPipParams) => Promise<boolean>;
  onFocusNotePip?: () => void;
  onReturnFromNotePip?: () => Promise<void>;
  onCloseNotePip?: () => Promise<void>;
  onSyncNotePipTitle?: (noteId: string, nextTitle: string) => void;
}

// ==========================================
// 2. Main Component
// ==========================================
export default function NoteView({
  notes,
  isLoading,
  onRefresh,
  selectedNote,
  onNoteOpened,
  onSyncStart,
  onSyncEnd,
  confirm,
  isPipSupported = false,
  activePipNoteId = null,
  pipNoteSync = null,
  onOpenNotePip,
  onFocusNotePip,
  onReturnFromNotePip,
  onCloseNotePip,
  onSyncNotePipTitle,
}: NoteViewProps) {
  const { addToast } = useToast();

  const [activeNote, setActiveNote] = useState<LocalNote | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredNotes = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!query) return notes;
    return notes.filter(
      (note) =>
        note.title?.toLocaleLowerCase().includes(query) ||
        note.content?.toLocaleLowerCase().includes(query),
    );
  }, [notes, searchQuery]);

  useEffect(() => {
    if (selectedNote) {
      setActiveNote((prev) =>
        prev && prev.id === selectedNote.id ? prev : selectedNote,
      );
      onNoteOpened();
    }
  }, [selectedNote, onNoteOpened]);

  const handleCreateNew = async () => {
    try {
      onSyncStart?.();
      const response = await atlasFetch('/notes', {
        method: 'POST',
        body: JSON.stringify({ title: 'New Note' }),
      });
      if (!response.ok) throw new Error(`Failed to create note (${response.status})`);
      const newNote = await response.json();
      await onRefresh();
      setActiveNote(newNote);
    } catch (error) {
      addToast('ノートの作成に失敗しました', 'alert');
    } finally {
      onSyncEnd?.();
    }
  };

  if (activeNote) {
    return (
      <EditorView
        key={activeNote.id}
        note={activeNote}
        onClose={() => {
          setActiveNote(null);
          onRefresh();
        }}
        addToast={addToast}
        confirm={confirm}
        onSyncStart={onSyncStart}
        onSyncEnd={onSyncEnd}
        isPipSupported={isPipSupported}
        activePipNoteId={activePipNoteId}
        pipNoteSync={pipNoteSync}
        onOpenNotePip={onOpenNotePip}
        onFocusNotePip={onFocusNotePip}
        onReturnFromNotePip={onReturnFromNotePip}
        onCloseNotePip={onCloseNotePip}
        onSyncNotePipTitle={onSyncNotePipTitle}
      />
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden animate-fade-in relative">
      <div className="p-4 border-b border-line-subtle bg-surface-faint shrink-0">
        <SearchBar
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search notes (title, content)..."
        />
      </div>

      <div className="flex-1 overflow-y-auto noir-scrollbar p-4">
        {isLoading ? (
          <div className="text-center text-fg-subtle mt-10">Loading...</div>
        ) : filteredNotes.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-fg-subtle space-y-3">
            <FileText className="w-8 h-8 opacity-50" />
            <p className="text-sm">
              {searchQuery ? 'No matching notes found.' : 'No notes found.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3 pb-24">
            {filteredNotes.map((note) => {
              const checklist = getChecklistStats(note.content);
              const isInPip = activePipNoteId === note.id;
              return (
                <div
                  key={note.id}
                  onClick={() => setActiveNote(note)}
                  // border-l-[3px] と微妙な色付けで「付箋・メモ帳の背表紙」感を出す
                  className="w-full text-left p-4 rounded-xl border border-line-subtle border-l-[3px] border-l-amber-500/40 bg-surface-subtle hover:bg-surface-hover hover:border-line hover:border-l-amber-500/80 transition-all group flex gap-3 cursor-pointer relative shadow-sm"
                >
                  <div className="flex flex-1 items-center min-w-0 gap-4">
                    {note.is_pinned && (
                      <Pin className="w-3.5 h-3.5 text-amber-500/80 shrink-0" />
                    )}
                    <div className="flex flex-col justify-center gap-1.5 min-w-0">
                      <h3 className="text-sm font-bold text-fg-secondary truncate group-hover:text-fg transition-colors">
                        {note.title || 'Untitled'}
                      </h3>
                      {note.content && (
                        <p className="text-xs text-fg-subtle truncate h-4 font-serif opacity-80">
                          {note.content}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center h-full gap-2 md:gap-4">
                    {isInPip && (
                      <span
                        className="inline-flex items-center gap-1 rounded border border-neon/35 bg-neon/10 px-1.5 py-0.5 text-[10px] font-bold text-neon"
                        title="最前面ミニウィンドウ (PiP) で編集中"
                      >
                        <PictureInPicture2 className="h-3 w-3" />
                        <span className="hidden sm:inline">PiP</span>
                      </span>
                    )}
                    {checklist && (
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                          checklist.checked === checklist.total
                            ? 'border-emerald-500/20 bg-emerald-500/10 text-status-success'
                            : 'border-line bg-surface-subtle text-fg-muted'
                        }`}
                        title="チェックリスト進捗"
                      >
                        <CheckSquare className="h-3 w-3" />
                        {checklist.checked}/{checklist.total}
                      </span>
                    )}
                    <div className="text-[10px] font-mono text-fg-faint">
                      {note.updated_at
                        ? note.updated_at
                            .split('T')[0]
                            .substring(5)
                            .replace('-', '/')
                        : ''}
                    </div>
                    {note.url ? (
                      <IconButton
                        icon={<ExternalLink />}
                        href={note.url}
                        target="_blank"
                        title="リンクを開く"
                      />
                    ) : (
                      <div className="h-7 w-7" />
                    )}
                    <div className="p-2">
                      <ArrowRight className="w-4 h-4 text-fg-faint group-hover:text-amber-500/80 transition-all md:-translate-x-2 group-hover:translate-x-0" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <FAB
        onClick={handleCreateNew}
        icon={<PenLine className="w-6 h-6 ml-0.5" />}
        ariaLabel="Create new note"
      />
    </div>
  );
}

// ==========================================
// 3. Editor Sub-Component (WYSIWYG / Markdown / フルスクリーン / PiP)
// ==========================================
function EditorView({
  note,
  onClose,
  addToast,
  confirm,
  onSyncStart,
  onSyncEnd,
  isPipSupported = false,
  activePipNoteId = null,
  pipNoteSync = null,
  onOpenNotePip,
  onFocusNotePip,
  onReturnFromNotePip,
  onCloseNotePip,
  onSyncNotePipTitle,
}: {
  note: LocalNote;
  onClose: () => void;
  addToast: (msg: string, type?: 'info' | 'alert') => void;
  confirm: NoteViewProps['confirm'];
  onSyncStart?: () => void;
  onSyncEnd?: () => void;
  isPipSupported?: boolean;
  activePipNoteId?: string | null;
  pipNoteSync?: PipNoteSyncPayload | null;
  onOpenNotePip?: (params: OpenWysiwygPipParams) => Promise<boolean>;
  onFocusNotePip?: () => void;
  onReturnFromNotePip?: () => Promise<void>;
  onCloseNotePip?: () => Promise<void>;
  onSyncNotePipTitle?: (noteId: string, nextTitle: string) => void;
}) {
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [url, setUrl] = useState(note.url);
  const [isPinned, setIsPinned] = useState(note.is_pinned);
  const [editorMode, setEditorMode] = useState<NoteEditorMode>('wysiwyg');
  const [contentSyncKey, setContentSyncKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isEditorOverlayOpen, setIsEditorOverlayOpen] = useState(false);
  const [isFormatting, setIsFormatting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const isActiveInPip = activePipNoteId === note.id;
  const canPopOutPip =
    isPipSupported && Boolean(onOpenNotePip) && !isActiveInPip;

  const checklistStats = useMemo(() => getChecklistStats(content), [content]);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fullscreenRef = useRef<HTMLDivElement>(null);
  const isMountedRef = useRef(true);
  const isFormattingRef = useRef(false);
  const contentRef = useRef(content);
  const editorModeRef = useRef(editorMode);
  const lastPipSyncVersionRef = useRef<number | null>(null);

  contentRef.current = content;
  editorModeRef.current = editorMode;

  const originalRef = useRef({
    title: note.title,
    content: note.content,
    url: note.url,
    is_pinned: note.is_pinned,
  });
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // PiP 復帰時に最新本文を同期する
  useEffect(() => {
    if (!pipNoteSync) return;
    if (pipNoteSync.noteId !== note.id) return;
    if (pipNoteSync.version === lastPipSyncVersionRef.current) return;

    lastPipSyncVersionRef.current = pipNoteSync.version;
    setContent(pipNoteSync.content);
    setContentSyncKey((k) => k + 1);
    originalRef.current = {
      ...originalRef.current,
      content: pipNoteSync.saved
        ? pipNoteSync.content
        : `${pipNoteSync.content}\0__unsaved_from_pip__`,
    };
  }, [note.id, pipNoteSync]);

  // PiP で開いている間はタイトル変更を小窓へリアルタイム反映
  useEffect(() => {
    if (!isActiveInPip) return;
    onSyncNotePipTitle?.(note.id, title);
  }, [isActiveInPip, note.id, title, onSyncNotePipTitle]);

  const triggerSave = useCallback(
    async (dataToSave: Partial<LocalNote>): Promise<boolean> => {
      if (Object.keys(dataToSave).length === 0) return true;
      setIsSaving(true);
      try {
        const res = await atlasFetch(`/notes/${note.id}`, {
          method: 'PATCH',
          body: JSON.stringify(dataToSave),
        });
        if (!res.ok) throw new Error(`Failed to save note (${res.status})`);
        originalRef.current = { ...originalRef.current, ...dataToSave };
        return true;
      } catch (e) {
        console.error('Auto-save failed:', e);
        return false;
      } finally {
        if (isMountedRef.current) {
          setIsSaving(false);
        }
      }
    },
    [note.id],
  );

  useEffect(() => {
    const hasMetaChanged =
      title !== originalRef.current.title ||
      url !== originalRef.current.url ||
      isPinned !== originalRef.current.is_pinned;
    const hasContentChanged =
      !isActiveInPip && content !== originalRef.current.content;

    if (!hasMetaChanged && !hasContentChanged) return;

    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      const payload: Partial<LocalNote> = {
        title,
        url,
        is_pinned: isPinned,
      };
      if (!isActiveInPip) {
        payload.content = content;
      }
      void triggerSave(payload);
    }, 1000);

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [title, content, url, isPinned, isActiveInPip, triggerSave]);

  const handleSaveNow = useCallback(async () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    const payload: Partial<LocalNote> = {
      title,
      url,
      is_pinned: isPinned,
    };
    if (!isActiveInPip) {
      payload.content = content;
    }
    const ok = await triggerSave(payload);
    if (ok) {
      addToast('ノートを保存しました', 'info');
    } else {
      addToast('ノートの保存に失敗しました', 'alert');
    }
  }, [title, content, url, isPinned, isActiveInPip, triggerSave, addToast]);

  const {
    isSupported: isVoiceSupported,
    isListening: isVoiceListening,
    interimTranscript,
    start: startVoice,
    stop: stopVoice,
  } = useVoiceDictation({
    value: content,
    onChange: setContent,
    textareaRef,
    onError: (msg) => addToast(msg, 'alert'),
  });

  const noteAssist = useMarkdownAssist({
    value: content,
    onChange: (nextContent) => {
      if (isVoiceListening) stopVoice();
      setContent(nextContent);
    },
    textareaRef,
    disabled: isFormatting || editorMode !== 'markdown' || isActiveInPip,
  });

  const {
    isUploading: isUploadingImage,
    isDragOver: isImageDragOver,
    fileInputRef: imageFileInputRef,
    openFilePicker: openImagePicker,
    handleFileInputChange: handleImageFileChange,
    handlePaste: handleImagePaste,
    handleDragOver: handleImageDragOver,
    handleDragLeave: handleImageDragLeave,
    handleDrop: handleImageDrop,
  } = useLocalPieceImageUpload({
    pieceId: null,
    value: content,
    onChange: (nextContent) => {
      if (isVoiceListening) stopVoice();
      setContent(nextContent);
    },
    textareaRef,
    disabled: isFormatting || editorMode !== 'markdown' || isActiveInPip,
    onUploaded: () => addToast('画像を挿入しました', 'info'),
    onError: (msg) => addToast(msg, 'alert'),
  });

  const handleChangeEditorMode = useCallback(
    (nextMode: NoteEditorMode) => {
      if (nextMode === editorModeRef.current || isFormattingRef.current) return;
      if (nextMode === 'wysiwyg') {
        stopVoice();
        setContentSyncKey((k) => k + 1);
      } else {
        setIsEditorOverlayOpen(false);
      }
      setEditorMode(nextMode);
    },
    [stopVoice],
  );

  const handleFormatMarkdown = useCallback(async () => {
    if (isFormattingRef.current || isActiveInPip) return;
    const snapshot = contentRef.current;
    if (!snapshot.trim()) return;

    isFormattingRef.current = true;
    setIsFormatting(true);
    try {
      const el = textareaRef.current;
      const cursorOffset = el?.selectionStart ?? undefined;
      const result = await formatMarkdown(snapshot, { cursorOffset });

      if (!isMountedRef.current) return;

      if (result.changed) {
        if (contentRef.current !== snapshot) return;
        setContent(result.formatted);
        setContentSyncKey((k) => k + 1);
        triggerHaptics(8);
        addToast('Markdown を整形しました', 'info');

        if (el && typeof result.cursorOffset === 'number') {
          const nextCursor = result.cursorOffset;
          requestAnimationFrame(() => {
            if (isMountedRef.current && editorModeRef.current === 'markdown') {
              el.focus();
              el.setSelectionRange(nextCursor, nextCursor);
            }
          });
        }
      } else {
        addToast('すでに整形済みです', 'info');
      }
    } catch (error) {
      console.error('Markdown format failed:', error);
      if (isMountedRef.current) {
        addToast('Markdown の整形に失敗しました', 'alert');
      }
    } finally {
      isFormattingRef.current = false;
      if (isMountedRef.current) {
        setIsFormatting(false);
      }
    }
  }, [addToast, isActiveInPip]);

  const handleInsertChecklist = useCallback(() => {
    if (editorModeRef.current !== 'markdown' || isActiveInPip) return;
    const el = textareaRef.current;
    const current = contentRef.current;
    if (!el) {
      const prefix = current && !current.endsWith('\n') ? '\n' : '';
      setContent(`${current}${prefix}- [ ] `);
      return;
    }

    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? start;
    const before = current.slice(0, start);
    const after = current.slice(end);
    const needsNewline = before.length > 0 && !before.endsWith('\n');
    const insertion = `${needsNewline ? '\n' : ''}- [ ] `;
    const nextValue = `${before}${insertion}${after}`;
    const nextCursor = start + insertion.length;

    setContent(nextValue);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextCursor, nextCursor);
    });
  }, [isActiveInPip]);

  const handleToggleVoice = useCallback(() => {
    if (isActiveInPip) return;
    if (isVoiceListening) {
      stopVoice();
      return;
    }
    if (editorModeRef.current !== 'markdown') {
      setIsEditorOverlayOpen(false);
      setEditorMode('markdown');
    }
    startVoice();
  }, [isActiveInPip, isVoiceListening, startVoice, stopVoice]);

  const handleOpenPip = useCallback(() => {
    if (!canPopOutPip || !onOpenNotePip) return;
    stopVoice();
    if (timeoutRef.current) clearTimeout(timeoutRef.current);

    const hasMetaChanged =
      title !== originalRef.current.title ||
      url !== originalRef.current.url ||
      isPinned !== originalRef.current.is_pinned;
    if (hasMetaChanged) {
      void triggerSave({ title, url, is_pinned: isPinned });
    }

    const isBodyDirty = content !== originalRef.current.content;

    void onOpenNotePip({
      pieceId: note.id,
      targetType: 'note',
      title,
      initialBody: content,
      isDirty: isBodyDirty,
    }).then((opened) => {
      if (!opened) return;
      setIsFullscreen(false);
      setIsEditorOverlayOpen(false);
    });
  }, [
    canPopOutPip,
    onOpenNotePip,
    stopVoice,
    title,
    url,
    isPinned,
    content,
    note.id,
    triggerSave,
  ]);

  // キーボードショートカット: Ctrl/Cmd+E (WYSIWYG⇔Markdown), Ctrl/Cmd+S (保存), Esc (フルスクリーン解除)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isActiveInPip) return;

      if (e.key === 'Escape' && isFullscreen) {
        if (isEditorOverlayOpen || noteAssist.slashMenu.isOpen) return;
        e.preventDefault();
        setIsFullscreen(false);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        handleChangeEditorMode(
          editorModeRef.current === 'wysiwyg' ? 'markdown' : 'wysiwyg',
        );
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveNow();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isActiveInPip,
    isFullscreen,
    isEditorOverlayOpen,
    noteAssist.slashMenu.isOpen,
    handleChangeEditorMode,
    handleSaveNow,
  ]);

  const handleBack = () => {
    stopVoice();
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    const hasMetaChanged =
      title !== originalRef.current.title ||
      url !== originalRef.current.url ||
      isPinned !== originalRef.current.is_pinned;
    const hasContentChanged =
      !isActiveInPip && content !== originalRef.current.content;

    if (hasMetaChanged || hasContentChanged) {
      const payload: Partial<LocalNote> = {
        title,
        url,
        is_pinned: isPinned,
      };
      if (!isActiveInPip) {
        payload.content = content;
      }
      void triggerSave(payload);
    }
    onClose();
  };

  const handleDelete = async () => {
    stopVoice();
    const confirmed = await confirm(
      'ノートの削除',
      'このノートを削除しますか？この操作は取り消せません。',
      '削除する',
      'キャンセル',
    );
    if (!confirmed) return;

    if (isActiveInPip) {
      await onCloseNotePip?.();
    }

    onSyncStart?.();
    try {
      const res = await atlasFetch(`/notes/${note.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(`Failed to delete note (${res.status})`);
      addToast('ノートを削除しました', 'info');
      onClose();
    } catch (e) {
      addToast('削除に失敗しました', 'alert');
    } finally {
      onSyncEnd?.();
    }
  };

  const handlePromote = async (promoteType: 'Task' | 'Note') => {
    if (isActiveInPip) {
      addToast('PiP 編集を終了してから昇格してください', 'alert');
      return;
    }
    stopVoice();
    const confirmed = await confirm(
      'Notion へ昇格',
      <>
        Notion の [ {promoteType} ] として昇格させますか？
        <br />
        （本文は Notion ページ本文へ変換して保存され、昇格後にこのローカルノートは削除されます）
      </>,
      '昇格する',
      'キャンセル',
    );
    if (!confirmed) return;

    if (timeoutRef.current) clearTimeout(timeoutRef.current);

    onSyncStart?.();
    try {
      const payload = {
        title: title || 'Untitled Note',
        note: '',
        url: url || null,
        status: 'INBOX',
        type: promoteType,
        topics: ['Work'],
        fkw: [],
        source: 'NOTION',
      };

      const createRes = await atlasFetch('/pieces', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!createRes.ok) throw new Error('Promotion failed');

      const createdData = (await createRes.json()) as {
        piece?: { id?: string };
      };
      const createdPieceId = createdData.piece?.id;
      if (!createdPieceId) {
        throw new Error('Failed to retrieve promoted piece ID');
      }

      if (content.trim()) {
        await appendPieceMarkdownBlocks(createdPieceId, content);
      }

      const deleteRes = await atlasFetch(`/notes/${note.id}`, {
        method: 'DELETE',
      });
      if (!deleteRes.ok) throw new Error('Failed to delete original note');

      addToast(`Notionへ昇格しました (${promoteType})`, 'info');
      onClose();
    } catch (e) {
      console.error('Note promotion failed:', e);
      addToast('昇格に失敗しました（ローカルノートは保持されています）', 'alert');
    } finally {
      onSyncEnd?.();
    }
  };

  const renderModeAndWindowControls = (mode: 'normal' | 'fullscreen') => (
    <div className="flex items-center gap-1 shrink-0">
      {/* WYSIWYG / Markdown 切替（専用アイコンをエディタ側ツールバーへ分離し位置を固定） */}
      <div className="flex items-center bg-surface-subtle p-0.5 rounded-xl border border-line">
        <button
          type="button"
          onClick={() => handleChangeEditorMode('wysiwyg')}
          disabled={isFormatting || isActiveInPip}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-60 ${
            editorMode === 'wysiwyg'
              ? 'bg-neon/20 text-neon'
              : 'text-fg-muted hover:text-fg-secondary'
          }`}
          title="WYSIWYG 編集モード (Ctrl+E)"
        >
          <PenLine className="w-3 h-3" />
          <span
            className={
              mode === 'fullscreen'
                ? 'hidden min-[420px]:inline'
                : 'hidden sm:inline'
            }
          >
            WYSIWYG
          </span>
        </button>
        <button
          type="button"
          onClick={() => handleChangeEditorMode('markdown')}
          disabled={isFormatting || isActiveInPip}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-60 ${
            editorMode === 'markdown'
              ? 'bg-surface-strong text-fg'
              : 'text-fg-muted hover:text-fg-secondary'
          }`}
          title="Markdown ソース編集モード (Ctrl+E)"
        >
          <Code2 className="w-3 h-3" />
          <span
            className={
              mode === 'fullscreen'
                ? 'hidden min-[420px]:inline'
                : 'hidden sm:inline'
            }
          >
            Markdown
          </span>
        </button>
      </div>

      {canPopOutPip && (
        <button
          type="button"
          onClick={handleOpenPip}
          disabled={isFormatting}
          className="p-1.5 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-lg transition-colors disabled:opacity-40"
          title="最前面ミニウィンドウ (PiP) で開く"
          aria-label="最前面ミニウィンドウで開く"
        >
          <PictureInPicture2 className="w-3.5 h-3.5" />
        </button>
      )}

      {mode === 'normal' && !isActiveInPip && (
        <button
          type="button"
          onClick={() => setIsFullscreen(true)}
          className="p-1.5 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-lg transition-colors"
          title="ノートをフルウィンドウ表示"
          aria-label="ノートをフルウィンドウ表示"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  const renderEditorBody = (variant: 'card' | 'fullscreen') => {
    const isFull = variant === 'fullscreen';

    if (isActiveInPip) {
      return (
        <div className="flex flex-1 min-h-[280px] flex-col items-center justify-center gap-4 rounded-2xl border border-neon/25 bg-inset px-6 py-10 text-center">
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
              onClick={() => void onReturnFromNotePip?.()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-neon px-3.5 py-2 text-xs font-bold text-on-accent shadow-accent-sm hover:brightness-110 transition-all"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>ここへ戻して編集する</span>
            </button>
            <button
              type="button"
              onClick={() => onFocusNotePip?.()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface-subtle px-3.5 py-2 text-xs font-semibold text-fg-secondary hover:bg-surface-hover hover:text-fg transition-colors"
            >
              <PictureInPicture2 className="h-3.5 w-3.5" />
              <span>小窓にフォーカス</span>
            </button>
          </div>
        </div>
      );
    }

    if (editorMode === 'wysiwyg') {
      return (
        <div className="flex flex-1 flex-col min-h-0">
          <WysiwygEditor
            initialMarkdown={content}
            contentKey={contentSyncKey}
            onChangeMarkdown={setContent}
            pieceId={null}
            placeholder="Start typing...（/ でコマンド・# 見出し・- [ ] チェックリスト・画像貼付対応）"
            disabled={isFormatting}
            variant={variant}
            onToast={addToast}
            onOverlayOpenChange={setIsEditorOverlayOpen}
          />
        </div>
      );
    }

    return (
      <div
        className={`relative flex min-h-0 flex-1 flex-col overflow-hidden transition-colors ${
          isFull
            ? isImageDragOver
              ? 'bg-neon/5 ring-1 ring-inset ring-neon'
              : 'bg-canvas'
            : `rounded-2xl border bg-inset ${
                isImageDragOver ? 'border-neon bg-neon/5' : 'border-line'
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
              ref={imageFileInputRef}
              type="file"
              accept={ALLOWED_MEDIA_ACCEPT}
              multiple
              onChange={handleImageFileChange}
              className="hidden"
              aria-hidden="true"
            />
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleInsertChecklist}
              disabled={isFormatting}
              title="チェックリスト行を挿入 (- [ ])"
              aria-label="チェックリスト行を挿入"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors disabled:pointer-events-none disabled:opacity-35"
            >
              <ListTodo className="h-4 w-4" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={openImagePicker}
              disabled={isFormatting || isUploadingImage}
              title="画像をアップロードして挿入（貼り付け・D&D対応 / 最大10MB）"
              aria-label="ノートに画像を挿入"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors disabled:pointer-events-none disabled:opacity-35"
            >
              {isUploadingImage ? (
                <Loader2 className="h-4 w-4 animate-spin text-neon" />
              ) : (
                <ImagePlus className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => void handleFormatMarkdown()}
              disabled={isFormatting || isUploadingImage || !content.trim()}
              title="Markdown を整形 (Prettier)"
              aria-label="Markdown を整形"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors disabled:pointer-events-none disabled:opacity-35"
            >
              <Sparkles
                className={`h-4 w-4 ${isFormatting ? 'animate-pulse text-neon' : ''}`}
              />
            </button>

            <span
              aria-hidden="true"
              className="mx-1 h-4 w-px shrink-0 bg-line"
            />

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleToggleVoice}
              aria-pressed={isVoiceListening}
              aria-label={isVoiceListening ? '音声入力を停止' : '音声入力を開始'}
              title={
                isVoiceListening
                  ? '音声入力を停止'
                  : isVoiceSupported
                    ? '音声入力を開始'
                    : 'お使いのブラウザでは音声認識が利用できません'
              }
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                isVoiceListening
                  ? 'border-red-500/40 bg-red-500/20 text-status-danger animate-pulse'
                  : isVoiceSupported
                    ? 'border-transparent text-fg-muted hover:bg-surface-hover hover:text-fg'
                    : 'border-transparent text-fg-faint hover:bg-surface-hover hover:text-fg-muted opacity-60'
              }`}
            >
              {isVoiceListening ? (
                <MicOff className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {isVoiceListening && (
          <div className="flex items-center justify-between gap-2 border-b border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2 w-2 rounded-full bg-red-500 animate-ping shrink-0" />
              <span className="font-bold text-status-danger shrink-0">
                音声入力中
              </span>
              <span className="text-fg-muted truncate">
                {interimTranscript || '話しかけてください...'}
              </span>
            </div>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={stopVoice}
              className="shrink-0 px-2 py-0.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-status-danger font-bold transition-colors"
            >
              停止
            </button>
          </div>
        )}

        <div className="relative flex flex-1 flex-col min-h-0">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={noteAssist.handleChange}
            onKeyDown={noteAssist.handleKeyDown}
            onSelect={noteAssist.handleSelect}
            onBlur={noteAssist.handleBlur}
            onCompositionStart={noteAssist.handleCompositionStart}
            onCompositionEnd={noteAssist.handleCompositionEnd}
            onPaste={(e) => {
              handleImagePaste(e);
              noteAssist.handlePaste(e);
            }}
            onDragOver={handleImageDragOver}
            onDragLeave={handleImageDragLeave}
            onDrop={handleImageDrop}
            placeholder="Markdown でノートを記入...（行頭 / コマンド・Tab インデント・Ctrl+B/K・画像貼付対応）"
            className="w-full flex-1 resize-none bg-transparent p-4 font-mono text-sm leading-relaxed text-fg placeholder:text-fg-faint focus:outline-none noir-scrollbar"
          />
          <SlashCommandMenu
            menu={noteAssist.slashMenu}
            onSelect={noteAssist.selectSlashItem}
            onHover={noteAssist.setActiveSlashIndex}
          />
        </div>

        {isUploadingImage && (
          <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1.5 rounded-lg border border-neon/30 bg-canvas/90 px-2.5 py-1 text-[11px] font-medium text-neon backdrop-blur-sm">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>画像をアップロード中...</span>
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // Full-Window Note Mode (Zen / Compact Window Friendly)
  // ============================================================================
  if (isFullscreen && !isActiveInPip) {
    return (
      <div
        ref={fullscreenRef}
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Untitled Note'}
        tabIndex={-1}
        data-disable-view-shortcuts="true"
        className="fixed inset-0 z-50 flex flex-col bg-canvas text-fg focus:outline-none"
      >
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line bg-surface-elevated px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-neon" />
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note Title"
              aria-label="ノートタイトル"
              className="min-w-0 flex-1 bg-transparent border-none text-xs sm:text-sm font-bold text-fg focus:outline-none placeholder:text-fg-faint truncate"
            />
            <span className="hidden md:inline font-mono text-[11px] text-fg-subtle shrink-0">
              {content.length.toLocaleString()} chars
            </span>
            {checklistStats && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-md border border-line bg-inset px-1.5 py-0.5 font-mono text-[11px] text-fg-muted shrink-0">
                <CheckSquare className="h-3 w-3 text-neon" />
                {checklistStats.checked}/{checklistStats.total}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {renderModeAndWindowControls('fullscreen')}

            <button
              type="button"
              onClick={() => void handleSaveNow()}
              disabled={isSaving}
              title="今すぐ保存 (Ctrl+S)"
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
              onClick={() => setIsFullscreen(false)}
              className="p-1.5 text-fg-muted hover:text-fg bg-surface-subtle hover:bg-surface-hover rounded-lg transition-colors shrink-0"
              title="ノート画面へ戻る (Esc)"
              aria-label="ノート画面へ戻る"
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
          {renderEditorBody('fullscreen')}
        </main>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-canvas animate-slide-in-right relative">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-line-subtle bg-surface-faint shrink-0 gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={handleBack}
            title="ノート一覧へ戻る"
            aria-label="ノート一覧へ戻る"
            className="p-1.5 -ml-1 text-fg-muted hover:text-fg hover:bg-surface-subtle rounded-xl transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note Title"
            aria-label="ノートタイトル"
            className="min-w-0 flex-1 bg-transparent border-none text-base sm:text-lg font-bold text-fg focus:outline-none placeholder:text-fg-faint truncate"
          />

          {checklistStats && (
            <span
              className={`hidden md:inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-bold ${
                checklistStats.checked === checklistStats.total
                  ? 'border-emerald-500/20 bg-emerald-500/10 text-status-success'
                  : 'border-neon/30 bg-neon/10 text-neon'
              }`}
              title="チェックリスト進捗"
            >
              <CheckSquare className="h-3 w-3" />
              {checklistStats.checked}/{checklistStats.total}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {renderModeAndWindowControls('normal')}

          <div className="w-px h-4 bg-surface-hover mx-1 shrink-0" />

          <button
            type="button"
            onClick={() => setIsPinned(!isPinned)}
            className={`p-1.5 rounded-lg transition-colors shrink-0 ${isPinned ? 'text-status-warning bg-amber-500/10' : 'text-fg-muted hover:text-fg hover:bg-surface-subtle'}`}
            title="ピン留め"
            aria-label="ピン留め"
          >
            <Pin className="w-4 h-4" />
          </button>

          <div className="group relative shrink-0">
            <button
              type="button"
              disabled={isActiveInPip}
              title={
                isActiveInPip
                  ? 'PiP 編集を終了してから昇格してください'
                  : 'Notion へ昇格'
              }
              aria-label="Notion へ昇格"
              className="p-1.5 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-lg transition-colors flex items-center gap-1 disabled:opacity-40 disabled:pointer-events-none"
            >
              <SquareArrowUp className="w-4 h-4" />
              <span className="text-xs font-bold uppercase tracking-wider hidden lg:inline">
                Promote
              </span>
            </button>
            {!isActiveInPip && (
              <div className="absolute right-0 top-full mt-1 w-48 noir-subglass rounded-xl shadow-2xl opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 py-1.5 border border-line">
                <button
                  onClick={() => handlePromote('Task')}
                  className="w-full text-left px-4 py-2.5 text-sm text-fg-secondary hover:text-fg hover:bg-surface-hover transition-colors"
                >
                  Task に昇格
                </button>
                <button
                  onClick={() => handlePromote('Note')}
                  className="w-full text-left px-4 py-2.5 text-sm text-fg-secondary hover:text-fg hover:bg-surface-hover transition-colors"
                >
                  Note に昇格
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDelete}
            className="p-1.5 text-fg-muted hover:text-status-danger hover:bg-surface-subtle rounded-lg transition-colors shrink-0"
            title="削除"
            aria-label="削除"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col gap-2.5 min-h-0 overflow-hidden px-3 sm:px-6 py-3 relative">
        <div className="flex flex-1 flex-col min-h-0 z-10">
          {renderEditorBody('card')}
        </div>

        <div className="flex items-center gap-2.5 bg-surface-subtle border border-line-subtle rounded-xl px-2.5 py-1.5 focus-within:border-line-strong transition-colors shrink-0 z-10">
          <LinkIcon className="w-4 h-4 text-fg-subtle shrink-0 ml-1" />
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="URL (optional)"
            className="flex-1 bg-transparent border-none text-sm text-fg-secondary focus:outline-none placeholder:text-fg-faint"
          />
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 text-fg-muted hover:text-fg hover:bg-surface-hover rounded-lg transition-colors shrink-0"
              title="リンクを開く"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
