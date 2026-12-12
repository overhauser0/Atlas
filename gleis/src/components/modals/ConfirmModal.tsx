// gleis/src/components/modals/ConfirmModal.tsx

'use client';
import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmModal({
  isOpen,
  title,
  message,
  confirmText = 'Yes',
  cancelText = 'Cancel',
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onConfirm();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onCancel();
      }
    };

    // capture: true を指定することで、DOMツリーの「下から上」ではなく「上から下」へ降りてくる
    // イベントを最速でキャッチし、背面モーダルより先に処理を奪い取ります
    window.addEventListener('keydown', handleKeyDown, { capture: true });

    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [isOpen, onConfirm, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gleis-confirm-modal-title"
      className="fixed inset-0 z-100 flex items-center justify-center p-4 bg-backdrop backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div className="noir-glass w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl border border-line animate-in zoom-in-95 duration-200">
        <div className="p-5 flex flex-col gap-4">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-violet-500/20 text-status-violet rounded-full shrink-0">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="flex-1 pt-1">
              <h3
                id="gleis-confirm-modal-title"
                className="text-base font-bold text-fg mb-2"
              >
                {title}
              </h3>
              <div className="text-sm text-fg-muted leading-relaxed">
                {message}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 mt-4">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-sm font-bold text-fg-muted hover:text-fg bg-surface-subtle hover:bg-surface-hover rounded-xl transition-colors"
            >
              {cancelText}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="px-5 py-2 text-sm font-bold text-white bg-violet-600 hover:bg-violet-500 rounded-xl shadow-[0_0_15px_rgba(139,92,246,0.4)] transition-all"
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
