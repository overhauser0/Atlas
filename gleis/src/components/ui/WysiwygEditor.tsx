'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
} from '@tiptap/react';
import {
  Bold,
  Check,
  Code,
  Code2,
  Columns3,
  FoldVertical,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  Link2Off,
  List,
  ListOrdered,
  ListTodo,
  Loader2,
  Minus,
  Quote,
  Redo2,
  Rows3,
  Strikethrough,
  Table as TableIcon,
  Trash2,
  Undo2,
  UnfoldVertical,
  X,
} from 'lucide-react';
import {
  ALLOWED_MEDIA_ACCEPT,
  extractImageFilesFromDataTransfer,
  uploadPieceMedia,
} from '@atlas/shared/media';
import {
  applyHeadingInWysiwyg,
  convertNestedListItemToChildBlock,
  createWysiwygExtensions,
  filterWysiwygSlashCommands,
  hasCollapsibleToggles,
  normalizeSafeLinkUrl,
  normalizeWysiwygMarkdown,
  setAllCollapsibleLists,
  type WysiwygSlashCommandItem,
} from '@/utils/wysiwyg';

export interface WysiwygEditorProps {
  /** 初期または外部再読込時の Markdown 本文 */
  initialMarkdown: string;
  /** 外部再読込やモード切替時にエディタ内容を再適用するキー */
  contentKey: string | number;
  /** エディタ編集時に最新 Markdown を親へ通知 */
  onChangeMarkdown: (markdown: string) => void;
  /** 画像アップロード時に紐付ける LOCAL Piece ID */
  pieceId?: string | null;
  placeholder?: string;
  disabled?: boolean;
  /** 表示バリアント: 'card' (通常枠付き) / 'fullscreen' (余白・外枠なし全面表示) */
  variant?: 'card' | 'fullscreen';
  onToast?: (message: string, type?: 'info' | 'alert') => void;
  onOverlayOpenChange?: (isOpen: boolean) => void;
}

interface SlashPopupState {
  isOpen: boolean;
  range: { from: number; to: number } | null;
  query: string;
  items: WysiwygSlashCommandItem[];
  activeIndex: number;
  position: { top: number; left: number };
}

const CLOSED_SLASH_STATE: SlashPopupState = {
  isOpen: false,
  range: null,
  query: '',
  items: [],
  activeIndex: 0,
  position: { top: 0, left: 0 },
};

const stripExtension = (filename: string): string =>
  filename.replace(/\.[^.]+$/, '');

interface ToolbarButtonProps {
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title: string;
  ariaLabel: string;
  children: React.ReactNode;
}

function ToolbarButton({
  onClick,
  active = false,
  disabled = false,
  title,
  ariaLabel,
  children,
}: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      aria-pressed={active}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-xs transition-colors disabled:pointer-events-none disabled:opacity-35 ${
        active
          ? 'border-neon/40 bg-neon/15 text-neon'
          : 'border-transparent text-fg-muted hover:bg-surface-hover hover:text-fg'
      }`}
    >
      {children}
    </button>
  );
}

function ToolbarDivider() {
  return <span aria-hidden="true" className="mx-1 h-4 w-px shrink-0 bg-line" />;
}

interface WysiwygToolbarProps {
  editor: Editor | null;
  disabled: boolean;
  isUploadingImage: boolean;
  isLinkPopoverOpen: boolean;
  onToggleLinkPopover: () => void;
  onOpenImagePicker: () => void;
}

function WysiwygToolbar({
  editor,
  disabled,
  isUploadingImage,
  isLinkPopoverOpen,
  onToggleLinkPopover,
  onOpenImagePicker,
}: WysiwygToolbarProps) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) {
        return {
          canUndo: false,
          canRedo: false,
          isH1: false,
          isH2: false,
          isH3: false,
          isBold: false,
          isItalic: false,
          isStrike: false,
          isCode: false,
          isLink: false,
          isBulletList: false,
          isOrderedList: false,
          isTaskList: false,
          isBlockquote: false,
          isCodeBlock: false,
          isInTable: false,
          hasCollapsibleLists: false,
        };
      }
      return {
        canUndo: e.can().undo(),
        canRedo: e.can().redo(),
        isH1: e.isActive('heading', { level: 1 }),
        isH2: e.isActive('heading', { level: 2 }),
        isH3: e.isActive('heading', { level: 3 }),
        isBold: e.isActive('bold'),
        isItalic: e.isActive('italic'),
        isStrike: e.isActive('strike'),
        isCode: e.isActive('code'),
        isLink: e.isActive('link'),
        isBulletList: e.isActive('bulletList'),
        isOrderedList: e.isActive('orderedList'),
        isTaskList: e.isActive('taskList'),
        isBlockquote: e.isActive('blockquote'),
        isCodeBlock: e.isActive('codeBlock'),
        isInTable: e.isActive('table'),
        hasCollapsibleLists: hasCollapsibleToggles(e.state.doc),
      };
    },
  });

  const isDisabled = disabled || !editor;

  return (
    <div className="shrink-0 border-b border-line bg-surface-subtle/70">
      <div
        role="toolbar"
        aria-label="書式ツールバー"
        className="flex items-center gap-0.5 overflow-x-auto px-2.5 py-2 noir-scrollbar-hidden"
      >
        <ToolbarButton
          onClick={() => editor?.chain().focus().undo().run()}
          disabled={isDisabled || !state?.canUndo}
          title="元に戻す (Ctrl+Z)"
          ariaLabel="元に戻す"
        >
          <Undo2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor?.chain().focus().redo().run()}
          disabled={isDisabled || !state?.canRedo}
          title="やり直す (Ctrl+Shift+Z)"
          ariaLabel="やり直す"
        >
          <Redo2 className="h-4 w-4" />
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton
          onClick={() => editor && applyHeadingInWysiwyg(editor, 1)}
          active={state?.isH1}
          disabled={isDisabled}
          title="見出し 1 (# )"
          ariaLabel="見出し 1"
        >
          <Heading1 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor && applyHeadingInWysiwyg(editor, 2)}
          active={state?.isH2}
          disabled={isDisabled}
          title="見出し 2 (## )"
          ariaLabel="見出し 2"
        >
          <Heading2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor && applyHeadingInWysiwyg(editor, 3)}
          active={state?.isH3}
          disabled={isDisabled}
          title="見出し 3 (### )"
          ariaLabel="見出し 3"
        >
          <Heading3 className="h-4 w-4" />
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton
          onClick={() => editor?.chain().focus().toggleBold().run()}
          active={state?.isBold}
          disabled={isDisabled}
          title="太字 (Ctrl+B)"
          ariaLabel="太字"
        >
          <Bold className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor?.chain().focus().toggleItalic().run()}
          active={state?.isItalic}
          disabled={isDisabled}
          title="斜体 (Ctrl+I)"
          ariaLabel="斜体"
        >
          <Italic className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor?.chain().focus().toggleStrike().run()}
          active={state?.isStrike}
          disabled={isDisabled}
          title="打ち消し線"
          ariaLabel="打ち消し線"
        >
          <Strikethrough className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor?.chain().focus().toggleCode().run()}
          active={state?.isCode}
          disabled={isDisabled}
          title="インラインコード"
          ariaLabel="インラインコード"
        >
          <Code className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={onToggleLinkPopover}
          active={state?.isLink || isLinkPopoverOpen}
          disabled={isDisabled}
          title="リンクを挿入・編集"
          ariaLabel="リンクを挿入・編集"
        >
          <Link2 className="h-4 w-4" />
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton
          onClick={() => editor?.chain().focus().toggleTaskList().run()}
          active={state?.isTaskList}
          disabled={isDisabled}
          title="チェックリスト (- [ ] )"
          ariaLabel="チェックリスト"
        >
          <ListTodo className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
          active={state?.isBulletList}
          disabled={isDisabled}
          title="箇条書き (- )"
          ariaLabel="箇条書き"
        >
          <List className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          active={state?.isOrderedList}
          disabled={isDisabled}
          title="番号付きリスト (1. )"
          ariaLabel="番号付きリスト"
        >
          <ListOrdered className="h-4 w-4" />
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton
          onClick={() => {
            if (!editor) return;
            const converted = convertNestedListItemToChildBlock(
              editor.state,
              (tr) => editor.view.dispatch(tr),
              (schema, p) =>
                schema.nodes.blockquote?.create(null, p) ?? null,
            );
            if (!converted) editor.chain().focus().toggleBlockquote().run();
          }}
          active={state?.isBlockquote}
          disabled={isDisabled}
          title="引用 (> )"
          ariaLabel="引用"
        >
          <Quote className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => {
            if (!editor) return;
            const converted = convertNestedListItemToChildBlock(
              editor.state,
              (tr) => editor.view.dispatch(tr),
              (schema, p) =>
                schema.nodes.codeBlock?.create(
                  null,
                  p.textContent ? schema.text(p.textContent) : undefined,
                ) ?? null,
            );
            if (!converted) editor.chain().focus().toggleCodeBlock().run();
          }}
          active={state?.isCodeBlock}
          disabled={isDisabled}
          title="コードブロック (```)"
          ariaLabel="コードブロック"
        >
          <Code2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() =>
            editor
              ?.chain()
              .focus()
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run()
          }
          active={state?.isInTable}
          disabled={isDisabled}
          title="テーブルを挿入"
          ariaLabel="テーブルを挿入"
        >
          <TableIcon className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => {
            if (!editor) return;
            const converted = convertNestedListItemToChildBlock(
              editor.state,
              (tr) => editor.view.dispatch(tr),
              (schema) => schema.nodes.horizontalRule?.create() ?? null,
            );
            if (!converted) editor.chain().focus().setHorizontalRule().run();
          }}
          disabled={isDisabled}
          title="区切り線 (---)"
          ariaLabel="区切り線"
        >
          <Minus className="h-4 w-4" />
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton
          onClick={onOpenImagePicker}
          disabled={isDisabled || isUploadingImage}
          title="画像をアップロードして挿入（貼り付け・D&D対応 / 最大10MB）"
          ariaLabel="画像を挿入"
        >
          {isUploadingImage ? (
            <Loader2 className="h-4 w-4 animate-spin text-neon" />
          ) : (
            <ImagePlus className="h-4 w-4" />
          )}
        </ToolbarButton>

        <ToolbarDivider />

        <ToolbarButton
          onClick={() =>
            editor &&
            setAllCollapsibleLists(
              editor as unknown as Parameters<typeof setAllCollapsibleLists>[0],
              false,
            )
          }
          disabled={isDisabled || !state?.hasCollapsibleLists}
          title="トグルをすべて展開"
          ariaLabel="トグルをすべて展開"
        >
          <UnfoldVertical className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          onClick={() =>
            editor &&
            setAllCollapsibleLists(
              editor as unknown as Parameters<typeof setAllCollapsibleLists>[0],
              true,
            )
          }
          disabled={isDisabled || !state?.hasCollapsibleLists}
          title="トグルをすべて折りたたむ"
          ariaLabel="トグルをすべて折りたたむ"
        >
          <FoldVertical className="h-4 w-4" />
        </ToolbarButton>
      </div>

      {/* Contextual table controls */}
      {state?.isInTable && editor && !disabled && (
        <div className="flex flex-wrap items-center gap-1 border-t border-line-subtle bg-inset/60 px-3 py-1.5 text-[11px]">
          <span className="mr-1 font-semibold uppercase tracking-wider text-fg-subtle">
            Table
          </span>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().addRowAfter().run()}
            className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-subtle px-2 py-1 text-fg-secondary hover:bg-surface-hover hover:text-fg transition-colors"
          >
            <Rows3 className="h-3 w-3" />
            <span>+行</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().deleteRow().run()}
            className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-subtle px-2 py-1 text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors"
          >
            <span>-行</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().addColumnAfter().run()}
            className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-subtle px-2 py-1 text-fg-secondary hover:bg-surface-hover hover:text-fg transition-colors"
          >
            <Columns3 className="h-3 w-3" />
            <span>+列</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().deleteColumn().run()}
            className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-subtle px-2 py-1 text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors"
          >
            <span>-列</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().deleteTable().run()}
            className="ml-auto inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 px-2 py-1 text-status-danger hover:bg-red-500/20 transition-colors"
          >
            <Trash2 className="h-3 w-3" />
            <span>表を削除</span>
          </button>
        </div>
      )}
    </div>
  );
}

export default function WysiwygEditor({
  initialMarkdown,
  contentKey,
  onChangeMarkdown,
  pieceId,
  placeholder = '本文を入力...（行頭 / でブロック挿入・Markdown記法・画像貼付対応）',
  disabled = false,
  variant = 'card',
  onToast,
  onOverlayOpenChange,
}: WysiwygEditorProps) {
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [slashState, setSlashState] =
    useState<SlashPopupState>(CLOSED_SLASH_STATE);
  const [isLinkPopoverOpen, setIsLinkPopoverOpen] = useState(false);
  const [linkUrlInput, setLinkUrlInput] = useState('');

  const editorScrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const linkInputRef = useRef<HTMLInputElement>(null);
  const activeSlashItemRef = useRef<HTMLButtonElement | null>(null);

  const onChangeMarkdownRef = useRef(onChangeMarkdown);
  const onToastRef = useRef(onToast);
  const pieceIdRef = useRef(pieceId);
  const disabledRef = useRef(disabled);
  const slashStateRef = useRef(slashState);
  const editorInstanceRef = useRef<Editor | null>(null);
  const lastAppliedContentKeyRef = useRef<string | number | null>(null);

  onChangeMarkdownRef.current = onChangeMarkdown;
  onToastRef.current = onToast;
  pieceIdRef.current = pieceId;
  disabledRef.current = disabled;
  slashStateRef.current = slashState;

  const extensions = useMemo(
    () => createWysiwygExtensions({ placeholder }),
    [placeholder],
  );

  const closeSlashMenu = useCallback(() => {
    setSlashState((prev) => (prev.isOpen ? CLOSED_SLASH_STATE : prev));
  }, []);

  const uploadAndInsertImages = useCallback(
    async (files: File[], targetEditor?: Editor | null) => {
      const ed = targetEditor ?? editorInstanceRef.current;
      if (!ed || disabledRef.current || files.length === 0) return;

      setIsUploadingImage(true);
      try {
        for (const file of files) {
          try {
            const media = await uploadPieceMedia(file, {
              localPieceId: pieceIdRef.current,
            });
            const alt = stripExtension(
              media.original_filename || file.name || 'image',
            );
            ed.chain().focus().setImage({ src: media.url, alt }).run();
            onToastRef.current?.('画像をアップロードしました', 'info');
          } catch (error) {
            const message =
              error instanceof Error
                ? error.message
                : '画像のアップロードに失敗しました';
            onToastRef.current?.(message, 'alert');
          }
        }
      } finally {
        setIsUploadingImage(false);
      }
    },
    [],
  );

  const openImagePicker = useCallback(() => {
    if (disabledRef.current || isUploadingImage) return;
    fileInputRef.current?.click();
  }, [isUploadingImage]);

  const executeSlashCommand = useCallback(
    (item: WysiwygSlashCommandItem) => {
      const ed = editorInstanceRef.current;
      const range = slashStateRef.current.range;
      closeSlashMenu();
      if (!ed || !range) return;

      switch (item.id) {
        case 'h1':
        case 'h2':
        case 'h3': {
          ed.chain().focus().deleteRange(range).run();
          const level = item.id === 'h1' ? 1 : item.id === 'h2' ? 2 : 3;
          applyHeadingInWysiwyg(ed, level);
          break;
        }
        case 'todo':
          ed.chain().focus().deleteRange(range).toggleTaskList().run();
          break;
        case 'bullet':
          ed.chain().focus().deleteRange(range).toggleBulletList().run();
          break;
        case 'number':
          ed.chain().focus().deleteRange(range).toggleOrderedList().run();
          break;
        case 'quote': {
          ed.chain().focus().deleteRange(range).run();
          const converted = convertNestedListItemToChildBlock(
            ed.state,
            (tr) => ed.view.dispatch(tr),
            (schema, p) => schema.nodes.blockquote?.create(null, p) ?? null,
          );
          if (!converted) ed.chain().focus().toggleBlockquote().run();
          break;
        }
        case 'code': {
          ed.chain().focus().deleteRange(range).run();
          const converted = convertNestedListItemToChildBlock(
            ed.state,
            (tr) => ed.view.dispatch(tr),
            (schema, p) =>
              schema.nodes.codeBlock?.create(
                null,
                p.textContent ? schema.text(p.textContent) : undefined,
              ) ?? null,
          );
          if (!converted) ed.chain().focus().toggleCodeBlock().run();
          break;
        }
        case 'table':
          ed.chain()
            .focus()
            .deleteRange(range)
            .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
            .run();
          break;
        case 'divider': {
          ed.chain().focus().deleteRange(range).run();
          const converted = convertNestedListItemToChildBlock(
            ed.state,
            (tr) => ed.view.dispatch(tr),
            (schema) => schema.nodes.horizontalRule?.create() ?? null,
          );
          if (!converted) ed.chain().focus().setHorizontalRule().run();
          break;
        }
        case 'image':
          ed.chain().focus().deleteRange(range).run();
          openImagePicker();
          break;
      }
    },
    [closeSlashMenu, openImagePicker],
  );

  const syncSlashMenu = useCallback(
    (ed: Editor) => {
      if (disabledRef.current || !ed.isEditable) {
        closeSlashMenu();
        return;
      }

      const { selection } = ed.state;
      if (!selection.empty) {
        closeSlashMenu();
        return;
      }

      const { $from } = selection;
      if ($from.parent.type.name !== 'paragraph') {
        closeSlashMenu();
        return;
      }

      const textBefore = $from.parent.textBetween(
        0,
        $from.parentOffset,
        undefined,
        '\ufffc',
      );
      const match = textBefore.match(/^\/([^\s/]*)$/);
      if (!match) {
        closeSlashMenu();
        return;
      }

      const query = match[1];
      const items = filterWysiwygSlashCommands(query);
      if (items.length === 0) {
        closeSlashMenu();
        return;
      }

      const range = {
        from: $from.pos - textBefore.length,
        to: $from.pos,
      };

      const container = editorScrollRef.current;
      let position = { top: 44, left: 16 };
      if (container) {
        try {
          const coords = ed.view.coordsAtPos($from.pos);
          const rect = container.getBoundingClientRect();
          const menuWidth = 256;
          const rawLeft = coords.left - rect.left + container.scrollLeft;
          const maxLeft = Math.max(8, container.clientWidth - menuWidth - 12);
          position = {
            top: coords.bottom - rect.top + container.scrollTop + 6,
            left: Math.max(8, Math.min(rawLeft, maxLeft)),
          };
        } catch {
          // fallback position
        }
      }

      setSlashState((prev) => ({
        isOpen: true,
        range,
        query,
        items,
        activeIndex:
          prev.isOpen && prev.query === query
            ? Math.min(prev.activeIndex, items.length - 1)
            : 0,
        position,
      }));
    },
    [closeSlashMenu],
  );

  const editor = useEditor({
    extensions,
    content: initialMarkdown,
    contentType: 'markdown',
    editable: !disabled,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: 'atlas-wysiwyg-editor focus:outline-none',
        spellcheck: 'false',
      },
      handleKeyDown: (_view, event) => {
        const currentSlash = slashStateRef.current;
        if (!currentSlash.isOpen || event.isComposing) return false;

        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setSlashState((prev) => ({
            ...prev,
            activeIndex: (prev.activeIndex + 1) % prev.items.length,
          }));
          return true;
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault();
          setSlashState((prev) => ({
            ...prev,
            activeIndex:
              (prev.activeIndex - 1 + prev.items.length) % prev.items.length,
          }));
          return true;
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          event.preventDefault();
          const item = currentSlash.items[currentSlash.activeIndex];
          if (item) {
            executeSlashCommand(item);
          }
          return true;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closeSlashMenu();
          return true;
        }
        return false;
      },
      handlePaste: (_view, event) => {
        if (disabledRef.current) return false;
        const imageFiles = extractImageFilesFromDataTransfer(
          event.clipboardData,
        );
        if (imageFiles.length === 0) return false;
        event.preventDefault();
        void uploadAndInsertImages(imageFiles);
        return true;
      },
      handleDrop: (_view, event) => {
        setIsDragOver(false);
        if (disabledRef.current) return false;
        const imageFiles = extractImageFilesFromDataTransfer(
          event.dataTransfer,
        );
        if (imageFiles.length === 0) return false;
        event.preventDefault();
        void uploadAndInsertImages(imageFiles);
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const nextMarkdown = normalizeWysiwygMarkdown(ed.getMarkdown());
      onChangeMarkdownRef.current(nextMarkdown);
      syncSlashMenu(ed);
    },
    onSelectionUpdate: ({ editor: ed }) => {
      syncSlashMenu(ed);
    },
    onBlur: () => {
      closeSlashMenu();
    },
  });

  editorInstanceRef.current = editor;

  // Editable state synchronization
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
    if (disabled) {
      closeSlashMenu();
      setIsLinkPopoverOpen(false);
    }
  }, [editor, disabled, closeSlashMenu]);

  // External content synchronization (on initial fetch / reload / mode switch)
  useEffect(() => {
    if (!editor) return;
    if (lastAppliedContentKeyRef.current === contentKey) return;
    lastAppliedContentKeyRef.current = contentKey;
    editor.commands.setContent(initialMarkdown, {
      emitUpdate: false,
      contentType: 'markdown',
    });
  }, [editor, contentKey, initialMarkdown]);

  // Notify parent when slash menu or link popover is open (prevents modal Esc close)
  useEffect(() => {
    onOverlayOpenChange?.(slashState.isOpen || isLinkPopoverOpen);
  }, [slashState.isOpen, isLinkPopoverOpen, onOverlayOpenChange]);

  useEffect(() => {
    if (!slashState.isOpen) return;
    activeSlashItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [slashState.isOpen, slashState.activeIndex]);

  const handleToggleLinkPopover = useCallback(() => {
    if (!editor || disabled) return;
    if (isLinkPopoverOpen) {
      setIsLinkPopoverOpen(false);
      return;
    }
    const currentHref = (editor.getAttributes('link').href as string) || '';
    setLinkUrlInput(currentHref);
    setIsLinkPopoverOpen(true);
    requestAnimationFrame(() => {
      linkInputRef.current?.focus();
      linkInputRef.current?.select();
    });
  }, [editor, disabled, isLinkPopoverOpen]);

  const handleApplyLink = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!editor) return;

      const trimmed = linkUrlInput.trim();
      if (!trimmed) {
        editor.chain().focus().extendMarkRange('link').unsetLink().run();
        setIsLinkPopoverOpen(false);
        return;
      }

      const safeUrl = normalizeSafeLinkUrl(trimmed);
      if (!safeUrl) {
        onToastRef.current?.(
          'http:// または https:// で始まる有効な URL を入力してください',
          'alert',
        );
        return;
      }

      if (editor.state.selection.empty && !editor.isActive('link')) {
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'text',
            text: safeUrl,
            marks: [{ type: 'link', attrs: { href: safeUrl } }],
          })
          .run();
      } else {
        editor
          .chain()
          .focus()
          .extendMarkRange('link')
          .setLink({ href: safeUrl })
          .run();
      }
      setIsLinkPopoverOpen(false);
    },
    [editor, linkUrlInput],
  );

  const handleUnsetLink = useCallback(() => {
    if (!editor) return;
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    setIsLinkPopoverOpen(false);
  }, [editor]);

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      e.target.value = '';
      if (files.length === 0) return;
      void uploadAndInsertImages(files);
    },
    [uploadAndInsertImages],
  );

  const isFullscreen = variant === 'fullscreen';

  return (
    <div
      className={`relative flex min-h-0 flex-1 flex-col overflow-hidden transition-colors ${
        isFullscreen
          ? isDragOver
            ? 'bg-neon/5 ring-1 ring-inset ring-neon'
            : 'bg-canvas'
          : `rounded-2xl border bg-inset ${
              isDragOver ? 'border-neon bg-neon/5' : 'border-line'
            }`
      }`}
      onDragOver={(e) => {
        if (disabled) return;
        const types = Array.from(e.dataTransfer?.types ?? []);
        if (!types.includes('Files')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsDragOver(false);
        }
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={ALLOWED_MEDIA_ACCEPT}
        multiple
        onChange={handleFileInputChange}
        className="hidden"
        aria-hidden="true"
      />

      <WysiwygToolbar
        editor={editor}
        disabled={disabled}
        isUploadingImage={isUploadingImage}
        isLinkPopoverOpen={isLinkPopoverOpen}
        onToggleLinkPopover={handleToggleLinkPopover}
        onOpenImagePicker={openImagePicker}
      />

      {/* Inline Link Popover */}
      {isLinkPopoverOpen && (
        <form
          onSubmit={handleApplyLink}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              setIsLinkPopoverOpen(false);
              editor?.commands.focus();
            }
          }}
          className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-elevated/95 px-3 py-2"
        >
          <Link2 className="h-3.5 w-3.5 shrink-0 text-neon" />
          <input
            ref={linkInputRef}
            type="text"
            value={linkUrlInput}
            onChange={(e) => setLinkUrlInput(e.target.value)}
            placeholder="https://example.com"
            aria-label="リンク URL"
            className="min-w-0 flex-1 rounded-lg border border-line bg-inset px-2.5 py-1.5 text-xs text-fg placeholder:text-fg-faint focus:border-neon focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-lg bg-neon px-2.5 py-1.5 text-xs font-bold text-on-accent hover:brightness-110 transition-all"
          >
            <Check className="h-3.5 w-3.5" />
            <span>適用</span>
          </button>
          {editor?.isActive('link') && (
            <button
              type="button"
              onClick={handleUnsetLink}
              className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface-subtle px-2 py-1.5 text-xs text-fg-muted hover:bg-surface-hover hover:text-status-danger transition-colors"
              title="リンクを解除"
            >
              <Link2Off className="h-3.5 w-3.5" />
              <span>解除</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setIsLinkPopoverOpen(false);
              editor?.commands.focus();
            }}
            className="rounded-lg p-1.5 text-fg-muted hover:bg-surface-hover hover:text-fg transition-colors"
            aria-label="閉じる"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </form>
      )}

      {/* Editor Canvas */}
      <div
        ref={editorScrollRef}
        onClick={(e) => {
          if (e.target === e.currentTarget && editor && !disabled) {
            editor.commands.focus('end');
          }
        }}
        className={`relative min-h-0 flex-1 cursor-text overflow-y-auto noir-scrollbar ${
          isFullscreen
            ? 'pl-7 pr-3.5 py-3 md:pl-8 md:pr-6 md:py-5'
            : 'pl-7 pr-4 py-4 md:pl-8 md:pr-6 md:py-5'
        }`}
      >
        <div className="w-full">
          <EditorContent editor={editor} />
        </div>

        {/* Slash Command Menu */}
        {slashState.isOpen && slashState.items.length > 0 && (
          <div
            role="listbox"
            aria-label="ブロック挿入コマンド"
            style={{
              top: slashState.position.top,
              left: slashState.position.left,
            }}
            className="noir-subglass absolute z-40 w-64 overflow-hidden rounded-xl border border-line-strong bg-popover/95 shadow-2xl backdrop-blur-xl"
          >
            <div className="max-h-60 overflow-y-auto p-1 noir-scrollbar">
              {slashState.items.map((item, index) => {
                const isActive = index === slashState.activeIndex;
                return (
                  <button
                    key={item.id}
                    ref={isActive ? activeSlashItemRef : null}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() =>
                      setSlashState((prev) => ({ ...prev, activeIndex: index }))
                    }
                    onClick={() => executeSlashCommand(item)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      isActive
                        ? 'bg-neon/15 text-fg'
                        : 'text-fg-secondary hover:bg-surface-hover'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-6 w-7 shrink-0 items-center justify-center rounded-md border font-mono text-[11px] font-bold ${
                        isActive
                          ? 'border-neon/40 bg-neon/15 text-neon'
                          : 'border-line bg-inset text-fg-muted'
                      }`}
                    >
                      {item.badge}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">
                        {item.label}
                      </span>
                      <span className="block truncate text-[10px] text-fg-subtle">
                        {item.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between border-t border-line-subtle bg-inset/80 px-2.5 py-1 text-[10px] text-fg-subtle">
              <span>↑↓ 選択</span>
              <span>Enter 挿入</span>
              <span>Esc 閉じる</span>
            </div>
          </div>
        )}
      </div>

      {/* Upload Overlay */}
      {isUploadingImage && (
        <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-1.5 rounded-lg border border-neon/30 bg-canvas/90 px-2.5 py-1 text-[11px] font-medium text-neon backdrop-blur-sm">
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>画像をアップロード中...</span>
        </div>
      )}
    </div>
  );
}
