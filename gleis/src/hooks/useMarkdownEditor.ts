'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toggleChecklistLine } from '@atlas/shared/markdown';
import { formatMarkdown } from '@/utils/formatMarkdown';
import { triggerHaptics } from '@/lib/haptics';

export type MarkdownEditorMode = 'edit' | 'preview';

interface UseMarkdownEditorOptions {
  value: string;
  onChange: (nextValue: string) => void;
  onChangeFromSnapshot?: (snapshot: string, nextValue: string) => void;
  onToggleChecklistAfter?: (nextValue: string) => void;
  initialMode?: MarkdownEditorMode | (() => MarkdownEditorMode);
  enableShortcut?: boolean;
  addToast: (message: string, type?: 'info' | 'alert') => void;
}

export function useMarkdownEditor({
  value,
  onChange,
  onChangeFromSnapshot,
  onToggleChecklistAfter,
  initialMode = 'edit',
  enableShortcut = false,
  addToast,
}: UseMarkdownEditorOptions) {
  const [editorMode, setEditorMode] = useState<MarkdownEditorMode>(initialMode);
  const [isFormatting, setIsFormatting] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isFormattingRef = useRef(false);
  const isMountedRef = useRef(true);
  const valueRef = useRef(value);
  const editorModeRef = useRef(editorMode);
  const onChangeRef = useRef(onChange);
  const onChangeFromSnapshotRef = useRef(onChangeFromSnapshot);
  const onToggleChecklistAfterRef = useRef(onToggleChecklistAfter);

  valueRef.current = value;
  editorModeRef.current = editorMode;
  onChangeRef.current = onChange;
  onChangeFromSnapshotRef.current = onChangeFromSnapshot;
  onToggleChecklistAfterRef.current = onToggleChecklistAfter;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const applyFormatted = useCallback((snapshot: string, formatted: string) => {
    if (onChangeFromSnapshotRef.current) {
      onChangeFromSnapshotRef.current(snapshot, formatted);
    } else if (valueRef.current === snapshot) {
      onChangeRef.current(formatted);
    }
  }, []);

  const handleFormatMarkdown = useCallback(async () => {
    if (isFormattingRef.current) return;
    const snapshot = valueRef.current;
    if (!snapshot.trim()) return;

    isFormattingRef.current = true;
    setIsFormatting(true);
    try {
      const el = textareaRef.current;
      const cursorOffset = el?.selectionStart ?? undefined;
      const result = await formatMarkdown(snapshot, { cursorOffset });

      if (!isMountedRef.current) return;

      if (result.changed) {
        if (valueRef.current !== snapshot) return;
        applyFormatted(snapshot, result.formatted);
        triggerHaptics(8);
        addToast('Markdown を整形しました', 'info');

        if (el && typeof result.cursorOffset === 'number') {
          const nextCursor = result.cursorOffset;
          requestAnimationFrame(() => {
            if (isMountedRef.current && editorModeRef.current === 'edit') {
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
  }, [addToast, applyFormatted]);

  const handleSwitchToPreview = useCallback(async () => {
    if (editorModeRef.current === 'preview' || isFormattingRef.current) return;

    const snapshot = valueRef.current;
    if (!snapshot.trim()) {
      setEditorMode('preview');
      return;
    }

    isFormattingRef.current = true;
    setIsFormatting(true);
    try {
      const result = await formatMarkdown(snapshot);
      if (!isMountedRef.current) return;
      if (result.changed) {
        applyFormatted(snapshot, result.formatted);
      }
    } catch (error) {
      console.error('Markdown auto-format on preview failed:', error);
    } finally {
      isFormattingRef.current = false;
      if (isMountedRef.current) {
        setIsFormatting(false);
        setEditorMode('preview');
      }
    }
  }, [applyFormatted]);

  useEffect(() => {
    if (!enableShortcut) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        if (editorModeRef.current === 'edit') {
          void handleSwitchToPreview();
        } else {
          setEditorMode('edit');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enableShortcut, handleSwitchToPreview]);

  const handleToggleChecklist = useCallback((lineIndex: number) => {
    const prev = valueRef.current;
    const next = toggleChecklistLine(prev, lineIndex);
    if (next === prev) return;
    onChangeRef.current(next);
    onToggleChecklistAfterRef.current?.(next);
  }, []);

  const handleInsertChecklist = useCallback(() => {
    const el = textareaRef.current;
    const current = valueRef.current;
    if (!el) {
      onChangeRef.current(current ? `${current.trimEnd()}\n- [ ] ` : '- [ ] ');
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const prefix =
      start > 0 && current[start - 1] !== '\n' ? '\n- [ ] ' : '- [ ] ';
    const next = `${current.slice(0, start)}${prefix}${current.slice(end)}`;
    onChangeRef.current(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + prefix.length;
      el.setSelectionRange(cursor, cursor);
    });
  }, []);

  const resetEditor = useCallback((mode: MarkdownEditorMode = 'edit') => {
    isFormattingRef.current = false;
    setIsFormatting(false);
    setEditorMode(mode);
  }, []);

  return {
    editorMode,
    setEditorMode,
    isFormatting,
    textareaRef,
    handleFormatMarkdown,
    handleSwitchToPreview,
    handleToggleChecklist,
    handleInsertChecklist,
    resetEditor,
  };
}
