import type { Client } from '@notionhq/client';

export type AppendBlockChild = Parameters<
  Client['blocks']['children']['append']
>[0]['children'][number];

const NOTION_RICH_TEXT_CHUNK_LIMIT = 2000;
const NOTION_MAX_RICH_TEXT_ITEMS = 100;
const NOTION_MAX_TABLE_ROWS = 100;

const CHECKLIST_BLOCK_REGEX =
  /^([ \t]*)[-*+][ \t\u3000]+\[([ xX])\](?:[ \t\u3000]+(.*))?$/;
const UL_REGEX = /^([ \t]*)[-*+][ \t\u3000]+(.+)$/;
const OL_REGEX = /^([ \t]*)(\d+)[.)][ \t\u3000]+(.+)$/;
const HEADING_REGEX =
  /^[ \t]*(#{1,6})[ \t\u3000]+(.+?)(?:[ \t]+#+)?[ \t]*$/;
const BLOCKQUOTE_REGEX = /^[ \t]*>[ \t\u3000]?(.*)$/;
const HR_REGEX = /^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const TABLE_SEP_REGEX =
  /^\|?(?:[ \t]*:?-{3,}:?[ \t]*\|)+[ \t]*:?-{3,}:?[ \t]*\|?$/;

const INLINE_TOKEN_REGEX =
  /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>]+)/g;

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

const normalizeLineEndings = (text: string): string =>
  text.replace(/\r\n?/g, '\n');

const splitChunks = (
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

const splitTableRow = (row: string): string[] =>
  row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());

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
    for (const chunk of splitChunks(value)) {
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

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  const regex = new RegExp(INLINE_TOKEN_REGEX.source, 'g');

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      pushSegment(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      pushSegment(token.slice(1, -1), { annotations: { code: true } });
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      pushSegment(token.slice(2, -2), { annotations: { bold: true } });
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      pushSegment(token.slice(2, -2), { annotations: { strikethrough: true } });
    } else if (token.startsWith('*') && token.endsWith('*')) {
      pushSegment(token.slice(1, -1), { annotations: { italic: true } });
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (linkMatch) {
        pushSegment(linkMatch[1], { url: linkMatch[2] });
      } else {
        pushSegment(token);
      }
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      pushSegment(token, { url: token });
    } else {
      pushSegment(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    pushSegment(text.slice(lastIndex));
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

  const lines = normalizeLineEndings(markdown).split('\n');
  const blocks: AppendBlockChild[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const rawLang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i += 1;
      }
      const codeText = codeLines.join('\n');
      const chunks = codeText ? splitChunks(codeText) : [''];
      blocks.push({
        object: 'block',
        type: 'code',
        code: {
          language: normalizeCodeLanguage(rawLang),
          rich_text: chunks
            .slice(0, NOTION_MAX_RICH_TEXT_ITEMS)
            .map((chunk) => ({
              type: 'text' as const,
              text: { content: chunk },
            })),
        },
      });
      continue;
    }

    // Markdown table
    if (
      line.includes('|') &&
      i + 1 < lines.length &&
      TABLE_SEP_REGEX.test(lines[i + 1].trim())
    ) {
      const headers = splitTableRow(line);
      const dataRows: string[][] = [];
      i += 2;
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        lines[i].includes('|')
      ) {
        dataRows.push(splitTableRow(lines[i]));
        i += 1;
      }

      const tableWidth = Math.max(
        headers.length,
        ...dataRows.map((row) => row.length),
      );
      if (tableWidth > 0) {
        const allRows = [headers, ...dataRows].slice(0, NOTION_MAX_TABLE_ROWS);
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
      continue;
    }

    // Empty line (ブロック区切りとしてスキップ)
    if (line.trim() === '') {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (HR_REGEX.test(line)) {
      blocks.push({
        object: 'block',
        type: 'divider',
        divider: {},
      });
      i += 1;
      continue;
    }

    // Headings (H1 - H6; Notion は H1〜H3 のため H4〜H6 は heading_3 に丸める)
    const headingMatch = line.match(HEADING_REGEX);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const richText = buildRichTextFromInlineMarkdown(headingMatch[2]);
      if (level === 1) {
        blocks.push({
          object: 'block',
          type: 'heading_1',
          heading_1: { rich_text: richText },
        });
      } else if (level === 2) {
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
      i += 1;
      continue;
    }

    // Checklist item
    const checklistMatch = line.match(CHECKLIST_BLOCK_REGEX);
    if (checklistMatch) {
      blocks.push({
        object: 'block',
        type: 'to_do',
        to_do: {
          checked: checklistMatch[2].toLowerCase() === 'x',
          rich_text: buildRichTextFromInlineMarkdown(checklistMatch[3] ?? ''),
        },
      });
      i += 1;
      continue;
    }

    // Blockquote (連続行を1つの quote ブロックへ集約)
    const quoteMatch = line.match(BLOCKQUOTE_REGEX);
    if (quoteMatch) {
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const m = lines[i].match(BLOCKQUOTE_REGEX);
        if (!m) break;
        quoteLines.push(m[1]);
        i += 1;
      }
      blocks.push({
        object: 'block',
        type: 'quote',
        quote: {
          rich_text: buildRichTextFromInlineMarkdown(quoteLines.join('\n')),
        },
      });
      continue;
    }

    // Unordered list
    const ulMatch = line.match(UL_REGEX);
    if (ulMatch) {
      blocks.push({
        object: 'block',
        type: 'bulleted_list_item',
        bulleted_list_item: {
          rich_text: buildRichTextFromInlineMarkdown(ulMatch[2]),
        },
      });
      i += 1;
      continue;
    }

    // Ordered list
    const olMatch = line.match(OL_REGEX);
    if (olMatch) {
      blocks.push({
        object: 'block',
        type: 'numbered_list_item',
        numbered_list_item: {
          rich_text: buildRichTextFromInlineMarkdown(olMatch[3]),
        },
      });
      i += 1;
      continue;
    }

    // Paragraph
    blocks.push({
      object: 'block',
      type: 'paragraph',
      paragraph: {
        rich_text: buildRichTextFromInlineMarkdown(line),
      },
    });
    i += 1;
  }

  return blocks;
};
