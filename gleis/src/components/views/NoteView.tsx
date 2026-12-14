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
  Eye,
  ListTodo,
  CheckSquare,
  Sparkles,
  Mic,
  MicOff,
} from 'lucide-react';
import type { LocalNote } from '@/types';
import { atlasFetch } from '@atlas/shared/api';
import { getChecklistStats } from '@atlas/shared/markdown';
import { useMarkdownAssist } from '@atlas/shared/hooks/useMarkdownAssist';
import { appendPieceMarkdownBlocks } from '@atlas/shared/notion';
import { useMarkdownEditor } from '@/hooks/useMarkdownEditor';
import { useVoiceDictation } from '@/hooks/useVoiceDictation';
import { useToast } from '@/components/ui/Toast';
import { IconButton } from '@/components/ui/IconButton';
import FAB from '@/components/ui/FAB';
import SearchBar from '@/components/ui/SearchBar';
import MarkdownPreview from '@/components/ui/MarkdownPreview';
import SlashCommandMenu from '@/components/ui/SlashCommandMenu';

// ==========================================
// 1. Types
// ==========================================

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
      setActiveNote(selectedNote);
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
// 3. Editor Sub-Component (フルスクリーンエディタ)
// ==========================================
function EditorView({
  note,
  onClose,
  addToast,
  confirm,
  onSyncStart,
  onSyncEnd,
}: {
  note: LocalNote;
  onClose: () => void;
  addToast: (msg: string, type?: 'info' | 'alert') => void;
  confirm: NoteViewProps['confirm'];
  onSyncStart?: () => void;
  onSyncEnd?: () => void;
}) {
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [url, setUrl] = useState(note.url);
  const [isPinned, setIsPinned] = useState(note.is_pinned);

  const checklistStats = useMemo(() => getChecklistStats(content), [content]);

  const originalRef = useRef({
    title: note.title,
    content: note.content,
    url: note.url,
    is_pinned: note.is_pinned,
  });
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const triggerSave = useCallback(
    async (dataToSave: Partial<LocalNote>) => {
      try {
        await atlasFetch(`/notes/${note.id}`, {
          method: 'PATCH',
          body: JSON.stringify(dataToSave),
        });
        originalRef.current = { ...originalRef.current, ...dataToSave };
      } catch (e) {
        console.error('Auto-save failed:', e);
      }
    },
    [note.id],
  );

  useEffect(() => {
    const hasChanged =
      title !== originalRef.current.title ||
      content !== originalRef.current.content ||
      url !== originalRef.current.url ||
      isPinned !== originalRef.current.is_pinned;

    if (!hasChanged) return;

    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      triggerSave({ title, content, url, is_pinned: isPinned });
    }, 1000);

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [title, content, url, isPinned, triggerSave]);

  const {
    editorMode,
    setEditorMode,
    isFormatting,
    textareaRef,
    handleFormatMarkdown,
    handleSwitchToPreview,
    handleToggleChecklist,
    handleInsertChecklist,
  } = useMarkdownEditor({
    value: content,
    onChange: setContent,
    onChangeFromSnapshot: (snapshot, formatted) =>
      setContent((prev) => (prev === snapshot ? formatted : prev)),
    onToggleChecklistAfter: (nextContent) => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      void triggerSave({
        title,
        content: nextContent,
        url,
        is_pinned: isPinned,
      });
    },
    initialMode: () => (getChecklistStats(note.content) ? 'preview' : 'edit'),
    enableShortcut: true,
    addToast,
  });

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
    disabled: isFormatting || editorMode !== 'edit',
  });

  const handleToggleVoice = () => {
    if (isVoiceListening) {
      stopVoice();
      return;
    }
    if (editorMode !== 'edit') {
      setEditorMode('edit');
    }
    startVoice();
  };

  const handleBack = () => {
    stopVoice();
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    const hasChanged =
      title !== originalRef.current.title ||
      content !== originalRef.current.content ||
      url !== originalRef.current.url ||
      isPinned !== originalRef.current.is_pinned;

    if (hasChanged) {
      triggerSave({ title, content, url, is_pinned: isPinned });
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

  return (
    <div className="flex flex-col h-full bg-canvas animate-slide-in-right relative">
      <div className="flex items-center justify-between p-3 border-b border-line-subtle bg-surface-faint shrink-0 gap-2">
        <button
          onClick={handleBack}
          className="p-2 -ml-2 text-fg-muted hover:text-fg hover:bg-surface-subtle rounded-xl transition-colors flex items-center gap-2"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="text-sm font-medium hidden sm:inline">Back</span>
        </button>

        <div className="flex items-center gap-1">
          {/* Edit / Preview 切替 */}
          <div className="flex items-center bg-surface-subtle p-0.5 rounded-xl border border-line mr-1">
            <button
              type="button"
              onClick={() => setEditorMode('edit')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                editorMode === 'edit'
                  ? 'bg-surface-strong text-fg'
                  : 'text-fg-muted hover:text-fg-secondary'
              }`}
              title="編集モード"
            >
              <PenLine className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Edit</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopVoice();
                void handleSwitchToPreview();
              }}
              disabled={isFormatting}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors disabled:opacity-60 ${
                editorMode === 'preview'
                  ? 'bg-neon/20 text-neon'
                  : 'text-fg-muted hover:text-fg-secondary'
              }`}
              title="Markdown プレビュー（切替時に整形・チェックリスト操作可）"
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Preview</span>
            </button>
          </div>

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
            className={`p-2 rounded-xl transition-colors flex items-center gap-1.5 ${
              isVoiceListening
                ? 'bg-red-500/20 text-status-danger border border-red-500/40 animate-pulse'
                : isVoiceSupported
                  ? 'text-fg-muted hover:text-neon hover:bg-surface-subtle'
                  : 'text-fg-faint hover:text-fg-muted hover:bg-surface-subtle opacity-60'
            }`}
          >
            {isVoiceListening ? (
              <MicOff className="w-4 h-4" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>

          {editorMode === 'edit' && (
            <>
              <button
                type="button"
                onClick={handleInsertChecklist}
                className="p-2 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-xl transition-colors"
                title="チェックリスト行を挿入 (- [ ])"
              >
                <ListTodo className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void handleFormatMarkdown()}
                disabled={isFormatting || !content.trim()}
                className="p-2 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-xl transition-colors disabled:opacity-40 disabled:pointer-events-none"
                title="Markdown を整形 (Prettier)"
                aria-label="Markdown を整形"
              >
                <Sparkles
                  className={`w-4 h-4 ${isFormatting ? 'animate-pulse text-neon' : ''}`}
                />
              </button>
            </>
          )}

          <button
            onClick={() => setIsPinned(!isPinned)}
            className={`p-2 rounded-xl transition-colors ${isPinned ? 'text-status-warning bg-amber-500/10' : 'text-fg-muted hover:text-fg hover:bg-surface-subtle'}`}
            title="ピン留め"
          >
            <Pin className="w-4 h-4" />
          </button>

          <div className="w-px h-4 bg-surface-hover mx-1" />

          <div className="group relative">
            <button className="p-2 text-fg-muted hover:text-neon hover:bg-surface-subtle rounded-xl transition-colors flex items-center gap-1">
              <SquareArrowUp className="w-4 h-4" />
              <span className="text-xs font-bold uppercase tracking-wider hidden sm:inline">
                Promote
              </span>
            </button>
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
          </div>

          <button
            onClick={handleDelete}
            className="p-2 text-fg-muted hover:text-status-danger hover:bg-surface-subtle rounded-xl transition-colors ml-1"
            title="削除"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 flex flex-col gap-2 overflow-y-auto noir-scrollbar px-4 sm:px-8 relative">
        <div className="flex items-center justify-between gap-3 mt-4 z-10">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note Title"
            className="w-full bg-transparent border-none text-2xl font-bold text-fg focus:outline-none placeholder:text-fg-faint"
          />
          {checklistStats && (
            <span
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold ${
                checklistStats.checked === checklistStats.total
                  ? 'border-emerald-500/20 bg-emerald-500/10 text-status-success'
                  : 'border-neon/30 bg-neon/10 text-neon'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              {checklistStats.checked}/{checklistStats.total}
            </span>
          )}
        </div>

        {isVoiceListening && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs z-10">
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

        {editorMode === 'edit' ? (
          <div className="relative flex flex-1 flex-col min-h-0">
            {/* CSSグラデーションで「ノートの罫線」を描画する */}
            <textarea
              ref={textareaRef}
              value={content}
              onChange={noteAssist.handleChange}
              onKeyDown={noteAssist.handleKeyDown}
              onPaste={noteAssist.handlePaste}
              onSelect={noteAssist.handleSelect}
              onBlur={noteAssist.handleBlur}
              onCompositionStart={noteAssist.handleCompositionStart}
              onCompositionEnd={noteAssist.handleCompositionEnd}
              placeholder="Start typing...（行頭 / コマンド・Tab インデント・Ctrl+B/K 対応）"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(transparent, transparent 25px, var(--theme-border-subtle) 25px, transparent 26px)',
                lineHeight: '26px',
                backgroundAttachment: 'local',
              }}
              className="noir-scrollbar w-full flex-1 bg-transparent border-t border-line text-fg-secondary text-base focus:outline-none placeholder:text-fg-faint resize-none z-10 pt-0.5"
            />
            <SlashCommandMenu
              menu={noteAssist.slashMenu}
              onSelect={noteAssist.selectSlashItem}
              onHover={noteAssist.setActiveSlashIndex}
            />
          </div>
        ) : (
          <div className="noir-scrollbar w-full flex-1 overflow-y-auto border-t border-line pt-3 z-10">
            <MarkdownPreview
              content={content}
              onToggleChecklist={handleToggleChecklist}
            />
          </div>
        )}

        <div className="flex items-center gap-3 bg-surface-subtle border border-line-subtle rounded-xl p-2 focus-within:border-line-strong transition-colors z-10">
          <LinkIcon className="w-4 h-4 text-fg-subtle shrink-0 ml-2" />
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
