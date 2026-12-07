import { describe, expect, it } from 'vitest';
import {
  getChecklistStats,
  parseMarkdownBlocks,
  toggleChecklistLine,
} from '@atlas/shared/markdown';
import { formatMarkdown } from '../formatMarkdown';

describe('formatMarkdown', () => {
  it('returns empty or whitespace-only input unchanged', async () => {
    expect(await formatMarkdown('')).toEqual({
      formatted: '',
      cursorOffset: undefined,
      changed: false,
    });

    expect(await formatMarkdown('   \n  ', { cursorOffset: 2 })).toEqual({
      formatted: '   \n  ',
      cursorOffset: 2,
      changed: false,
    });
  });

  it('aligns Markdown tables and normalizes headings, lists, and spacing', async () => {
    const messy = [
      '#   見出し1',
      '*  項目A',
      '*   項目B',
      '',
      '|名前|メモ|',
      '|---|---|',
      '|Alice|テスト|',
      '|Bob|長めのコメント|',
    ].join('\n');

    const result = await formatMarkdown(messy);

    expect(result.changed).toBe(true);
    expect(result.formatted).toBe(
      [
        '# 見出し1',
        '',
        '- 項目A',
        '- 項目B',
        '',
        '| 名前  | メモ           |',
        '| ----- | -------------- |',
        '| Alice | テスト         |',
        '| Bob   | 長めのコメント |',
      ].join('\n'),
    );

    // 2回目の実行は冪等 (changed: false)
    const second = await formatMarkdown(result.formatted);
    expect(second.changed).toBe(false);
    expect(second.formatted).toBe(result.formatted);
  });

  it('preserves Japanese line breaks with proseWrap: preserve', async () => {
    const japanese = [
      'これは日本語の長い段落テキストですが、意図しない位置で勝手に折り返されないことを確認します。',
      '2行目も改行位置がそのまま保持されます。',
    ].join('\n');

    const result = await formatMarkdown(japanese);
    expect(result.formatted).toBe(japanese);
    expect(result.changed).toBe(false);
  });

  it('does not reformat embedded fenced code blocks', async () => {
    const input = [
      '```ts',
      'const   x={a:1,b:2}',
      '```',
    ].join('\n');

    const result = await formatMarkdown(input);
    expect(result.formatted).toBe(input);
    expect(result.changed).toBe(false);
  });

  it('preserves cursor position with formatWithCursor', async () => {
    const input = '#   Hello\n\n-  World';
    const cursorAtWorld = input.indexOf('World');

    const result = await formatMarkdown(input, { cursorOffset: cursorAtWorld });
    expect(result.changed).toBe(true);
    expect(result.formatted).toBe('# Hello\n\n- World');
    expect(result.cursorOffset).toBe(result.formatted.indexOf('World'));
  });

  it('remains compatible with @atlas/shared/markdown blocks and checklist toggling', async () => {
    const input = [
      '##   TODO',
      '* [ ] タスク1',
      '  * [x] サブタスク',
      '',
      '|項目|状態|',
      '|---|---|',
      '|確認|OK|',
    ].join('\n');

    const { formatted } = await formatMarkdown(input);
    const blocks = parseMarkdownBlocks(formatted);

    expect(blocks.some((b) => b.type === 'heading' && b.level === 2)).toBe(
      true,
    );
    expect(blocks.some((b) => b.type === 'table')).toBe(true);
    expect(getChecklistStats(formatted)).toEqual({ total: 2, checked: 1 });

    const firstChecklist = blocks.find((b) => b.type === 'checklist');
    expect(firstChecklist).toBeDefined();
    if (firstChecklist && firstChecklist.type === 'checklist') {
      const toggled = toggleChecklistLine(formatted, firstChecklist.lineIndex);
      expect(getChecklistStats(toggled)).toEqual({ total: 2, checked: 2 });
    }
  });
});
