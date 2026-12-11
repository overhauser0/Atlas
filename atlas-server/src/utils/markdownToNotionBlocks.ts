import type { Client } from '@notionhq/client';
import {
  parseMarkdownBlocks,
  parseMarkdownInline,
} from '@atlas/shared/markdown';

export type AppendBlockChild = Parameters<
  Client['blocks']['children']['append']
>[0]['children'][number];

const NOTION_RICH_TEXT_CHUNK_LIMIT = 2000;
const NOTION_MAX_RICH_TEXT_ITEMS = 100;
const NOTION_MAX_TABLE_ROWS = 100;

interface NotionRichTextInput {
  type: 'text';
  text: {
    content: string;
    link?: { url: string };
  };
  annotations?: {
    bold?: boolean;
    italic?: boolean;
    strikethrough?: boolean;
    code?: boolean;
  };
}

type CodeBlockLanguage = Extract<
  AppendBlockChild,
  { type?: 'code' }
>['code']['language'];

const CODE_LANGUAGE_ALIASES: Record<string, CodeBlockLanguage> = {
  ts: 'typescript',
  tsx: 'typescript',
  typescript: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  javascript: 'javascript',
  py: 'python',
  python: 'python',
  sh: 'bash',
  shell: 'shell',
  bash: 'bash',
  zsh: 'bash',
  ps1: 'powershell',
  powershell: 'powershell',
  yml: 'yaml',
  yaml: 'yaml',
  json: 'json',
  md: 'markdown',
  markdown: 'markdown',
  html: 'html',
  css: 'css',
  scss: 'scss',
  sass: 'sass',
  sql: 'sql',
  go: 'go',
  rust: 'rust',
  rs: 'rust',
  java: 'java',
  kotlin: 'kotlin',
  kt: 'kotlin',
  swift: 'swift',
  c: 'c',
  cpp: 'c++',
  'c++': 'c++',
  cs: 'c#',
  csharp: 'c#',
  'c#': 'c#',
  ruby: 'ruby',
  rb: 'ruby',
  php: 'php',
  dockerfile: 'docker',
  docker: 'docker',
  graphql: 'graphql',
  xml: 'xml',
  diff: 'diff',
  mermaid: 'mermaid',
  toml: 'toml',
  text: 'plain text',
  txt: 'plain text',
  plaintext: 'plain text',
  'plain text': 'plain text',
};

const normalizeCodeLanguage = (rawLang: string): CodeBlockLanguage => {
  const key = rawLang.trim().toLowerCase();
  if (!key) return 'plain text';
  return CODE_LANGUAGE_ALIASES[key] ?? 'plain text';
};

/** Notion の rich_text 上限（2000文字）に合わせてテキストを分割する。 */
export const splitTextChunks = (
  text: string,
  maxLength = NOTION_RICH_TEXT_CHUNK_LIMIT,
): string[] => {
  if (!text) return [];
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += maxLength) {
    chunks.push(text.slice(i, i + maxLength));
  }
  return chunks;
};

/** インライン Markdown 記法を Notion rich_text 配列へ変換する。 */
export const buildRichTextFromInlineMarkdown = (
  text: string,
): NotionRichTextInput[] => {
  if (!text) return [];

  const items: NotionRichTextInput[] = [];
  const pushSegment = (
    value: string,
    opts?: {
      annotations?: NotionRichTextInput['annotations'];
      url?: string;
    },
  ) => {
    for (const chunk of splitTextChunks(value)) {
      const item: NotionRichTextInput = {
        type: 'text',
        text: opts?.url
          ? { content: chunk, link: { url: opts.url } }
          : { content: chunk },
      };
      if (opts?.annotations) {
        item.annotations = opts.annotations;
      }
      items.push(item);
    }
  };

  for (const token of parseMarkdownInline(text)) {
    switch (token.type) {
      case 'code':
        pushSegment(token.value, { annotations: { code: true } });
        break;
      case 'strong':
        pushSegment(token.value, { annotations: { bold: true } });
        break;
      case 'strike':
        pushSegment(token.value, { annotations: { strikethrough: true } });
        break;
      case 'em':
        pushSegment(token.value, { annotations: { italic: true } });
        break;
      case 'link':
        pushSegment(token.label, { url: token.href });
        break;
      case 'autolink':
        pushSegment(token.href, { url: token.href });
        break;
      case 'text':
        pushSegment(token.value);
        break;
    }
  }

  // Notion API の 1 ブロックあたり rich_text 要素上限 (100) に収める
  if (items.length <= NOTION_MAX_RICH_TEXT_ITEMS) {
    return items;
  }

  const head = items.slice(0, NOTION_MAX_RICH_TEXT_ITEMS - 1);
  const tailText = items
    .slice(NOTION_MAX_RICH_TEXT_ITEMS - 1)
    .map((i) => i.text.content)
    .join('');
  return [
    ...head,
    {
      type: 'text',
      text: { content: tailText.slice(0, NOTION_RICH_TEXT_CHUNK_LIMIT) },
    },
  ];
};

/**
 * Markdown 文字列を Notion API (blocks.children.append) 互換のブロック配列へ変換する。
 */
export const convertMarkdownToNotionBlocks = (
  markdown: string,
): AppendBlockChild[] => {
  if (!markdown.trim()) return [];

  const parsedBlocks = parseMarkdownBlocks(markdown);
  const blocks: AppendBlockChild[] = [];

  for (const block of parsedBlocks) {
    switch (block.type) {
      case 'empty':
        break;

      case 'code': {
        const chunks = block.code ? splitTextChunks(block.code) : [''];
        blocks.push({
          object: 'block',
          type: 'code',
          code: {
            language: normalizeCodeLanguage(block.lang),
            rich_text: chunks
              .slice(0, NOTION_MAX_RICH_TEXT_ITEMS)
              .map((chunk) => ({
                type: 'text' as const,
                text: { content: chunk },
              })),
          },
        });
        break;
      }

      case 'table': {
        const tableWidth = Math.max(
          block.headers.length,
          ...block.rows.map((row) => row.length),
        );
        if (tableWidth > 0) {
          const allRows = [block.headers, ...block.rows].slice(
            0,
            NOTION_MAX_TABLE_ROWS,
          );
          blocks.push({
            object: 'block',
            type: 'table',
            table: {
              table_width: tableWidth,
              has_column_header: true,
              has_row_header: false,
              children: allRows.map((row) => ({
                object: 'block' as const,
                type: 'table_row' as const,
                table_row: {
                  cells: Array.from({ length: tableWidth }, (_, colIdx) =>
                    buildRichTextFromInlineMarkdown(row[colIdx] ?? ''),
                  ),
                },
              })),
            },
          });
        }
        break;
      }

      case 'hr':
        blocks.push({
          object: 'block',
          type: 'divider',
          divider: {},
        });
        break;

      case 'heading': {
        const richText = buildRichTextFromInlineMarkdown(block.text);
        if (block.level === 1) {
          blocks.push({
            object: 'block',
            type: 'heading_1',
            heading_1: { rich_text: richText },
          });
        } else if (block.level === 2) {
          blocks.push({
            object: 'block',
            type: 'heading_2',
            heading_2: { rich_text: richText },
          });
        } else {
          blocks.push({
            object: 'block',
            type: 'heading_3',
            heading_3: { rich_text: richText },
          });
        }
        break;
      }

      case 'checklist':
        blocks.push({
          object: 'block',
          type: 'to_do',
          to_do: {
            checked: block.checked,
            rich_text: buildRichTextFromInlineMarkdown(block.label),
          },
        });
        break;

      case 'blockquote':
        blocks.push({
          object: 'block',
          type: 'quote',
          quote: {
            rich_text: buildRichTextFromInlineMarkdown(block.lines.join('\n')),
          },
        });
        break;

      case 'ul':
        blocks.push({
          object: 'block',
          type: 'bulleted_list_item',
          bulleted_list_item: {
            rich_text: buildRichTextFromInlineMarkdown(block.text),
          },
        });
        break;

      case 'ol':
        blocks.push({
          object: 'block',
          type: 'numbered_list_item',
          numbered_list_item: {
            rich_text: buildRichTextFromInlineMarkdown(block.text),
          },
        });
        break;

      case 'paragraph':
        blocks.push({
          object: 'block',
          type: 'paragraph',
          paragraph: {
            rich_text: buildRichTextFromInlineMarkdown(block.text),
          },
        });
        break;
    }
  }

  return blocks;
};
