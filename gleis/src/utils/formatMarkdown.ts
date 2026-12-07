import type { Options, Plugin } from 'prettier';

export interface FormatMarkdownOptions {
  cursorOffset?: number;
}

export interface FormatMarkdownResult {
  formatted: string;
  cursorOffset?: number;
  changed: boolean;
}

interface LoadedPrettier {
  format: typeof import('prettier/standalone').format;
  formatWithCursor: typeof import('prettier/standalone').formatWithCursor;
  markdownPlugin: Plugin;
}

let prettierLoader: Promise<LoadedPrettier> | null = null;

function resolvePlugin(mod: unknown): Plugin {
  if (
    mod &&
    typeof mod === 'object' &&
    'default' in mod &&
    (mod as { default?: unknown }).default
  ) {
    return (mod as { default: Plugin }).default;
  }
  return mod as Plugin;
}

async function loadPrettier(): Promise<LoadedPrettier> {
  if (!prettierLoader) {
    prettierLoader = Promise.all([
      import('prettier/standalone'),
      import('prettier/plugins/markdown'),
    ])
      .then(([standalone, markdownMod]) => ({
        format: standalone.format,
        formatWithCursor: standalone.formatWithCursor,
        markdownPlugin: resolvePlugin(markdownMod),
      }))
      .catch((error) => {
        // 一時的なロード失敗（オフライン等）時に次回リトライできるようキャッシュを破棄する
        prettierLoader = null;
        throw error;
      });
  }
  return prettierLoader;
}

/**
 * Prettier (standalone + markdown plugin) を使って Markdown 文字列を整形する。
 * - 日本語テキストの意図しない折り返しを避けるため proseWrap: 'preserve' を固定
 * - 埋め込みコードブロックは整形しない (embeddedLanguageFormatting: 'off')
 * - ノートエディタ末尾に不要な空行が増えないよう末尾の単一改行をトリムする
 */
export async function formatMarkdown(
  content: string,
  options: FormatMarkdownOptions = {},
): Promise<FormatMarkdownResult> {
  if (!content.trim()) {
    return {
      formatted: content,
      cursorOffset: options.cursorOffset,
      changed: false,
    };
  }

  const { format, formatWithCursor, markdownPlugin } = await loadPrettier();

  const baseOptions: Options = {
    parser: 'markdown',
    plugins: [markdownPlugin],
    proseWrap: 'preserve',
    tabWidth: 2,
    endOfLine: 'lf',
    embeddedLanguageFormatting: 'off',
  };

  if (typeof options.cursorOffset === 'number') {
    const clampedOffset = Math.max(
      0,
      Math.min(options.cursorOffset, content.length),
    );
    const result = await formatWithCursor(content, {
      ...baseOptions,
      cursorOffset: clampedOffset,
    });
    const formatted = result.formatted.replace(/\n$/, '');
    const cursorOffset = Math.max(
      0,
      Math.min(result.cursorOffset, formatted.length),
    );
    return {
      formatted,
      cursorOffset,
      changed: formatted !== content,
    };
  }

  const raw = await format(content, baseOptions);
  const formatted = raw.replace(/\n$/, '');
  return {
    formatted,
    changed: formatted !== content,
  };
}
