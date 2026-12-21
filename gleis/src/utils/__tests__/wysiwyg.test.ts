import { describe, expect, it } from 'vitest';
import { MarkdownManager } from '@tiptap/markdown';
import {
  countNestedListItems,
  createWysiwygExtensions,
  filterWysiwygSlashCommands,
  isSelectionInsideCollapsedChildren,
  normalizeSafeLinkUrl,
  normalizeWysiwygMarkdown,
  WYSIWYG_SLASH_COMMANDS,
  type InspectableListNode,
} from '../wysiwyg';

const createMockNode = (
  children: Array<{ name: string; childCount: number }>,
): InspectableListNode => ({
  childCount: children.length,
  child: (index) => ({
    type: { name: children[index].name },
    childCount: children[index].childCount,
  }),
});

describe('wysiwyg utilities', () => {
  describe('countNestedListItems', () => {
    it('returns 0 when listItem has no nested lists', () => {
      const leaf = createMockNode([{ name: 'paragraph', childCount: 1 }]);
      const withCode = createMockNode([
        { name: 'paragraph', childCount: 1 },
        { name: 'codeBlock', childCount: 1 },
      ]);
      expect(countNestedListItems(leaf)).toBe(0);
      expect(countNestedListItems(withCode)).toBe(0);
    });

    it('counts direct child items inside nested bullet, ordered, and task lists', () => {
      const nested = createMockNode([
        { name: 'paragraph', childCount: 1 },
        { name: 'bulletList', childCount: 3 },
        { name: 'orderedList', childCount: 2 },
      ]);
      expect(countNestedListItems(nested)).toBe(5);
    });
  });

  describe('isSelectionInsideCollapsedChildren', () => {
    it('returns false when selection stays within the parent paragraph or outside the node', () => {
      // listItem at pos 10, first child paragraph size 8 (11..19), total nodeSize 30 (10..40)
      // hidden children range: [19, 40)
      expect(isSelectionInsideCollapsedChildren(12, 12, 10, 8, 30)).toBe(false);
      expect(isSelectionInsideCollapsedChildren(12, 18, 10, 8, 30)).toBe(false);
      expect(isSelectionInsideCollapsedChildren(40, 42, 10, 8, 30)).toBe(false);
      expect(isSelectionInsideCollapsedChildren(2, 5, 10, 8, 30)).toBe(false);
    });

    it('returns true when selection enters or spans into hidden child list positions', () => {
      expect(isSelectionInsideCollapsedChildren(20, 20, 10, 8, 30)).toBe(true);
      expect(isSelectionInsideCollapsedChildren(15, 22, 10, 8, 30)).toBe(true);
    });
  });

  describe('normalizeWysiwygMarkdown', () => {
    it('returns empty string for blank or nbsp-only documents', () => {
      expect(normalizeWysiwygMarkdown('')).toBe('');
      expect(normalizeWysiwygMarkdown('   \n\n  ')).toBe('');
      expect(normalizeWysiwygMarkdown('\u00a0\n\u00a0')).toBe('');
    });

    it('normalizes CRLF and collapses excessive blank lines outside code blocks', () => {
      const input = '# Title\r\n\r\n\r\n\r\nParagraph\r\n\r\n\r\nNext\r\n';
      expect(normalizeWysiwygMarkdown(input)).toBe(
        '# Title\n\nParagraph\n\nNext',
      );
    });

    it('preserves multiple blank lines inside fenced code blocks', () => {
      const input = '```ts\nconst a = 1;\n\n\nconst b = 2;\n```\n\n\nAfter';
      expect(normalizeWysiwygMarkdown(input)).toBe(
        '```ts\nconst a = 1;\n\n\nconst b = 2;\n```\n\nAfter',
      );
    });
  });

  describe('filterWysiwygSlashCommands', () => {
    it('returns all commands when query is empty', () => {
      expect(filterWysiwygSlashCommands('')).toHaveLength(
        WYSIWYG_SLASH_COMMANDS.length,
      );
    });

    it('filters by English and Japanese keywords', () => {
      expect(filterWysiwygSlashCommands('todo').map((c) => c.id)).toContain(
        'todo',
      );
      expect(filterWysiwygSlashCommands('画像').map((c) => c.id)).toEqual([
        'image',
      ]);
      expect(filterWysiwygSlashCommands('テーブル').map((c) => c.id)).toEqual([
        'table',
      ]);
    });

    it('returns empty array when nothing matches', () => {
      expect(filterWysiwygSlashCommands('nonexistent-xyz')).toEqual([]);
    });
  });

  describe('normalizeSafeLinkUrl', () => {
    it('allows http, https, and mailto URLs', () => {
      expect(normalizeSafeLinkUrl('https://atlas.piova.app')).toBe(
        'https://atlas.piova.app',
      );
      expect(normalizeSafeLinkUrl('http://example.com/path')).toBe(
        'http://example.com/path',
      );
      expect(normalizeSafeLinkUrl('mailto:user@example.com')).toBe(
        'mailto:user@example.com',
      );
    });

    it('prepends https:// for bare domains', () => {
      expect(normalizeSafeLinkUrl('example.com/docs')).toBe(
        'https://example.com/docs',
      );
    });

    it('rejects empty strings and unsafe protocols', () => {
      expect(normalizeSafeLinkUrl('   ')).toBeNull();
      expect(normalizeSafeLinkUrl('javascript:alert(1)')).toBeNull();
      expect(normalizeSafeLinkUrl('data:text/html,<h1>x</h1>')).toBeNull();
    });
  });

  describe('Tiptap Markdown roundtrip', () => {
    it('roundtrips headings, inline marks, checklists, nested bullet/ordered lists, code blocks, tables, and Atlas images', () => {
      const manager = new MarkdownManager({
        extensions: createWysiwygExtensions(),
        markedOptions: { gfm: true, breaks: true },
        indentation: { style: 'space', size: 2 },
      });

      const source = [
        '# プロジェクトメモ',
        '',
        '本文に **太字** と *斜体* と ~~取消~~ と `code` と [リンク](https://example.com)。',
        '',
        '- [ ] 未完了タスク',
        '- [x] 完了タスク',
        '  - [ ] サブタスク',
        '',
        '- 項目A',
        '  - 子項目A-1',
        '  - 子項目A-2',
        '- 項目B',
        '',
        '1. 手順1',
        '   1. サブ手順1-1',
        '2. 手順2',
        '',
        '> 引用テキスト',
        '',
        '```ts',
        'const answer = 42;',
        '```',
        '',
        '| 列1 | 列2 |',
        '| --- | --- |',
        '| A | B |',
        '',
        '---',
        '',
        '![スクリーンショット](/api/atlas/media/12345678-1234-1234-1234-123456789abc)',
      ].join('\n');

      const parsed = manager.parse(source);
      const serialized = normalizeWysiwygMarkdown(manager.serialize(parsed));

      expect(serialized).toContain('# プロジェクトメモ');
      expect(serialized).toContain('**太字**');
      expect(serialized).toContain('*斜体*');
      expect(serialized).toContain('~~取消~~');
      expect(serialized).toContain('`code`');
      expect(serialized).toContain('[リンク](https://example.com)');
      expect(serialized).toContain('- [ ] 未完了タスク');
      expect(serialized).toContain('- [x] 完了タスク');
      expect(serialized).toContain('  - [ ] サブタスク');
      expect(serialized).toContain('- 項目A\n  - 子項目A-1\n  - 子項目A-2');
      expect(serialized).toContain('1. 手順1\n   1. サブ手順1-1');
      expect(serialized).toContain('> 引用テキスト');
      expect(serialized).toContain('```ts\nconst answer = 42;\n```');
      expect(serialized).toMatch(/\|\s*列1\s*\|\s*列2\s*\|/);
      expect(serialized).toContain('---');
      expect(serialized).toContain(
        '![スクリーンショット](/api/atlas/media/12345678-1234-1234-1234-123456789abc)',
      );
      expect(serialized).not.toContain('\n\n\n');
    });
  });
});
