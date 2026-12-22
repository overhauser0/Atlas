// gleis/src/utils/wysiwyg.ts

import type { AnyExtension } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import {
  TextSelection,
  type EditorState,
  type Transaction,
} from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { ListItem, TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import { normalizeLineEndings } from '@atlas/shared/markdown';
import {
  applyHeadingInWysiwyg,
  convertNestedListItemToChildBlock,
  indentBlockIntoPrecedingListItem,
  ListBlockNesting,
  outdentBlockFromListItem,
} from './wysiwygListNesting';
import {
  createHeadingFoldingPlugin,
  findFoldableHeadingSections,
  findOutermostHeadingSectionContainingSelection,
  hasFoldableHeadings,
  HEADING_FOLDING_PLUGIN_KEY,
  HeadingFolding,
  isSelectionInsideHeadingSection,
  setAllHeadingsCollapsed,
  type HeadingFoldingAction,
  type HeadingFoldingState,
  type HeadingSection,
} from './wysiwygHeadingFolding';

export {
  applyHeadingInWysiwyg,
  convertNestedListItemToChildBlock,
  createHeadingFoldingPlugin,
  findFoldableHeadingSections,
  findOutermostHeadingSectionContainingSelection,
  hasFoldableHeadings,
  HEADING_FOLDING_PLUGIN_KEY,
  HeadingFolding,
  indentBlockIntoPrecedingListItem,
  isSelectionInsideHeadingSection,
  ListBlockNesting,
  outdentBlockFromListItem,
  setAllHeadingsCollapsed,
  type HeadingFoldingAction,
  type HeadingFoldingState,
  type HeadingSection,
};

const NESTED_LIST_NODE_TYPES = new Set([
  'bulletList',
  'orderedList',
  'taskList',
]);

export interface InspectableListNode {
  childCount: number;
  child: (index: number) => {
    type: { name: string };
    childCount: number;
  };
}

/**
 * listItem ノード直下（先頭段落より後ろ）に配置された折りたたみ対象の子要素数を数える。
 * ネストされたリスト（bullet / ordered / task）は直下の項目数を加算し、
 * 見出し・段落・引用・コードブロック・表・画像などのブロックは 1 件として数える。
 */
export const countNestedListItems = (node: InspectableListNode): number => {
  let count = 0;
  for (let i = 1; i < node.childCount; i += 1) {
    const child = node.child(i);
    if (NESTED_LIST_NODE_TYPES.has(child.type.name)) {
      count += child.childCount;
    } else {
      count += 1;
    }
  }
  return count;
};

/** ドキュメント内に折りたたみ可能な listItem が 1 つ以上存在するか判定する。 */
export const hasCollapsibleListItems = (doc: ProseMirrorNode): boolean => {
  let found = false;
  doc.descendants((node) => {
    if (found) return false;
    if (node.type.name === 'listItem' && countNestedListItems(node) > 0) {
      found = true;
      return false;
    }
    return true;
  });
  return found;
};

/**
 * ドキュメント内に折りたたみ可能なトグル（箇条書き・番号付きリストまたは H1〜H3 見出し）が
 * 1 つ以上存在するか判定する。
 */
export const hasCollapsibleToggles = (doc: ProseMirrorNode): boolean =>
  hasCollapsibleListItems(doc) || hasFoldableHeadings(doc);

/**
 * 選択範囲が折りたたまれた listItem の子ブロック領域（先頭段落より後ろ）に入っているか判定する。
 */
export const isSelectionInsideCollapsedChildren = (
  selectionFrom: number,
  selectionTo: number,
  nodePos: number,
  firstChildSize: number,
  nodeSize: number,
): boolean => {
  const hiddenStart = nodePos + 1 + firstChildSize;
  const nodeEnd = nodePos + nodeSize;
  if (hiddenStart >= nodeEnd) return false;
  return (
    (selectionFrom >= hiddenStart && selectionFrom < nodeEnd) ||
    (selectionTo > hiddenStart && selectionTo <= nodeEnd)
  );
};

export interface CollapsibleListStorage {
  listeners: Set<(collapsed: boolean) => void>;
  setAllCollapsed: (collapsed: boolean) => void;
}

/**
 * エディタ内のすべての折りたたみ可能要素（listItem および H1〜H3 見出し）を
 * 一括展開 / 一括折りたたみする。
 * 全閉じ時にカーソルが折りたたみ対象内にある場合は、最上位の親見出しまたは
 * 親 listItem の先頭段落へ退避させる。
 */
export const setAllCollapsibleLists = (
  editor: {
    state: EditorState;
    view: { dispatch: (tr: Transaction) => void };
    storage: Record<string, unknown>;
  },
  collapsed: boolean,
): void => {
  const storage = editor.storage.listItem as CollapsibleListStorage | undefined;
  const tr = editor.state.tr;

  if (collapsed) {
    const { $from, from, to } = editor.state.selection;
    let listOwnerPos = Infinity;
    let listTargetPos: number | null = null;

    for (let d = 1; d <= $from.depth; d += 1) {
      const node = $from.node(d);
      if (
        node.type.name === 'listItem' &&
        countNestedListItems(node) > 0 &&
        $from.depth >= d &&
        $from.index(d) >= 1
      ) {
        if (node.firstChild) {
          listOwnerPos = $from.before(d);
          listTargetPos = $from.start(d) + node.firstChild.nodeSize - 1;
        }
        break;
      }
    }

    const headingSection = findOutermostHeadingSectionContainingSelection(
      editor.state.doc,
      from,
      to,
    );
    const headingOwnerPos = headingSection
      ? headingSection.headingPos
      : Infinity;
    const headingTargetPos = headingSection
      ? headingSection.headingEnd - 1
      : null;

    let safeTargetPos: number | null = null;
    if (headingTargetPos !== null && headingOwnerPos < listOwnerPos) {
      safeTargetPos = headingTargetPos;
    } else if (listTargetPos !== null) {
      safeTargetPos = listTargetPos;
    } else if (headingTargetPos !== null) {
      safeTargetPos = headingTargetPos;
    }

    if (safeTargetPos !== null) {
      tr.setSelection(
        TextSelection.near(editor.state.doc.resolve(safeTargetPos)),
      );
    }
  }

  tr.setMeta(HEADING_FOLDING_PLUGIN_KEY, {
    type: 'setAll',
    collapsed,
  } satisfies HeadingFoldingAction);
  editor.view.dispatch(tr);

  if (storage && typeof storage.setAllCollapsed === 'function') {
    storage.setAllCollapsed(collapsed);
  }
};

const CHEVRON_SVG_NS = 'http://www.w3.org/2000/svg';

const createChevronSvg = (ownerDoc: Document): SVGSVGElement => {
  const svg = ownerDoc.createElementNS(CHEVRON_SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 12 12');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('atlas-list-toggle-icon');

  const path = ownerDoc.createElementNS(CHEVRON_SVG_NS, 'path');
  path.setAttribute('d', 'M4.25 2.5L7.75 6L4.25 9.5');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.7');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');

  svg.appendChild(path);
  return svg;
};

const isDomNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && 'nodeType' in value;

/**
 * 箇条書き（ul）・番号付きリスト（ol）の ListItem に、
 * Markdown 本文を変更しないビューワー専用の折りたたみトグルを付与する拡張。
 */
export const CollapsibleListItem = ListItem.extend<
  Record<string, never>,
  CollapsibleListStorage
>({
  addStorage() {
    const listeners = new Set<(collapsed: boolean) => void>();
    return {
      listeners,
      setAllCollapsed(collapsed: boolean) {
        listeners.forEach((listener) => listener(collapsed));
      },
    };
  },

  addNodeView() {
    const storage = this.storage;

    return ({ node, view, editor, getPos }) => {
      const ownerDoc = view.dom.ownerDocument ?? document;
      let currentNode = node;
      let isCollapsed = false;

      const dom = ownerDoc.createElement('li');
      dom.className = 'atlas-list-item';

      const toggleButton = ownerDoc.createElement('button');
      toggleButton.type = 'button';
      toggleButton.className = 'atlas-list-toggle';
      toggleButton.contentEditable = 'false';
      toggleButton.tabIndex = -1;
      toggleButton.appendChild(createChevronSvg(ownerDoc));

      const contentDOM = ownerDoc.createElement('div');
      contentDOM.className = 'atlas-list-item-content';

      const collapsedBadge = ownerDoc.createElement('button');
      collapsedBadge.type = 'button';
      collapsedBadge.className = 'atlas-list-collapsed-badge';
      collapsedBadge.contentEditable = 'false';
      collapsedBadge.tabIndex = -1;

      dom.appendChild(toggleButton);
      dom.appendChild(contentDOM);
      dom.appendChild(collapsedBadge);

      const syncUI = () => {
        const nestedCount = countNestedListItems(currentNode);
        const hasChildren = nestedCount > 0;
        if (!hasChildren && isCollapsed) {
          isCollapsed = false;
        }

        dom.dataset.hasChildren = hasChildren ? 'true' : 'false';
        dom.dataset.collapsed = hasChildren && isCollapsed ? 'true' : 'false';

        toggleButton.setAttribute('aria-expanded', String(!isCollapsed));
        toggleButton.setAttribute(
          'aria-label',
          isCollapsed ? '子リストを展開' : '子リストを折りたたむ',
        );
        toggleButton.title = isCollapsed ? '展開する' : '折りたたむ';

        collapsedBadge.textContent = `${nestedCount}件を展開`;
        collapsedBadge.setAttribute(
          'aria-label',
          `折りたたまれた${nestedCount}件を展開`,
        );
      };

      const preventFocusSteal = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
      };

      const handleToggleClick = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (countNestedListItems(currentNode) === 0) return;
        isCollapsed = !isCollapsed;
        syncUI();
      };

      const handleBadgeClick = (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isCollapsed) return;
        isCollapsed = false;
        syncUI();
      };

      const handleBulkCollapse = (collapsed: boolean) => {
        if (collapsed && countNestedListItems(currentNode) === 0) return;
        if (isCollapsed === collapsed) return;
        isCollapsed = collapsed;
        syncUI();
      };

      const handleSelectionUpdate = () => {
        if (!isCollapsed || !currentNode.firstChild) return;
        const pos = typeof getPos === 'function' ? getPos() : undefined;
        if (typeof pos !== 'number') return;

        const { from, to } = editor.state.selection;
        if (
          isSelectionInsideCollapsedChildren(
            from,
            to,
            pos,
            currentNode.firstChild.nodeSize,
            currentNode.nodeSize,
          )
        ) {
          isCollapsed = false;
          syncUI();
        }
      };

      toggleButton.addEventListener('mousedown', preventFocusSteal);
      toggleButton.addEventListener('click', handleToggleClick);
      collapsedBadge.addEventListener('mousedown', preventFocusSteal);
      collapsedBadge.addEventListener('click', handleBadgeClick);
      editor.on('selectionUpdate', handleSelectionUpdate);
      storage?.listeners?.add(handleBulkCollapse);

      syncUI();

      return {
        dom,
        contentDOM,
        update(updatedNode) {
          if (updatedNode.type !== currentNode.type) return false;
          currentNode = updatedNode;
          syncUI();
          return true;
        },
        stopEvent(event) {
          const target = event.target;
          if (!isDomNode(target)) return false;
          return (
            toggleButton.contains(target) || collapsedBadge.contains(target)
          );
        },
        ignoreMutation(mutation) {
          if (mutation.type === 'selection') return false;
          if (mutation.target === dom && mutation.type === 'attributes') {
            return true;
          }
          return !contentDOM.contains(mutation.target);
        },
        destroy() {
          toggleButton.removeEventListener('mousedown', preventFocusSteal);
          toggleButton.removeEventListener('click', handleToggleClick);
          collapsedBadge.removeEventListener('mousedown', preventFocusSteal);
          collapsedBadge.removeEventListener('click', handleBadgeClick);
          editor.off('selectionUpdate', handleSelectionUpdate);
          storage?.listeners?.delete(handleBulkCollapse);
        },
      };
    };
  },
});

export interface WysiwygSlashCommandItem {
  id:
    | 'h1'
    | 'h2'
    | 'h3'
    | 'todo'
    | 'bullet'
    | 'number'
    | 'quote'
    | 'code'
    | 'table'
    | 'divider'
    | 'image';
  label: string;
  description: string;
  keywords: readonly string[];
  badge: string;
}

export const WYSIWYG_SLASH_COMMANDS: readonly WysiwygSlashCommandItem[] = [
  {
    id: 'h1',
    label: '見出し 1',
    description: '大見出し',
    keywords: ['h1', 'heading1', 'title', '見出し', 'みだし'],
    badge: 'H1',
  },
  {
    id: 'h2',
    label: '見出し 2',
    description: '中見出し',
    keywords: ['h2', 'heading2', 'section', '見出し', 'みだし'],
    badge: 'H2',
  },
  {
    id: 'h3',
    label: '見出し 3',
    description: '小見出し',
    keywords: ['h3', 'heading3', 'subsection', '見出し', 'みだし'],
    badge: 'H3',
  },
  {
    id: 'todo',
    label: 'チェックリスト',
    description: 'ToDo チェックボックス',
    keywords: ['todo', 'task', 'check', 'checkbox', 'チェック', 'タスク'],
    badge: '☑',
  },
  {
    id: 'bullet',
    label: '箇条書き',
    description: '箇条書きリスト',
    keywords: ['bullet', 'ul', 'list', '箇条書き', 'リスト'],
    badge: '•',
  },
  {
    id: 'number',
    label: '番号付きリスト',
    description: '連番リスト',
    keywords: ['number', 'ol', 'ordered', '番号', '連番'],
    badge: '1.',
  },
  {
    id: 'quote',
    label: '引用',
    description: '引用ブロック',
    keywords: ['quote', 'blockquote', '引用', 'いんよう'],
    badge: '>',
  },
  {
    id: 'code',
    label: 'コードブロック',
    description: '複数行コード',
    keywords: ['code', 'pre', 'snippet', 'コード'],
    badge: '</>',
  },
  {
    id: 'table',
    label: 'テーブル',
    description: '表 (3列 × 3行)',
    keywords: ['table', 'grid', 'テーブル', '表'],
    badge: '⊞',
  },
  {
    id: 'divider',
    label: '区切り線',
    description: '水平線',
    keywords: ['divider', 'hr', 'line', 'separator', '区切り', '線'],
    badge: '—',
  },
  {
    id: 'image',
    label: '画像を挿入',
    description: '画像ファイルを選択してアップロード',
    keywords: ['image', 'img', 'photo', 'picture', '画像', '写真'],
    badge: '🖼',
  },
] as const;

export interface CreateWysiwygExtensionsOptions {
  placeholder?: string;
}

/**
 * Tiptap WYSIWYG エディタおよび MarkdownManager で共通利用する拡張構成を返す。
 * Atlas の MarkdownPreview / Notion 変換と互換性の高い純粋な Markdown 構文に絞る。
 */
export const createWysiwygExtensions = (
  options?: CreateWysiwygExtensionsOptions,
): AnyExtension[] => {
  const extensions: AnyExtension[] = [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      listItem: false,
      underline: false,
      link: {
        openOnClick: false,
        autolink: true,
        linkOnPaste: true,
        protocols: ['http', 'https', 'mailto'],
        HTMLAttributes: {
          rel: 'noopener noreferrer nofollow',
          target: '_blank',
        },
      },
    }),
    CollapsibleListItem,
    HeadingFolding,
    ListBlockNesting,
    TaskList,
    TaskItem.configure({
      nested: true,
    }),
    TableKit.configure({
      table: {
        resizable: false,
      },
    }),
    Image.configure({
      allowBase64: false,
      inline: false,
    }),
    Markdown.configure({
      markedOptions: {
        gfm: true,
        breaks: true,
      },
      indentation: {
        style: 'space',
        size: 2,
      },
    }),
  ];

  if (options?.placeholder) {
    extensions.push(
      Placeholder.configure({
        placeholder: options.placeholder,
      }),
    );
  }

  return extensions;
};

/**
 * Tiptap からシリアライズされた Markdown を保存用に正規化する。
 * - 改行コードを LF に統一
 * - フェンスコードブロック外の 3 連続以上の改行を空行 1 行 (\n\n) へ圧縮
 * - 非改行スペースや空白のみの空ドキュメントを空文字へ正規化
 */
export const normalizeWysiwygMarkdown = (markdown: string): string => {
  const normalized = normalizeLineEndings(markdown).replace(/\u00a0/g, ' ');
  if (!normalized.trim()) return '';

  const lines = normalized.split('\n');
  const out: string[] = [];
  let inFence = false;
  let consecutiveBlankLines = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      consecutiveBlankLines = 0;
      out.push(line);
      continue;
    }

    if (!inFence && trimmed === '') {
      consecutiveBlankLines += 1;
      if (consecutiveBlankLines <= 1) {
        out.push('');
      }
      continue;
    }

    consecutiveBlankLines = 0;
    out.push(line);
  }

  return out.join('\n').replace(/^\n+|\n+$/g, '');
};

/** クエリ文字列で WYSIWYG 用スラッシュコマンド候補を絞り込む。 */
export const filterWysiwygSlashCommands = (
  query: string,
  commands: readonly WysiwygSlashCommandItem[] = WYSIWYG_SLASH_COMMANDS,
): WysiwygSlashCommandItem[] => {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...commands];

  return commands.filter(
    (cmd) =>
      cmd.id.toLowerCase().includes(normalized) ||
      cmd.label.toLowerCase().includes(normalized) ||
      cmd.description.toLowerCase().includes(normalized) ||
      cmd.keywords.some((kw) => kw.toLowerCase().includes(normalized)),
  );
};

const SAFE_LINK_PROTOCOL_REGEX = /^(?:https?:\/\/|mailto:)/i;

/** リンク挿入ダイアログで許可する安全な URL かを判定する。 */
export const normalizeSafeLinkUrl = (rawUrl: string): string | null => {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (SAFE_LINK_PROTOCOL_REGEX.test(trimmed)) {
    return trimmed;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return null;
  }
  return `https://${trimmed}`;
};
