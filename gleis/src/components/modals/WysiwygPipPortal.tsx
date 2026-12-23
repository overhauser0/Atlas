'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  FileText,
  Loader2,
  Maximize2,
  Save,
} from 'lucide-react';
import WysiwygEditor from '@/components/ui/WysiwygEditor';
import type {
  PipSaveStatus,
  PipTargetType,
} from '@/hooks/useWysiwygPipSession';

interface PipInlineNotice {
  message: string;
  type: 'info' | 'alert';
}

interface WysiwygPipPortalProps {
  pipWindow: Window | null;
  portalContainer: HTMLElement | null;
  pieceId: string | null;
  targetType?: PipTargetType;
  title: string;
  body: string;
  contentKey: string;
  saveStatus: PipSaveStatus;
  saveError: string;
  onChangeBody: (nextBody: string) => void;
  onSaveNow: () => Promise<boolean>;
  onReturnToDetail: () => Promise<void>;
  onNotifyParent?: (message: string, type?: 'info' | 'alert') => void;
}

export default function WysiwygPipPortal({
  pipWindow,
  portalContainer,
  pieceId,
  targetType = 'piece',
  title,
  body,
  contentKey,
  saveStatus,
  saveError,
  onChangeBody,
  onSaveNow,
  onReturnToDetail,
  onNotifyParent,
}: WysiwygPipPortalProps) {
  const [notice, setNotice] = useState<PipInlineNotice | null>(null);

  const handleToast = useCallback(
    (message: string, type: 'info' | 'alert' = 'info') => {
      setNotice({ message, type });
      onNotifyParent?.(message, type);
    },
    [onNotifyParent],
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2800);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!pipWindow || pipWindow.closed) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().includes('MAC');
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;
      if (cmdOrCtrl && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void onSaveNow().then((ok) => {
          if (ok) {
            setNotice({ message: '保存しました', type: 'info' });
          }
        });
      }
    };

    pipWindow.addEventListener('keydown', handleKeyDown);
    return () => pipWindow.removeEventListener('keydown', handleKeyDown);
  }, [pipWindow, onSaveNow]);

  if (!pipWindow || !portalContainer || !pieceId) return null;

  const isDirtyOrError = saveStatus === 'dirty' || saveStatus === 'error';
  const returnLabel =
    targetType === 'note' ? 'ノート画面へ戻す' : '詳細モーダルへ戻す';

  return createPortal(
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-canvas text-fg">
      {/* Slim 1-row header */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line bg-surface-elevated px-2.5 py-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <FileText className="h-3.5 w-3.5 shrink-0 text-neon" />
          <h1
            className="truncate text-xs font-bold text-fg"
            title={title || 'Untitled'}
          >
            {title || 'Untitled'}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {/* Save status indicator */}
          {saveStatus === 'saving' ? (
            <span
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-fg-muted"
              aria-live="polite"
            >
              <Loader2 className="h-3 w-3 animate-spin text-neon" />
              <span className="hidden min-[340px]:inline">保存中</span>
            </span>
          ) : saveStatus === 'error' ? (
            <button
              type="button"
              onClick={() => void onSaveNow()}
              title={saveError || '保存に失敗しました（クリックで再試行）'}
              className="inline-flex items-center gap-1 rounded-md border border-red-500/35 bg-red-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-status-danger hover:bg-red-500/20 transition-colors"
            >
              <AlertCircle className="h-3 w-3" />
              <span>再試行</span>
            </button>
          ) : saveStatus === 'dirty' ? (
            <span
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-status-warning"
              title="未保存の変更があります（自動保存待機中）"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
              <span className="hidden min-[340px]:inline">未保存</span>
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-status-success"
              title="保存済み"
            >
              <Check className="h-3 w-3" />
              <span className="hidden min-[340px]:inline">保存済</span>
            </span>
          )}

          {/* Manual Save button */}
          <button
            type="button"
            onClick={() =>
              void onSaveNow().then((ok) => {
                if (ok) {
                  setNotice({ message: '保存しました', type: 'info' });
                }
              })
            }
            disabled={saveStatus === 'saving'}
            title="今すぐ保存 (Ctrl+S)"
            aria-label="今すぐ保存"
            className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors disabled:opacity-40 ${
              isDirtyOrError
                ? 'border-neon/40 bg-neon/15 text-neon hover:bg-neon/25'
                : 'border-transparent text-fg-muted hover:bg-surface-hover hover:text-fg'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
          </button>

          {/* Return to Detail/Note button */}
          <button
            type="button"
            onClick={() => void onReturnToDetail()}
            title={returnLabel}
            aria-label={returnLabel}
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Full-window WYSIWYG Editor */}
      <div className="flex min-h-0 flex-1 flex-col">
        <WysiwygEditor
          initialMarkdown={body}
          contentKey={contentKey}
          onChangeMarkdown={onChangeBody}
          pieceId={targetType === 'piece' ? pieceId : null}
          variant="fullscreen"
          onToast={handleToast}
        />
      </div>

      {/* Inline floating notice inside PiP window */}
      {notice && (
        <div
          role="status"
          className={`pointer-events-none absolute bottom-3 left-1/2 z-50 -translate-x-1/2 rounded-lg border px-3 py-1.5 text-[11px] font-semibold shadow-lg backdrop-blur-md ${
            notice.type === 'alert'
              ? 'border-red-500/40 bg-red-950/90 text-red-200'
              : 'border-neon/35 bg-surface-elevated/95 text-fg'
          }`}
        >
          {notice.message}
        </div>
      )}
    </div>,
    portalContainer,
  );
}
