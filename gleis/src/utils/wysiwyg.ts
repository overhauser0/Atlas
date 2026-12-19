// gleis/src/utils/wysiwyg.ts

import type { AnyExtension } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import { normalizeLineEndings } from '@atlas/shared/markdown';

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
