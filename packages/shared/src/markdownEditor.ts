// packages/shared/src/markdownEditor.ts

export interface TextEditResult {
  nextValue: string;
  selectionStart: number;
  selectionEnd: number;
}

export interface SlashQueryMatch {
  /** スラッシュ `/` 自体の文字インデックス */
  start: number;
  /** カーソル位置（クエリ末尾）の文字インデックス */
  end: number;
  /** `/` の直後からカーソルまでの絞り込み文字列 */
  query: string;
}

export interface SlashCommandSnippet {
  text: string;
  /** 挿入文字列先頭からの選択開始オフセット */
  cursorStartOffset: number;
  /** 挿入文字列先頭からの選択終了オフセット（省略時は cursorStartOffset と同じ） */
  cursorEndOffset?: number;
}

export interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  keywords: string[];
  badge: string;
  kind: 'snippet' | 'action';
  snippet?: SlashCommandSnippet;
}

const INDENT_UNIT = '  ';
const URL_PATTERN = /^https?:\/\/[^\s<>()]+$/i;
const CHECKLIST_LINE_RE = /^(\s*)([-*+])\s+\[(?: |x|X)\]\s+(.*)$/;
const BULLET_LINE_RE = /^(\s*)([-*+])\s+(.*)$/;
const NUMBERED_LINE_RE = /^(\s*)(\d+)\.\s+(.*)$/;
const QUOTE_LINE_RE = /^(\s*)>\s?(.*)$/;
const SLASH_LINE_START_RE = /^(\s*)\/([^\s/]*)$/;

export const DEFAULT_SLASH_COMMANDS: readonly SlashCommandItem[] = [
  {
    id: 'h1',
    label: '見出し 1',
    description: '大見出し (# )',
    keywords: ['h1', 'heading1', 'title', '見出し', 'みだし'],
    badge: 'H1',
    kind: 'snippet',
    snippet: { text: '# ', cursorStartOffset: 2 },
  },
  {
    id: 'h2',
    label: '見出し 2',
    description: '中見出し (## )',
    keywords: ['h2', 'heading2', 'section', '見出し', 'みだし'],
    badge: 'H2',
    kind: 'snippet',
    snippet: { text: '## ', cursorStartOffset: 3 },
  },
  {
    id: 'h3',
    label: '見出し 3',
    description: '小見出し (### )',
    keywords: ['h3', 'heading3', 'subsection', '見出し', 'みだし'],
    badge: 'H3',
    kind: 'snippet',
    snippet: { text: '### ', cursorStartOffset: 4 },
  },
  {
    id: 'todo',
    label: 'チェックリスト',
    description: 'ToDo リスト (- [ ] )',
    keywords: ['todo', 'task', 'check', 'checkbox', 'チェック', 'タスク'],
    badge: '☑',
    kind: 'snippet',
    snippet: { text: '- [ ] ', cursorStartOffset: 6 },
  },
  {
    id: 'bullet',
    label: '箇条書き',
    description: '箇条書きリスト (- )',
    keywords: ['bullet', 'ul', 'list', '箇条書き', 'リスト'],
    badge: '•',
    kind: 'snippet',
    snippet: { text: '- ', cursorStartOffset: 2 },
  },
  {
    id: 'number',
    label: '番号付きリスト',
    description: '連番リスト (1. )',
    keywords: ['number', 'ol', 'ordered', '番号', '連番'],
    badge: '1.',
    kind: 'snippet',
    snippet: { text: '1. ', cursorStartOffset: 3 },
  },
  {
    id: 'quote',
    label: '引用',
    description: '引用ブロック (> )',
    keywords: ['quote', 'blockquote', '引用', 'いんよう'],
    badge: '>',
    kind: 'snippet',
    snippet: { text: '> ', cursorStartOffset: 2 },
  },
  {
    id: 'code',
    label: 'コードブロック',
    description: '複数行コード (```)',
    keywords: ['code', 'pre', 'snippet', 'コード'],
    badge: '</>',
    kind: 'snippet',
    snippet: { text: '```\n\n```', cursorStartOffset: 4 },
  },
  {
    id: 'table',
    label: 'テーブル',
    description: 'Markdown 表 (2列)',
    keywords: ['table', 'grid', 'テーブル', '表'],
    badge: '⊞',
    kind: 'snippet',
    snippet: {
      text: '| 列1 | 列2 |\n| --- | --- |\n|  |  |',
      cursorStartOffset: 2,
      cursorEndOffset: 4,
    },
  },
  {
    id: 'divider',
    label: '区切り線',
    description: '水平線 (---)',
    keywords: ['divider', 'hr', 'line', 'separator', '区切り', '線'],
    badge: '—',
    kind: 'snippet',
    snippet: { text: '---\n', cursorStartOffset: 4 },
  },
  {
    id: 'link',
    label: 'リンク',
    description: 'リンク記法 ([タイトル](URL))',
    keywords: ['link', 'url', 'href', 'リンク'],
    badge: '🔗',
    kind: 'snippet',
    snippet: {
      text: '[タイトル](https://)',
      cursorStartOffset: 1,
      cursorEndOffset: 5,
    },
  },
  {
    id: 'image',
    label: '画像を挿入',
    description: '画像ファイルを選択してアップロード',
    keywords: ['image', 'img', 'photo', 'picture', '画像', '写真'],
    badge: '🖼',
    kind: 'action',
  },
];

const getLineBounds = (value: string, pos: number) => {
  const safePos = Math.max(0, Math.min(pos, value.length));
  const lineStart = value.lastIndexOf('\n', safePos - 1) + 1;
  const nextNewline = value.indexOf('\n', safePos);
  const lineEnd = nextNewline === -1 ? value.length : nextNewline;
  return { lineStart, lineEnd };
};

const isListOrQuoteLine = (line: string): boolean =>
  CHECKLIST_LINE_RE.test(line) ||
  BULLET_LINE_RE.test(line) ||
  NUMBERED_LINE_RE.test(line) ||
  QUOTE_LINE_RE.test(line);

/**
 * リスト・チェックリスト・引用行での Enter キーによる自動継続／空行終了を計算する。
 * 対象外の場合は null を返し、ブラウザ既定の改行に委ねる。
 */
export const applySmartEnter = (
  value: string,
  selectionStart: number,
  selectionEnd: number,
): TextEditResult | null => {
  if (selectionStart !== selectionEnd) return null;

  const { lineStart, lineEnd } = getLineBounds(value, selectionStart);
  const beforeCursor = value.slice(lineStart, selectionStart);
  const afterCursor = value.slice(selectionStart, lineEnd);
  const fullLine = beforeCursor + afterCursor;

  // チェックリスト
  const checkMatch = fullLine.match(CHECKLIST_LINE_RE);
  if (checkMatch) {
    const [, indent, bullet, content] = checkMatch;
    const markerLen = fullLine.length - content.length;
    if (selectionStart - lineStart < markerLen) return null;
    if (content.trim() === '') {
      const nextValue = value.slice(0, lineStart) + value.slice(lineEnd);
      return { nextValue, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insertion = `\n${indent}${bullet} [ ] `;
    const nextValue =
      value.slice(0, selectionStart) + insertion + value.slice(selectionEnd);
    const nextCursor = selectionStart + insertion.length;
    return { nextValue, selectionStart: nextCursor, selectionEnd: nextCursor };
  }

  // 箇条書きリスト
  const bulletMatch = fullLine.match(BULLET_LINE_RE);
  if (bulletMatch) {
    const [, indent, bullet, content] = bulletMatch;
    const markerLen = fullLine.length - content.length;
    if (selectionStart - lineStart < markerLen) return null;
    if (content.trim() === '') {
      const nextValue = value.slice(0, lineStart) + value.slice(lineEnd);
      return { nextValue, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insertion = `\n${indent}${bullet} `;
    const nextValue =
      value.slice(0, selectionStart) + insertion + value.slice(selectionEnd);
    const nextCursor = selectionStart + insertion.length;
    return { nextValue, selectionStart: nextCursor, selectionEnd: nextCursor };
  }

  // 番号付きリスト
  const numMatch = fullLine.match(NUMBERED_LINE_RE);
  if (numMatch) {
    const [, indent, numStr, content] = numMatch;
    const markerLen = fullLine.length - content.length;
    if (selectionStart - lineStart < markerLen) return null;
    if (content.trim() === '') {
      const nextValue = value.slice(0, lineStart) + value.slice(lineEnd);
      return { nextValue, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const nextNum = Number(numStr) + 1;
    const insertion = `\n${indent}${nextNum}. `;
    const nextValue =
      value.slice(0, selectionStart) + insertion + value.slice(selectionEnd);
    const nextCursor = selectionStart + insertion.length;
    return { nextValue, selectionStart: nextCursor, selectionEnd: nextCursor };
  }

  // 引用ブロック
  const quoteMatch = fullLine.match(QUOTE_LINE_RE);
  if (quoteMatch) {
    const [, indent, content] = quoteMatch;
    const markerLen = fullLine.length - content.length;
    if (selectionStart - lineStart < markerLen) return null;
    if (content.trim() === '') {
      const nextValue = value.slice(0, lineStart) + value.slice(lineEnd);
      return { nextValue, selectionStart: lineStart, selectionEnd: lineStart };
    }
    const insertion = `\n${indent}> `;
    const nextValue =
      value.slice(0, selectionStart) + insertion + value.slice(selectionEnd);
    const nextCursor = selectionStart + insertion.length;
    return { nextValue, selectionStart: nextCursor, selectionEnd: nextCursor };
  }

  return null;
};

/**
 * Tab / Shift+Tab によるインデント増減を計算する（2スペース単位、複数行選択対応）。
 */
export const applyIndent = (
  value: string,
  selectionStart: number,
  selectionEnd: number,
  direction: 'indent' | 'outdent',
): TextEditResult => {
  const { lineStart: firstLineStart, lineEnd: firstLineEnd } = getLineBounds(
    value,
    selectionStart,
  );
  const firstLine = value.slice(firstLineStart, firstLineEnd);

  // 単一カーソルかつ通常行のインデントはカーソル位置へ2スペース挿入
  if (
    selectionStart === selectionEnd &&
    direction === 'indent' &&
    !isListOrQuoteLine(firstLine)
  ) {
    const nextValue =
      value.slice(0, selectionStart) + INDENT_UNIT + value.slice(selectionEnd);
    const nextCursor = selectionStart + INDENT_UNIT.length;
    return { nextValue, selectionStart: nextCursor, selectionEnd: nextCursor };
  }

  // 選択末尾が行頭ちょうどにある場合はその行を含めない
  const effectiveEnd =
    selectionEnd > selectionStart && value[selectionEnd - 1] === '\n'
      ? selectionEnd - 1
      : selectionEnd;
  const { lineEnd: lastLineEnd } = getLineBounds(value, effectiveEnd);

  const block = value.slice(firstLineStart, lastLineEnd);
  const lines = block.split('\n');

  let firstLineDelta = 0;
  let totalDelta = 0;

  const updatedLines = lines.map((line, index) => {
    if (direction === 'indent') {
      const delta = INDENT_UNIT.length;
      if (index === 0) firstLineDelta = delta;
      totalDelta += delta;
      return `${INDENT_UNIT}${line}`;
    }

    // outdent: 先頭のタブ1つ、または最大2スペースを削除
    if (line.startsWith('\t')) {
      if (index === 0) firstLineDelta = -1;
      totalDelta -= 1;
      return line.slice(1);
    }
    const leadingSpaces = line.match(/^ {1,2}/)?.[0].length ?? 0;
    if (leadingSpaces > 0) {
      if (index === 0) firstLineDelta = -leadingSpaces;
      totalDelta -= leadingSpaces;
      return line.slice(leadingSpaces);
    }
    return line;
  });

  const nextValue =
    value.slice(0, firstLineStart) +
    updatedLines.join('\n') +
    value.slice(lastLineEnd);

  const nextStart = Math.max(firstLineStart, selectionStart + firstLineDelta);
  const nextEnd = Math.max(nextStart, selectionEnd + totalDelta);

  return {
    nextValue,
    selectionStart: nextStart,
    selectionEnd: nextEnd,
  };
};

/**
 * 選択テキストを指定マーカー（`**`, `~~`, `` ` `` 等）でトグル囲みする。
 */
export const applyInlineWrap = (
  value: string,
  selectionStart: number,
  selectionEnd: number,
  marker: string,
  placeholder = '',
): TextEditResult => {
  const mLen = marker.length;
  const selected = value.slice(selectionStart, selectionEnd);

  // 選択範囲の外側がすでに同じマーカーで囲まれている場合は解除
  if (
    selectionStart >= mLen &&
    value.slice(selectionStart - mLen, selectionStart) === marker &&
    value.slice(selectionEnd, selectionEnd + mLen) === marker
  ) {
    const nextValue =
      value.slice(0, selectionStart - mLen) +
      selected +
      value.slice(selectionEnd + mLen);
    return {
      nextValue,
      selectionStart: selectionStart - mLen,
      selectionEnd: selectionEnd - mLen,
    };
  }

  // 選択範囲自体がマーカーで囲まれている場合は解除
  if (
    selected.length >= mLen * 2 &&
    selected.startsWith(marker) &&
    selected.endsWith(marker)
  ) {
    const inner = selected.slice(mLen, selected.length - mLen);
    const nextValue =
      value.slice(0, selectionStart) + inner + value.slice(selectionEnd);
    return {
      nextValue,
      selectionStart,
      selectionEnd: selectionStart + inner.length,
    };
  }

  const inner = selected || placeholder;
  const wrapped = `${marker}${inner}${marker}`;
  const nextValue =
    value.slice(0, selectionStart) + wrapped + value.slice(selectionEnd);

  return {
    nextValue,
    selectionStart: selectionStart + mLen,
    selectionEnd: selectionStart + mLen + inner.length,
  };
};

/**
 * Ctrl/Cmd+K による Markdown リンク挿入を行う。
 */
export const applyLinkInsert = (
  value: string,
  selectionStart: number,
  selectionEnd: number,
): TextEditResult => {
  const selected = value.slice(selectionStart, selectionEnd);
  const trimmed = selected.trim();

  if (trimmed && URL_PATTERN.test(trimmed)) {
    const label = 'リンク';
    const insertion = `[${label}](${trimmed})`;
    const nextValue =
      value.slice(0, selectionStart) + insertion + value.slice(selectionEnd);
    return {
      nextValue,
      selectionStart: selectionStart + 1,
      selectionEnd: selectionStart + 1 + label.length,
    };
  }

  if (selected) {
    const urlPlaceholder = 'https://';
    const insertion = `[${selected}](${urlPlaceholder})`;
    const nextValue =
      value.slice(0, selectionStart) + insertion + value.slice(selectionEnd);
    const urlStart = selectionStart + selected.length + 3;
    return {
      nextValue,
      selectionStart: urlStart,
      selectionEnd: urlStart + urlPlaceholder.length,
    };
  }

  const label = 'リンク';
  const insertion = `[${label}](https://)`;
  const nextValue =
    value.slice(0, selectionStart) + insertion + value.slice(selectionEnd);
  return {
    nextValue,
    selectionStart: selectionStart + 1,
    selectionEnd: selectionStart + 1 + label.length,
  };
};

/**
 * テキスト選択中に URL を貼り付けた場合、`[選択テキスト](URL)` へ自動変換する。
 * 対象外の場合は null を返し、通常のペーストに委ねる。
 */
export const applyUrlPaste = (
  value: string,
  selectionStart: number,
  selectionEnd: number,
  pastedText: string,
): TextEditResult | null => {
  if (selectionStart === selectionEnd) return null;
  const trimmedUrl = pastedText.trim();
  if (!URL_PATTERN.test(trimmedUrl)) return null;

  const selected = value.slice(selectionStart, selectionEnd);
  if (!selected.trim() || selected.includes('\n')) return null;
  if (URL_PATTERN.test(selected.trim())) return null;

  const insertion = `[${selected}](${trimmedUrl})`;
  const nextValue =
    value.slice(0, selectionStart) + insertion + value.slice(selectionEnd);
  const nextCursor = selectionStart + insertion.length;
  return {
    nextValue,
    selectionStart: nextCursor,
    selectionEnd: nextCursor,
  };
};

/**
 * 行頭（インデント可）に入力された `/query` を検出する。
 * URL や文中のスラッシュでは発火しない。
 */
export const detectSlashQuery = (
  value: string,
  cursor: number,
): SlashQueryMatch | null => {
  const safeCursor = Math.max(0, Math.min(cursor, value.length));
  const { lineStart } = getLineBounds(value, safeCursor);
  const beforeCursor = value.slice(lineStart, safeCursor);
  const match = beforeCursor.match(SLASH_LINE_START_RE);
  if (!match) return null;

  const indent = match[1];
  const query = match[2];
  return {
    start: lineStart + indent.length,
    end: safeCursor,
    query,
  };
};

/** クエリ文字列でスラッシュコマンド候補を絞り込む。 */
export const filterSlashCommands = (
  commands: readonly SlashCommandItem[],
  query: string,
): SlashCommandItem[] => {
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

/**
 * 検出された `/query` 範囲をスラッシュコマンドのスニペット（または空文字）に置換する。
 */
export const applySlashCommand = (
  value: string,
  range: Pick<SlashQueryMatch, 'start' | 'end'>,
  command: SlashCommandItem,
): TextEditResult => {
  if (command.kind !== 'snippet' || !command.snippet) {
    const nextValue = value.slice(0, range.start) + value.slice(range.end);
    return {
      nextValue,
      selectionStart: range.start,
      selectionEnd: range.start,
    };
  }

  const { text, cursorStartOffset, cursorEndOffset } = command.snippet;
  const nextValue = value.slice(0, range.start) + text + value.slice(range.end);
  const selectionStart = range.start + cursorStartOffset;
  const selectionEnd = range.start + (cursorEndOffset ?? cursorStartOffset);
  return {
    nextValue,
    selectionStart,
    selectionEnd,
  };
};
