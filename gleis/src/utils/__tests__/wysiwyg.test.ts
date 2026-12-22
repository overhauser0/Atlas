import { describe, expect, it, vi } from 'vitest';
import { MarkdownManager } from '@tiptap/markdown';
import {
  CollapsibleListItem,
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
  describe('CollapsibleListItem nodeView', () => {
    it('creates DOM elements using view.dom.ownerDocument without accessing editor.view', () => {
      const createElementStub = (tag: string) => {
        const attrs = new Map<string, string>();
        return {
          tagName: tag.toUpperCase(),
          className: '',
          contentEditable: '',
          tabIndex: 0,
          title: '',
          textContent: '',
          dataset: {} as Record<string, string>,
          classList: { add: vi.fn() },
          children: [] as unknown[],
          appendChild(child: unknown) {
            this.children.push(child);
            return child;
          },
          setAttribute(key: string, value: string) {
            attrs.set(key, value);
          },
          getAttribute(key: string) {
            return attrs.get(key) ?? null;
          },
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          contains: vi.fn(() => false),
        };
      };

      const ownerDocument = {
        createElement: vi.fn((tag: string) => createElementStub(tag)),
        createElementNS: vi.fn((_ns: string, tag: string) =>
          createElementStub(tag),
        ),
      };

      const throwingViewProxy = new Proxy(
        {},
        {
          get(_target, prop) {
            throw new Error(
              `[tiptap error]: The editor view is not available. Cannot access view['${String(prop)}'].`,
            );
          },
        },
      );

      const mockEditor = {
        get view() {
          return throwingViewProxy;
        },
        on: vi.fn(),
        off: vi.fn(),
      };

      const addNodeView = CollapsibleListItem.config.addNodeView;
      expect(addNodeView).toBeDefined();
      const renderer = addNodeView!.call({} as never);
      expect(renderer).not.toBeNull();
      if (!renderer) return;
      const nodeView = renderer({
        node: createMockNode([
          { name: 'paragraph', childCount: 1 },
          { name: 'bulletList', childCount: 2 },
        ]) as never,
        view: { dom: { ownerDocument } } as never,
        editor: mockEditor as never,
        getPos: () => 0,
        HTMLAttributes: {},
        decorations: [],
        innerDecorations: {} as never,
        extension: CollapsibleListItem as never,
      });

      expect(ownerDocument.createElement).toHaveBeenCalledWith('li');
      expect(ownerDocument.createElementNS).toHaveBeenCalledWith(
        'http://www.w3.org/2000/svg',
        'svg',
      );
      expect((nodeView.dom as unknown as { dataset: Record<string, string> }).dataset.hasChildren).toBe('true');
      nodeView.destroy?.();
    });
  });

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
