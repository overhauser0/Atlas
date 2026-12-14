// atlas-server/src/utils/notionBlocksToMarkdown.ts

export interface NotionRichTextAnnotations {
  bold?: boolean;
  italic?: boolean;
  strikethrough?: boolean;
  underline?: boolean;
  code?: boolean;
}

export interface NotionRichTextLike {
  type?: string;
  plain_text?: string;
  href?: string | null;
  annotations?: NotionRichTextAnnotations;
  text?: {
    content?: string;
    link?: { url?: string } | null;
  };
  equation?: {
    expression?: string;
  };
}

export interface NotionBlockLike {
  id?: string;
  type?: string;
  has_children?: boolean;
  children_blocks?: NotionBlockLike[];
  [key: string]: unknown;
}

const LIST_BLOCK_TYPES = new Set([
  'bulleted_list_item',
  'numbered_list_item',
  'to_do',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getBlockContent = (
  block: NotionBlockLike,
): Record<string, unknown> | null => {
  if (!block.type) return null;
  const raw = block[block.type];
  return isRecord(raw) ? raw : null;
};

const getRichTextArray = (
  content: Record<string, unknown> | null,
  field = 'rich_text',
): NotionRichTextLike[] => {
  if (!content) return [];
  const raw = content[field];
  return Array.isArray(raw) ? (raw as NotionRichTextLike[]) : [];
};

const wrapInlineCode = (text: string): string => {
  const longestBackticks = Math.max(
    0,
    ...(text.match(/`+/g) ?? []).map((match) => match.length),
  );
  const fence = '`'.repeat(longestBackticks + 1);
  const needsPadding = text.startsWith('`') || text.endsWith('`');
  return needsPadding ? `${fence} ${text} ${fence}` : `${fence}${text}${fence}`;
};

const wrapWithPreservedWhitespace = (
  text: string,
  marker: string,
): string => {
  const match = text.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!match || !match[2]) return text;
  const [, leading, core, trailing] = match;
  return `${leading}${marker}${core}${marker}${trailing}`;
};

const formatRichTextItem = (item: NotionRichTextLike): string => {
  if (item.type === 'equation' && item.equation?.expression) {
    return `$${item.equation.expression}$`;
  }

  const rawText = item.plain_text ?? item.text?.content ?? '';
  if (!rawText) return '';

  const annotations = item.annotations ?? {};
  const href = item.href ?? item.text?.link?.url ?? null;

  let formatted = rawText;
  if (annotations.code) {
    formatted = wrapInlineCode(formatted);
  } else {
    if (annotations.bold) {
      formatted = wrapWithPreservedWhitespace(formatted, '**');
    }
    if (annotations.italic) {
      formatted = wrapWithPreservedWhitespace(formatted, '*');
    }
    if (annotations.strikethrough) {
      formatted = wrapWithPreservedWhitespace(formatted, '~~');
    }
  }

  if (href && /^https?:\/\//i.test(href)) {
    return `[${formatted}](${href})`;
  }
  return formatted;
};

/** Notion の rich_text 配列をインライン Markdown 文字列へ変換する。 */
export const convertRichTextToMarkdown = (
  items: NotionRichTextLike[] | undefined,
): string => {
  if (!Array.isArray(items) || items.length === 0) return '';
  return items.map(formatRichTextItem).join('');
};

const extractMediaUrl = (content: Record<string, unknown> | null): string => {
  if (!content) return '';
  const type = typeof content.type === 'string' ? content.type : '';
  if (type === 'external' && isRecord(content.external)) {
    return typeof content.external.url === 'string' ? content.external.url : '';
  }
  if (type === 'file' && isRecord(content.file)) {
    return typeof content.file.url === 'string' ? content.file.url : '';
  }
  if (typeof content.url === 'string') {
    return content.url;
  }
  return '';
};

const prefixLines = (text: string, prefix: string): string =>
  text
    .split('\n')
    .map((line) => (line ? `${prefix}${line}` : prefix.trimEnd()))
    .join('\n');

const escapeTableCell = (text: string): string =>
  text.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');

const formatTableBlock = (block: NotionBlockLike): string => {
  const rows = (block.children_blocks ?? []).filter(
    (child) => child.type === 'table_row',
  );
  if (rows.length === 0) return '';

  const matrix = rows.map((row) => {
    const content = getBlockContent(row);
    const cells = Array.isArray(content?.cells) ? content.cells : [];
    return cells.map((cell) =>
      escapeTableCell(
        convertRichTextToMarkdown(
          Array.isArray(cell) ? (cell as NotionRichTextLike[]) : [],
        ),
      ),
    );
  });

  const colCount = Math.max(...matrix.map((row) => row.length), 0);
  if (colCount === 0) return '';

  const normalizeRow = (row: string[]) => {
    const padded = Array.from({ length: colCount }, (_, idx) => row[idx] ?? '');
    return `| ${padded.join(' | ')} |`;
  };

  const lines = [
    normalizeRow(matrix[0]),
    `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`,
    ...matrix.slice(1).map(normalizeRow),
  ];

  return lines.join('\n');
};

const formatCodeBlock = (content: Record<string, unknown> | null): string => {
  const codeText = getRichTextArray(content)
    .map((item) => item.plain_text ?? item.text?.content ?? '')
    .join('');
  const rawLanguage =
    typeof content?.language === 'string' ? content.language.trim() : '';
  const language =
    rawLanguage && rawLanguage.toLowerCase() !== 'plain text'
      ? rawLanguage
      : '';
  const longestFence = Math.max(
    2,
    ...(codeText.match(/`{3,}/g) ?? []).map((match) => match.length),
  );
  const fence = '`'.repeat(longestFence + 1);
  return `${fence}${language}\n${codeText}\n${fence}`;
};

export interface NotionBlocksToMarkdownOptions {
  /**
   * image ブロックの URL を変換するフック。
   * null を返すと画像取得失敗フォールバック文字列を出力する。
   */
  resolveImageUrl?: (block: NotionBlockLike, rawUrl: string) => string | null;
}

export interface NotionFileImageTarget {
  block: NotionBlockLike;
  url: string;
  caption: string;
}

/** ネストを含む Notion ブロック配列から、期限付き Notion ホスト画像（type === 'file'）のみを抽出する。 */
export const collectNotionFileImageBlocks = (
  blocks: NotionBlockLike[],
): NotionFileImageTarget[] => {
  const results: NotionFileImageTarget[] = [];

  const visit = (items: NotionBlockLike[]) => {
    for (const block of items) {
      if (block.type === 'image') {
        const content = getBlockContent(block);
        if (
          content &&
          content.type === 'file' &&
          isRecord(content.file) &&
          typeof content.file.url === 'string' &&
          content.file.url.trim()
        ) {
          const caption = convertRichTextToMarkdown(
            getRichTextArray(content, 'caption'),
          );
          results.push({
            block,
            url: content.file.url.trim(),
            caption,
          });
        }
      }
      if (Array.isArray(block.children_blocks) && block.children_blocks.length > 0) {
        visit(block.children_blocks);
      }
    }
  };

  if (Array.isArray(blocks)) {
    visit(blocks);
  }
  return results;
};

const renderBlocks = (
  blocks: NotionBlockLike[],
  indentLevel: number,
  options?: NotionBlocksToMarkdownOptions,
): string => {
  if (!Array.isArray(blocks) || blocks.length === 0) return '';

  const indent = '  '.repeat(indentLevel);
  const output: Array<{ text: string; isList: boolean }> = [];
  let numberedIndex = 0;

  for (const block of blocks) {
    const type = block.type ?? '';
    const content = getBlockContent(block);
    const children = Array.isArray(block.children_blocks)
      ? block.children_blocks
      : [];

    if (type !== 'numbered_list_item') {
      numberedIndex = 0;
    }

    let rendered = '';
    const isList = LIST_BLOCK_TYPES.has(type);

    switch (type) {
      case 'paragraph': {
        const text = convertRichTextToMarkdown(getRichTextArray(content));
        const childMd = renderBlocks(children, indentLevel + 1, options);
        rendered = [text ? prefixLines(text, indent) : '', childMd]
          .filter(Boolean)
          .join('\n');
        break;
      }

      case 'heading_1':
      case 'heading_2':
      case 'heading_3': {
        const level = type === 'heading_1' ? 1 : type === 'heading_2' ? 2 : 3;
        const text = convertRichTextToMarkdown(getRichTextArray(content));
        const heading = text ? `${indent}${'#'.repeat(level)} ${text}` : '';
        const childMd = renderBlocks(children, indentLevel, options);
        rendered = [heading, childMd].filter(Boolean).join('\n\n');
        break;
      }

      case 'bulleted_list_item': {
        const text = convertRichTextToMarkdown(getRichTextArray(content));
        const line = `${indent}- ${text}`.trimEnd();
        const childMd = renderBlocks(children, indentLevel + 1, options);
        rendered = [line, childMd].filter(Boolean).join('\n');
        break;
      }

      case 'numbered_list_item': {
        numberedIndex += 1;
        const text = convertRichTextToMarkdown(getRichTextArray(content));
        const line = `${indent}${numberedIndex}. ${text}`.trimEnd();
        const childMd = renderBlocks(children, indentLevel + 1, options);
        rendered = [line, childMd].filter(Boolean).join('\n');
        break;
      }

      case 'to_do': {
        const checked = Boolean(content?.checked);
        const text = convertRichTextToMarkdown(getRichTextArray(content));
        const line = `${indent}- [${checked ? 'x' : ' '}] ${text}`.trimEnd();
        const childMd = renderBlocks(children, indentLevel + 1, options);
        rendered = [line, childMd].filter(Boolean).join('\n');
        break;
      }

      case 'toggle': {
        const text = convertRichTextToMarkdown(getRichTextArray(content));
        const line = text ? `${indent}- ${text}` : '';
        const childMd = renderBlocks(children, indentLevel + 1, options);
        rendered = [line, childMd].filter(Boolean).join('\n');
        break;
      }

      case 'quote': {
        const text = convertRichTextToMarkdown(getRichTextArray(content));
        const childMd = renderBlocks(children, 0, options);
        const combined = [text, childMd].filter(Boolean).join('\n\n');
        rendered = combined ? prefixLines(combined, `${indent}> `) : '';
        break;
      }

      case 'callout': {
        const icon =
          isRecord(content?.icon) &&
          content.icon.type === 'emoji' &&
          typeof content.icon.emoji === 'string'
            ? `${content.icon.emoji} `
            : '';
        const text = convertRichTextToMarkdown(getRichTextArray(content));
        const head = `${icon}${text}`.trim();
        const childMd = renderBlocks(children, 0, options);
        const combined = [head, childMd].filter(Boolean).join('\n\n');
        rendered = combined ? prefixLines(combined, `${indent}> `) : '';
        break;
      }

      case 'code': {
        rendered = prefixLines(formatCodeBlock(content), indent);
        break;
      }

      case 'divider': {
        rendered = `${indent}---`;
        break;
      }

      case 'table': {
        const tableMd = formatTableBlock(block);
        rendered = tableMd ? prefixLines(tableMd, indent) : '';
        break;
      }

      case 'equation': {
        const expression =
          typeof content?.expression === 'string' ? content.expression : '';
        rendered = expression
          ? prefixLines(`$$\n${expression}\n$$`, indent)
          : '';
        break;
      }

      case 'bookmark':
      case 'embed':
      case 'link_preview': {
        const url = extractMediaUrl(content);
        const caption = convertRichTextToMarkdown(
          getRichTextArray(content, 'caption'),
        );
        if (url) {
          rendered = `${indent}[${caption || url}](${url})`;
        } else if (caption) {
          rendered = `${indent}${caption}`;
        }
        break;
      }

      case 'image': {
        const rawUrl = extractMediaUrl(content);
        const caption = convertRichTextToMarkdown(
          getRichTextArray(content, 'caption'),
        );
        const resolvedUrl =
          rawUrl && options?.resolveImageUrl
            ? options.resolveImageUrl(block, rawUrl)
            : rawUrl;
        if (resolvedUrl === null) {
          rendered = caption
            ? `${indent}[画像取得失敗: ${caption}]`
            : `${indent}[画像取得失敗]`;
        } else if (resolvedUrl) {
          rendered = `${indent}![${caption}](${resolvedUrl})`;
        } else if (caption) {
          rendered = `${indent}[画像: ${caption}]`;
        }
        break;
      }

      case 'file':
      case 'pdf':
      case 'video':
      case 'audio': {
        const url = extractMediaUrl(content);
        const caption = convertRichTextToMarkdown(
          getRichTextArray(content, 'caption'),
        );
        const name =
          typeof content?.name === 'string' && content.name.trim()
            ? content.name.trim()
            : type;
        if (url) {
          rendered = `${indent}[${caption || name}](${url})`;
        } else if (caption) {
          rendered = `${indent}[${type}: ${caption}]`;
        }
        break;
      }

      case 'child_page': {
        const title =
          typeof content?.title === 'string' ? content.title.trim() : '';
        rendered = title ? `${indent}- ${title}` : '';
        break;
      }

      case 'child_database': {
        const title =
          typeof content?.title === 'string' ? content.title.trim() : '';
        rendered = title ? `${indent}- [Database] ${title}` : '';
        break;
      }

      case 'column_list':
      case 'column':
      case 'synced_block': {
        rendered = renderBlocks(children, indentLevel, options);
        break;
      }

      default: {
        const text = convertRichTextToMarkdown(getRichTextArray(content));
        const childMd = renderBlocks(children, indentLevel + 1, options);
        rendered = [text ? prefixLines(text, indent) : '', childMd]
          .filter(Boolean)
          .join('\n');
        break;
      }
    }

    if (rendered) {
      output.push({ text: rendered, isList });
    }
  }

  let result = '';
  for (let i = 0; i < output.length; i += 1) {
    const current = output[i];
    if (i === 0) {
      result = current.text;
      continue;
    }
    const prev = output[i - 1];
    const separator = prev.isList && current.isList ? '\n' : '\n\n';
    result += `${separator}${current.text}`;
  }

  return result;
};

/** Notion ブロック配列（ネスト含む）を Markdown 文字列へ変換する。 */
export const convertNotionBlocksToMarkdown = (
  blocks: NotionBlockLike[],
  options?: NotionBlocksToMarkdownOptions,
): string => renderBlocks(blocks, 0, options).trim();
