import { useEffect } from 'react';
import { ViewType } from '@/types';

interface ShortcutHandlers {
  onOpenCommandPalette: () => void;
  onSync: () => void;
  onLogout: () => void;
  onCreateTask: () => void;
  onOpenActionPanel: () => void;
  onToggleAgent: () => void;
  onToggleSidebar: () => void;
  onUndo?: () => boolean;
  onNavigate: (view: ViewType) => void;
}

export const VIEW_SHORTCUT_KEY_MAP: Record<string, ViewType> = {
  '0': 'dashboard',
  '1': 'daily',
  '2': 'weekly',
  '3': 'kanban',
  '4': 'calendar',
  '5': 'meeting',
  '6': 'review',
  '7': 'note',
  '8': 'documents',
  '9': 'stats',
};

export const VIEW_SHORTCUT_LABELS: Partial<Record<ViewType, string>> =
  Object.fromEntries(
    Object.entries(VIEW_SHORTCUT_KEY_MAP).map(([key, view]) => [view, key]),
  );

export const useKeyboardShortcuts = (handlers: ShortcutHandlers) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement;
      const isInput =
        active?.tagName === 'INPUT' ||
        active?.tagName === 'TEXTAREA' ||
        active?.isContentEditable;

      // 1. コマンドパレットや新規作成などの「修飾キー(Cmd/Ctrl)」系ショートカット
      if (e.metaKey || e.ctrlKey) {
        if (e.key.toLowerCase() === 'j') {
          e.preventDefault();
          handlers.onToggleAgent();
          return;
        }
        if (isInput) return;
        switch (e.key.toLowerCase()) {
          case 'k':
            e.preventDefault();
            handlers.onOpenCommandPalette();
            break;
          case 'b':
            e.preventDefault();
            handlers.onToggleSidebar();
            break;
          case 's':
            e.preventDefault();
            handlers.onSync();
            break;
          case 'l':
            e.preventDefault();
            handlers.onLogout();
            break;
          case 'n':
            e.preventDefault();
            handlers.onCreateTask();
            break;
          case 'a':
            e.preventDefault();
            handlers.onOpenActionPanel();
            break;
          case 'z':
            if (!e.shiftKey && handlers.onUndo?.()) {
              e.preventDefault();
            }
            break;
        }
        return;
      }

      // 2. 画面遷移の「数字キー」系ショートカット (修飾キーなし)
      const isViewShortcutDisabled = Boolean(
        active?.closest?.('[data-disable-view-shortcuts="true"]'),
      );
      if (isInput || isViewShortcutDisabled || e.ctrlKey || e.altKey || e.metaKey)
        return;

      const targetView = VIEW_SHORTCUT_KEY_MAP[e.key];
      if (targetView) {
        e.preventDefault();
        handlers.onNavigate(targetView);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handlers]);
};
