// packages/shared/src/hooks/useMarkdownAssist.ts

import { useCallback, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SLASH_COMMANDS,
  applyIndent,
  applyInlineWrap,
  applyLinkInsert,
  applySlashCommand,
  applySmartEnter,
  applyUrlPaste,
  detectSlashQuery,
  filterSlashCommands,
  type SlashCommandItem,
  type SlashQueryMatch,
  type TextEditResult,
} from '../markdownEditor';

export interface SlashMenuPosition {
  top: number;
  left: number;
}

export interface SlashMenuState {
  isOpen: boolean;
  query: string;
  items: SlashCommandItem[];
  activeIndex: number;
  position: SlashMenuPosition;
}

interface UseMarkdownAssistOptions {
  value: string;
  onChange: (nextValue: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  disabled?: boolean;
  /** 画像挿入コマンドを実行するコールバック（未指定時は画像コマンドを非表示） */
  onInsertImage?: () => void;
}

const MENU_WIDTH_PX = 256;
const MENU_MAX_HEIGHT_PX = 280;

const MIRROR_STYLE_PROPS = [
  'boxSizing',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'textTransform',
  'wordSpacing',
  'lineHeight',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'tabSize',
] as const;

const measureCaretPosition = (
  textarea: HTMLTextAreaElement,
  position: number,
  itemCount: number,
): SlashMenuPosition => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { top: 36, left: 12 };
  }

  const computed = window.getComputedStyle(textarea);
  const mirror = document.createElement('div');
  mirror.style.position = 'fixed';
  mirror.style.top = '-9999px';
  mirror.style.left = '-9999px';
  mirror.style.visibility = 'hidden';
  mirror.style.whiteSpace = 'pre-wrap';
  mirror.style.wordWrap = 'break-word';
  mirror.style.overflowWrap = 'break-word';
  mirror.style.width = `${textarea.clientWidth}px`;

  for (const prop of MIRROR_STYLE_PROPS) {
    mirror.style[prop] = computed[prop];
  }

  const textBefore = textarea.value.slice(0, position);
  mirror.textContent = textBefore;

  const marker = document.createElement('span');
  marker.textContent = textarea.value.slice(position, position + 1) || '\u200b';
  mirror.appendChild(marker);
  document.body.appendChild(mirror);

  const parsedLineHeight = Number.parseFloat(computed.lineHeight);
  const parsedFontSize = Number.parseFloat(computed.fontSize) || 14;
  const lineHeight = Number.isFinite(parsedLineHeight)
    ? parsedLineHeight
    : parsedFontSize * 1.5;

  const rawTop = marker.offsetTop - textarea.scrollTop;
  const rawLeft = marker.offsetLeft - textarea.scrollLeft;

  document.body.removeChild(mirror);

  const estimatedMenuHeight = Math.min(
    MENU_MAX_HEIGHT_PX,
    Math.max(itemCount, 1) * 44 + 36,
  );
  const belowTop = rawTop + lineHeight + 6;
  const hasRoomBelow =
    belowTop + estimatedMenuHeight <= textarea.clientHeight + 48;
  const top = hasRoomBelow
    ? Math.max(4, belowTop)
    : Math.max(4, rawTop - estimatedMenuHeight - 6);

  const maxLeft = Math.max(8, textarea.clientWidth - MENU_WIDTH_PX - 8);
  const left = Math.max(8, Math.min(rawLeft, maxLeft));

  return { top, left };
};

/**
 * Markdown テキストエリア向けの入力補助（スマート Enter・Tab インデント・
 * Ctrl+B/K/Shift+X/`・URL 貼付リンク化・行頭 `/` スラッシュコマンド）フック。
 */
export function useMarkdownAssist({
  value,
  onChange,
  textareaRef,
  disabled = false,
  onInsertImage,
}: UseMarkdownAssistOptions) {
  const [slashRange, setSlashRange] = useState<SlashQueryMatch | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuPosition, setMenuPosition] = useState<SlashMenuPosition>({
    top: 36,
    left: 12,
  });

  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onInsertImageRef = useRef(onInsertImage);
  const isComposingRef = useRef(false);
  const dismissedSlashStartRef = useRef<number | null>(null);

  valueRef.current = value;
  onChangeRef.current = onChange;
  onInsertImageRef.current = onInsertImage;

  const availableCommands = useMemo(
    () =>
      DEFAULT_SLASH_COMMANDS.filter(
        (cmd) => cmd.id !== 'image' || Boolean(onInsertImage),
      ),
    [onInsertImage],
  );

  const filteredItems = useMemo(
    () =>
      slashRange
        ? filterSlashCommands(availableCommands, slashRange.query)
        : [],
    [availableCommands, slashRange],
  );

  const isSlashMenuOpen = !disabled && slashRange !== null && filteredItems.length > 0;
  const clampedActiveIndex =
    filteredItems.length > 0 ? activeIndex % filteredItems.length : 0;

  const closeSlashMenu = useCallback(() => {
    setSlashRange(null);
    setActiveIndex(0);
  }, []);

  const applyEdit = useCallback(
    (edit: TextEditResult, el?: HTMLTextAreaElement | null) => {
      valueRef.current = edit.nextValue;
      onChangeRef.current(edit.nextValue);
      const target = el ?? textareaRef.current;
      if (target) {
        requestAnimationFrame(() => {
          target.focus();
          target.setSelectionRange(edit.selectionStart, edit.selectionEnd);
        });
      }
    },
    [textareaRef],
  );

  const syncSlashState = useCallback(
    (nextValue: string, cursor: number, el?: HTMLTextAreaElement | null) => {
      if (disabled) {
        setSlashRange(null);
        return;
      }
      const match = detectSlashQuery(nextValue, cursor);
      if (!match) {
        dismissedSlashStartRef.current = null;
        setSlashRange(null);
        return;
      }
      if (dismissedSlashStartRef.current === match.start) {
        setSlashRange(null);
        return;
      }

      const items = filterSlashCommands(availableCommands, match.query);
      if (items.length === 0) {
        setSlashRange(null);
        return;
      }

      setSlashRange(match);
      setActiveIndex(0);
      const target = el ?? textareaRef.current;
      if (target) {
        setMenuPosition(measureCaretPosition(target, match.end, items.length));
      }
    },
    [availableCommands, disabled, textareaRef],
  );

  const selectSlashItem = useCallback(
    (item: SlashCommandItem) => {
      if (!slashRange) return;
      const edit = applySlashCommand(valueRef.current, slashRange, item);
      dismissedSlashStartRef.current = null;
      setSlashRange(null);
      setActiveIndex(0);
      applyEdit(edit);

      if (item.kind === 'action' && item.id === 'image') {
        requestAnimationFrame(() => {
          onInsertImageRef.current?.();
        });
      }
    },
    [applyEdit, slashRange],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      const nextValue = e.target.value;
      const cursor = e.target.selectionStart ?? nextValue.length;
      valueRef.current = nextValue;
      onChangeRef.current(nextValue);

      if (!isComposingRef.current) {
        syncSlashState(nextValue, cursor, e.target);
      }
    },
    [syncSlashState],
  );

  const handleSelect = useCallback(
    (e: React.SyntheticEvent<HTMLTextAreaElement>) => {
      if (isComposingRef.current) return;
      const target = e.currentTarget;
      const start = target.selectionStart ?? 0;
      const end = target.selectionEnd ?? start;
      if (start !== end) {
        setSlashRange(null);
        return;
      }
      // スラッシュメニューが開いている間だけカーソル移動に追従して閉じる
      if (slashRange) {
        const match = detectSlashQuery(target.value, start);
        if (!match || match.start !== slashRange.start) {
          setSlashRange(null);
        }
      }
    },
    [slashRange],
  );

  const handleCompositionStart = useCallback(() => {
    isComposingRef.current = true;
  }, []);

  const handleCompositionEnd = useCallback(
    (e: React.CompositionEvent<HTMLTextAreaElement>) => {
      isComposingRef.current = false;
      const target = e.currentTarget;
      syncSlashState(target.value, target.selectionStart ?? target.value.length, target);
    },
    [syncSlashState],
  );

  const handleBlur = useCallback(() => {
    setSlashRange(null);
  }, []);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (disabled) return;
      if (isComposingRef.current || e.nativeEvent.isComposing || e.keyCode === 229) {
        return;
      }

      // 1. スラッシュコマンドメニューが開いている間のキー操作
      if (isSlashMenuOpen) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          setActiveIndex((prev) => (prev + 1) % filteredItems.length);
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          setActiveIndex(
            (prev) => (prev - 1 + filteredItems.length) % filteredItems.length,
          );
          return;
        }
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          e.stopPropagation();
          e.nativeEvent.stopImmediatePropagation();
          const chosen = filteredItems[clampedActiveIndex];
          if (chosen) selectSlashItem(chosen);
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          e.nativeEvent.stopImmediatePropagation();
          if (slashRange) {
            dismissedSlashStartRef.current = slashRange.start;
          }
          closeSlashMenu();
          return;
        }
      }

      const target = e.currentTarget;
      const start = target.selectionStart ?? 0;
      const end = target.selectionEnd ?? start;
      const currentValue = target.value;
      const cmdOrCtrl = e.metaKey || e.ctrlKey;

      // 2. スマート Enter（リスト・チェックリスト・引用の自動継続／終了）
      if (
        e.key === 'Enter' &&
        !e.shiftKey &&
        !cmdOrCtrl &&
        !e.altKey
      ) {
        const edit = applySmartEnter(currentValue, start, end);
        if (edit) {
          e.preventDefault();
          applyEdit(edit, target);
          return;
        }
      }

      // 3. Tab / Shift+Tab インデント増減
      if (e.key === 'Tab' && !cmdOrCtrl && !e.altKey) {
        e.preventDefault();
        const edit = applyIndent(
          currentValue,
          start,
          end,
          e.shiftKey ? 'outdent' : 'indent',
        );
        applyEdit(edit, target);
        return;
      }

      // 4. 書式ショートカット（モーダル既存ショートカット Ctrl+I/P/E/D/Enter と衝突しないキー）
      if (cmdOrCtrl && !e.altKey) {
        const lowerKey = e.key.toLowerCase();
        if (lowerKey === 'b' && !e.shiftKey) {
          e.preventDefault();
          applyEdit(applyInlineWrap(currentValue, start, end, '**', '太字'), target);
          return;
        }
        if (lowerKey === 'k' && !e.shiftKey) {
          e.preventDefault();
          applyEdit(applyLinkInsert(currentValue, start, end), target);
          return;
        }
        if (lowerKey === 'x' && e.shiftKey) {
          e.preventDefault();
          applyEdit(
            applyInlineWrap(currentValue, start, end, '~~', '取り消し線'),
            target,
          );
          return;
        }
        if (e.key === '`' && !e.shiftKey) {
          e.preventDefault();
          applyEdit(applyInlineWrap(currentValue, start, end, '`', 'code'), target);
          return;
        }
      }
    },
    [
      applyEdit,
      clampedActiveIndex,
      closeSlashMenu,
      disabled,
      filteredItems,
      isSlashMenuOpen,
      selectSlashItem,
      slashRange,
    ],
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      if (disabled || e.defaultPrevented) return;
      const pastedText = e.clipboardData?.getData('text/plain');
      if (!pastedText) return;

      const target = e.currentTarget;
      const start = target.selectionStart ?? 0;
      const end = target.selectionEnd ?? start;
      const edit = applyUrlPaste(target.value, start, end, pastedText);
      if (!edit) return;

      e.preventDefault();
      closeSlashMenu();
      applyEdit(edit, target);
    },
    [applyEdit, closeSlashMenu, disabled],
  );

  const slashMenu: SlashMenuState = {
    isOpen: isSlashMenuOpen,
    query: slashRange?.query ?? '',
    items: filteredItems,
    activeIndex: clampedActiveIndex,
    position: menuPosition,
  };

  return {
    slashMenu,
    selectSlashItem,
    closeSlashMenu,
    setActiveSlashIndex: setActiveIndex,
    handleChange,
    handleKeyDown,
    handlePaste,
    handleSelect,
    handleBlur,
    handleCompositionStart,
    handleCompositionEnd,
  };
}
