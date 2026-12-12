'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { X } from 'lucide-react';

interface EditReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string; // 編集対象の名前（例：Business Goal）
  subtitle?: string; // 対象期間などの補助表示（例：2026-05 / W18）
  initialValue: string; // 編集前のテキスト
  onSave: (val: string) => Promise<void>;
}

export default function EditReviewModal({
  isOpen,
  onClose,
  title,
  subtitle,
  initialValue,
  onSave,
}: EditReviewModalProps) {
  const [value, setValue] = useState(initialValue);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setValue(initialValue);
    setErrorMessage(null);

    const frame = requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (textarea) {
        textarea.focus();
        const len = textarea.value.length;
        textarea.setSelectionRange(len, len);
      }
    });

    return () => cancelAnimationFrame(frame);
  }, [isOpen, initialValue]);

  const handleSave = useCallback(async () => {
    if (isSaving) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await onSave(value);
      onClose();
    } catch (error) {
      console.error('Failed to save review:', error);
      setErrorMessage('保存に失敗しました。もう一度お試しください。');
    } finally {
      setIsSaving(false);
    }
  }, [isSaving, onClose, onSave, value]);

  // Escキー / Cmd(Ctrl)+Enter 対応
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        void handleSave();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose, handleSave]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-backdrop backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="w-full max-w-xl noir-glass rounded-2xl p-6 border border-line shadow-2xl flex flex-col gap-4">
        <div className="flex justify-between items-start gap-4">
          <div className="space-y-0.5">
            <h2 className="text-lg font-bold text-fg uppercase tracking-widest">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-fg-muted font-mono">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Close modal"
            className="text-fg-muted hover:text-fg disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <textarea
          ref={textareaRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={isSaving}
          className="w-full h-52 bg-inset border border-line rounded-xl p-4 text-fg text-sm leading-relaxed focus:border-neon focus:outline-none resize-y noir-scrollbar disabled:opacity-50"
          placeholder="振り返りや目標を入力..."
        />

        {errorMessage && (
          <p className="text-xs text-status-danger">{errorMessage}</p>
        )}

        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] text-fg-subtle hidden sm:inline">
            ⌘ / Ctrl + Enter で保存
          </span>
          <div className="flex items-center gap-2 ml-auto w-full sm:w-auto">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-line text-fg-secondary text-sm font-medium hover:bg-surface-subtle disabled:opacity-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSave()}
              className="flex-1 sm:flex-initial px-6 bg-neon text-on-accent font-bold py-2.5 rounded-xl text-sm disabled:opacity-50 transition-all active:scale-[0.98]"
            >
              {isSaving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
