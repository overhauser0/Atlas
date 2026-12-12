'use client';

import React, { useRef, useState } from 'react';
import { ArrowUpRight, Loader2, PenLine, Plus } from 'lucide-react';
import type { LocalNote } from '@/types';
import {
  buildQuickNotePayload,
  type QuickNotePayload,
} from '@/utils/dashboard';
import Card from '@/components/ui/Card';

interface DashboardQuickNoteCardProps {
  notesCount: number;
  onCreateQuickNote: (payload: QuickNotePayload) => Promise<LocalNote | null>;
  onNavigateToNotes: () => void;
}

export default function DashboardQuickNoteCard({
  notesCount,
  onCreateQuickNote,
  onNavigateToNotes,
}: DashboardQuickNoteCardProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const contentRef = useRef<HTMLTextAreaElement | null>(null);

  const payload = buildQuickNotePayload(title, content);
  const canSubmit = payload !== null && !isSaving;

  const submitQuickNote = async () => {
    const nextPayload = buildQuickNotePayload(title, content);
    if (!nextPayload || isSaving) return;

    setIsSaving(true);
    try {
      const created = await onCreateQuickNote(nextPayload);
      if (created) {
        setTitle('');
        setContent('');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void submitQuickNote();
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;

    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void submitQuickNote();
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      contentRef.current?.focus();
    }
  };

  const handleContentKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;

    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void submitQuickNote();
    }
  };

  return (
    <Card
      size="lg"
      className="md:col-span-12 lg:col-span-4 flex flex-col gap-3 min-h-[240px] max-h-[320px]"
    >
      <div className="flex items-center justify-between gap-2 shrink-0">
        <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-fg-secondary flex items-center gap-2">
          <PenLine className="h-4 w-4 text-neon" />
          Quick Note
        </h3>
        <button
          type="button"
          onClick={onNavigateToNotes}
          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-subtle px-2 py-1 text-[11px] font-medium text-fg-secondary transition-colors hover:border-neon/40 hover:text-neon"
        >
          <span>Notes</span>
          {notesCount > 0 && (
            <span className="font-mono text-[10px] text-fg-muted">
              {notesCount}
            </span>
          )}
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex-1 min-h-0 flex flex-col gap-2.5"
      >
        <div className="flex-1 min-h-0 flex flex-col rounded-xl border border-line-subtle bg-inset-subtle transition-colors focus-within:border-neon/40 overflow-hidden">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={handleTitleKeyDown}
            disabled={isSaving}
            placeholder="タイトル（省略時は本文1行目）"
            aria-label="クイックノートのタイトル"
            className="w-full shrink-0 border-b border-line-subtle bg-transparent px-3 py-2 text-xs font-semibold text-fg placeholder:font-normal placeholder:text-fg-faint focus:outline-none disabled:opacity-60"
          />
          <textarea
            ref={contentRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={handleContentKeyDown}
            disabled={isSaving}
            placeholder="思いついたことをすぐメモ..."
            aria-label="クイックノートの本文"
            className="noir-scrollbar w-full flex-1 min-h-[72px] resize-none bg-transparent px-3 py-2 text-xs leading-relaxed text-fg-secondary placeholder:text-fg-faint focus:outline-none disabled:opacity-60"
          />
        </div>

        <div className="flex items-center justify-between gap-2 shrink-0">
          <span className="font-mono text-[10px] text-fg-faint">
            ⌘ / Ctrl + Enter
          </span>
          <button
            type="submit"
            disabled={!canSubmit}
            className="inline-flex items-center gap-1.5 rounded-xl bg-neon px-3 py-1.5 text-xs font-semibold text-on-accent shadow-accent-sm transition-all hover:brightness-110 active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
          >
            {isSaving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            <span>{isSaving ? '保存中...' : 'ノート作成'}</span>
          </button>
        </div>
      </form>
    </Card>
  );
}
