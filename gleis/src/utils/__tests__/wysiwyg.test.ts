import { describe, expect, it, vi } from 'vitest';
import { getSchema } from '@tiptap/core';
import { MarkdownManager } from '@tiptap/markdown';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import {
  CollapsibleListItem,
  convertNestedListItemToChildBlock,
  countNestedListItems,
  createHeadingFoldingPlugin,
  createWysiwygExtensions,
  filterWysiwygSlashCommands,
  findFoldableHeadingSections,
  hasCollapsibleListItems,
  hasCollapsibleToggles,
  hasFoldableHeadings,
  HEADING_FOLDING_PLUGIN_KEY,
  indentBlockIntoPrecedingListItem,
  isSelectionInsideCollapsedChildren,
  normalizeSafeLinkUrl,
  normalizeWysiwygMarkdown,
  outdentBlockFromListItem,
  setAllCollapsibleLists,
  WYSIWYG_SLASH_COMMANDS,
  type CollapsibleListStorage,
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

const findTextPos = (
  state: EditorState,
  target: string,
): number => {
  let found = -1;
  state.doc.descendants((node, pos) => {
    if (found !== -1) return false;
    if (node.isText && node.text?.includes(target)) {
      found = pos + node.text.indexOf(target);
      return false;
    }
    return true;
  });
  return found;
};

describe('wysiwyg utilities', () => {
  describe('CollapsibleListItem nodeView', () => {
    it('creates DOM elements using view.dom.ownerDocument without accessing editor.view and reacts to bulk expand/collapse', () => {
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

      const addStorage = CollapsibleListItem.config.addStorage;
      expect(addStorage).toBeDefined();
      const storage = addStorage!.call({} as never) as CollapsibleListStorage;

      const addNodeView = CollapsibleListItem.config.addNodeView;
      expect(addNodeView).toBeDefined();
      const renderer = addNodeView!.call({ storage } as never);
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

      const domDataset = (
        nodeView.dom as unknown as { dataset: Record<string, string> }
      ).dataset;

      expect(ownerDocument.createElement).toHaveBeenCalledWith('li');
      expect(ownerDocument.createElementNS).toHaveBeenCalledWith(
        'http://www.w3.org/2000/svg',
        'svg',
      );
      expect(domDataset.hasChildren).toBe('true');
      expect(domDataset.collapsed).toBe('false');

      storage.setAllCollapsed(true);
      expect(domDataset.collapsed).toBe('true');

      storage.setAllCollapsed(false);
      expect(domDataset.collapsed).toBe('false');

      nodeView.destroy?.();
      expect(storage.listeners.size).toBe(0);
    });
  });

  describe('countNestedListItems', () => {
    it('returns 0 when listItem only has its leading paragraph', () => {
      const leaf = createMockNode([{ name: 'paragraph', childCount: 1 }]);
      expect(countNestedListItems(leaf)).toBe(0);
    });

    it('counts nested lists by child count and non-list child blocks (heading, codeBlock, etc.) as 1 each', () => {
      const withHeadingAndCode = createMockNode([
        { name: 'paragraph', childCount: 1 },
        { name: 'heading', childCount: 1 },
        { name: 'codeBlock', childCount: 1 },
      ]);
      const nestedMixed = createMockNode([
        { name: 'paragraph', childCount: 1 },
        { name: 'heading', childCount: 1 },
        { name: 'taskList', childCount: 3 },
        { name: 'orderedList', childCount: 2 },
      ]);
      expect(countNestedListItems(withHeadingAndCode)).toBe(2);
      expect(countNestedListItems(nestedMixed)).toBe(6);
    });
  });

  describe('ListBlockNesting transactions', () => {
    const extensions = createWysiwygExtensions();
    const schema = getSchema(extensions);
    const manager = new MarkdownManager({
      extensions,
      markedOptions: { gfm: true, breaks: true },
      indentation: { style: 'space', size: 2 },
    });

    const createStateFromMarkdown = (md: string, cursorText: string) => {
      const doc = schema.nodeFromJSON(manager.parse(md));
      let state = EditorState.create({ schema, doc });
      const pos = findTextPos(state, cursorText);
      expect(pos).toBeGreaterThan(0);
      state = state.apply(
        state.tr.setSelection(TextSelection.create(state.doc, pos)),
      );
      return state;
    };

    it('detects collapsible list items accurately and relocates cursor out of hidden child on collapse all', () => {
      const flatDoc = schema.nodeFromJSON(manager.parse('- A\n- B'));
      expect(hasCollapsibleListItems(flatDoc)).toBe(false);

      let state = createStateFromMarkdown(
        '- 親項目\n  ### 子見出し\n  - [ ] 子タスク',
        '子タスク',
      );
      expect(hasCollapsibleListItems(state.doc)).toBe(true);

      const calls: boolean[] = [];
      const mockEditor = {
        get state() {
          return state;
        },
        view: {
          dispatch: (tr: Parameters<EditorState['apply']>[0]) => {
            state = state.apply(tr);
          },
        },
        storage: {
          listItem: {
            listeners: new Set(),
            setAllCollapsed: (collapsed: boolean) => calls.push(collapsed),
          },
        },
      };

      setAllCollapsibleLists(mockEditor, true);
      expect(calls).toEqual([true]);
      // カーソルが子要素から親項目の先頭段落へ退避していること
      expect(state.selection.$from.parent.textContent).toBe('親項目');

      setAllCollapsibleLists(mockEditor, false);
      expect(calls).toEqual([true, false]);
    });

    it('indents sibling task items into preceding bulletList item and outdents them back preserving checkboxes', () => {
      let state = createStateFromMarkdown(
        '- ネクストアクション\n\n- [ ] タスク1\n- [ ] タスク2',
        'タスク1',
      );

      // Tab on タスク1 -> nests under ネクストアクション
      const ok1 = indentBlockIntoPrecedingListItem(state, (tr) => {
        state = state.apply(tr);
      });
      expect(ok1).toBe(true);
      state.doc.check();

      // Tab on タスク2 -> appends into the same nested taskList
      const pos2 = findTextPos(state, 'タスク2');
      state = state.apply(
        state.tr.setSelection(TextSelection.create(state.doc, pos2)),
      );
      const ok2 = indentBlockIntoPrecedingListItem(state, (tr) => {
        state = state.apply(tr);
      });
      expect(ok2).toBe(true);
      state.doc.check();

      const nestedMd = normalizeWysiwygMarkdown(
        manager.serialize(state.doc.toJSON()),
      );
      expect(nestedMd).toBe('- ネクストアクション\n  - [ ] タスク1\n  - [ ] タスク2');

      // Shift+Tab on タスク2 -> lifts back out as a taskList (checkbox preserved)
      const okOut = outdentBlockFromListItem(state, (tr) => {
        state = state.apply(tr);
      });
      expect(okOut).toBe(true);
      state.doc.check();

      const outdentedMd = normalizeWysiwygMarkdown(
        manager.serialize(state.doc.toJSON()),
      );
      expect(outdentedMd).toContain('- ネクストアクション\n  - [ ] タスク1');
      expect(outdentedMd).toContain('\n- [ ] タスク2');
    });

    it('indents a heading (H3) into preceding bullet item and outdents it cleanly splitting sibling bullets', () => {
      let state = createStateFromMarkdown(
        '- 親項目\n\n### 子見出し',
        '子見出し',
      );

      const okIn = indentBlockIntoPrecedingListItem(state, (tr) => {
        state = state.apply(tr);
      });
      expect(okIn).toBe(true);
      state.doc.check();

      const nestedMd = normalizeWysiwygMarkdown(
        manager.serialize(state.doc.toJSON()),
      );
      expect(nestedMd).toBe('- 親項目\n  ### 子見出し');

      const okOut = outdentBlockFromListItem(state, (tr) => {
        state = state.apply(tr);
      });
      expect(okOut).toBe(true);
      state.doc.check();

      const outdentedMd = normalizeWysiwygMarkdown(
        manager.serialize(state.doc.toJSON()),
      );
      expect(outdentedMd).toBe('- 親項目\n\n### 子見出し');
    });

    it('converts a nested bullet item into a direct child H3 block inside the parent bullet', () => {
      let state = createStateFromMarkdown(
        '- 親項目\n  - 子見出し\n  - 残る子項目',
        '子見出し',
      );

      const ok = convertNestedListItemToChildBlock(
        state,
        (tr) => {
          state = state.apply(tr);
        },
        (s, p) => s.nodes.heading.create({ level: 3 }, p.content),
      );
      expect(ok).toBe(true);
      state.doc.check();

      const md = normalizeWysiwygMarkdown(
        manager.serialize(state.doc.toJSON()),
      );
      expect(md).toBe('- 親項目\n  ### 子見出し\n  - 残る子項目');
    });
  });

  describe('HeadingFolding', () => {
    const extensions = createWysiwygExtensions();
    const schema = getSchema(extensions);
    const manager = new MarkdownManager({
      extensions,
      markedOptions: { gfm: true, breaks: true },
      indentation: { style: 'space', size: 2 },
    });

    const createHeadingState = (md: string, cursorText?: string) => {
      const doc = schema.nodeFromJSON(manager.parse(md));
      let state = EditorState.create({
        schema,
        doc,
        plugins: [createHeadingFoldingPlugin()],
      });
      if (cursorText) {
        const pos = findTextPos(state, cursorText);
        expect(pos).toBeGreaterThan(0);
        state = state.apply(
          state.tr.setSelection(TextSelection.create(state.doc, pos)),
        );
      }
      return state;
    };

    it('detects H1-H3 section boundaries accurately and skips headings without meaningful content', () => {
      const md = [
        '# セクション1',
        '',
        '概要段落',
        '',
        '## サブ1-1',
        '',
        '- 項目A',
        '- 項目B',
        '',
        '### 詳細1-1-1',
        '',
        '詳細本文',
        '',
        '## 空のサブ見出し',
        '',
        '# セクション2',
      ].join('\n');

      const doc = schema.nodeFromJSON(manager.parse(md));
      const sections = findFoldableHeadingSections(doc);

      // セクション1 (H1), サブ1-1 (H2), 詳細1-1-1 (H3) の3件が対象。
      // 空のサブ見出しと末尾のセクション2は直後に下位要素が無いため対象外。
      expect(sections.map((s) => doc.nodeAt(s.headingPos)?.textContent)).toEqual([
        'セクション1',
        'サブ1-1',
        '詳細1-1-1',
      ]);
      expect(sections.map((s) => s.level)).toEqual([1, 2, 3]);
      // H1 は 概要段落・サブ1-1・項目A/B・詳細1-1-1・詳細本文・空のサブ見出し の7件を包含し、セクション2の手前で止まる
      expect(sections[0].summaryCount).toBe(7);
      // H2 は 項目A/B + 詳細1-1-1 + 詳細本文 の4件を包含し、空のサブ見出しの手前で止まる
      expect(sections[1].summaryCount).toBe(4);
      // H3 は 詳細本文 の1件のみ
      expect(sections[2].summaryCount).toBe(1);
    });

    it('ignores headings followed only by an empty paragraph and detects headings nested inside listItem', () => {
      const emptyTrailingDoc = schema.nodes.doc.create(null, [
        schema.nodes.heading.create({ level: 2 }, schema.text('作成中の見出し')),
        schema.nodes.paragraph.create(),
      ]);
      expect(hasFoldableHeadings(emptyTrailingDoc)).toBe(false);
      expect(hasCollapsibleToggles(emptyTrailingDoc)).toBe(false);

      const nestedDoc = schema.nodeFromJSON(
        manager.parse('- 親項目\n\n  ### 子見出し\n\n  子段落\n\n  - [ ] 子タスク'),
      );
      nestedDoc.check();
      const sections = findFoldableHeadingSections(nestedDoc);
      expect(sections).toHaveLength(1);
      expect(nestedDoc.nodeAt(sections[0].headingPos)?.textContent).toBe('子見出し');
      expect(sections[0].level).toBe(3);
      expect(sections[0].summaryCount).toBe(2);
    });

    it('toggles headings, suppresses duplicate nested badges, auto-expands on selection entry, and drops deleted sections', () => {
      let state = createHeadingState(
        '# セクション1\n\n## サブ見出し\n\n本文テキスト\n\n# セクション2',
        'セクション2',
      );

      const sections = findFoldableHeadingSections(state.doc);
      expect(sections).toHaveLength(2);
      const [h1Section, h2Section] = sections;

      // 全折りたたみ実行
      state = state.apply(
        state.tr.setMeta(HEADING_FOLDING_PLUGIN_KEY, {
          type: 'setAll',
          collapsed: true,
        }),
      );
      let pluginState = HEADING_FOLDING_PLUGIN_KEY.getState(state);
      expect(pluginState?.collapsedPositions.has(h1Section.headingPos)).toBe(true);
      expect(pluginState?.collapsedPositions.has(h2Section.headingPos)).toBe(true);

      // 外側 H1 が閉じているため、内側 H2 のバッジは二重表示されないこと
      const allDecos = pluginState?.decorations.find() ?? [];
      const badgeKeys = allDecos
        .map((d) => (d.spec as { key?: string }).key)
        .filter((k): k is string => typeof k === 'string' && k.startsWith('heading-badge:'));
      expect(badgeKeys).toEqual([`heading-badge:${h1Section.headingPos}:${h1Section.summaryCount}`]);

      // H1 を展開すると、内側 H2 は折りたたみ状態を維持し H2 のバッジが現れること
      state = state.apply(
        state.tr.setMeta(HEADING_FOLDING_PLUGIN_KEY, {
          type: 'toggle',
          pos: h1Section.headingPos,
        }),
      );
      pluginState = HEADING_FOLDING_PLUGIN_KEY.getState(state);
      expect(pluginState?.collapsedPositions.has(h1Section.headingPos)).toBe(false);
      expect(pluginState?.collapsedPositions.has(h2Section.headingPos)).toBe(true);

      // 選択カーソルが折りたたまれた H2 の本文へ入ると自動で展開されること
      const bodyPos = findTextPos(state, '本文テキスト');
      state = state.apply(
        state.tr.setSelection(TextSelection.create(state.doc, bodyPos)),
      );
      pluginState = HEADING_FOLDING_PLUGIN_KEY.getState(state);
      expect(pluginState?.collapsedPositions.has(h2Section.headingPos)).toBe(false);

      // H2 を再び折りたたみ、配下の段落を削除すると折りたたみ状態から自動で除外されること
      const h2CursorPos = findTextPos(state, 'セクション2');
      state = state.apply(
        state.tr
          .setSelection(TextSelection.create(state.doc, h2CursorPos))
          .setMeta(HEADING_FOLDING_PLUGIN_KEY, {
            type: 'toggle',
            pos: h2Section.headingPos,
          }),
      );
      expect(
        HEADING_FOLDING_PLUGIN_KEY.getState(state)?.collapsedPositions.has(
          h2Section.headingPos,
        ),
      ).toBe(true);

      state = state.apply(
        state.tr.delete(h2Section.hiddenStart, h2Section.sectionEnd),
      );
      expect(
        HEADING_FOLDING_PLUGIN_KEY.getState(state)?.collapsedPositions.size,
      ).toBe(0);
    });

    it('integrates heading folding with hasCollapsibleToggles and bulk collapse cursor relocation', () => {
      const headingOnlyDoc = schema.nodeFromJSON(
        manager.parse('# 見出しのみ\n\n本文'),
      );
      expect(hasCollapsibleListItems(headingOnlyDoc)).toBe(false);
      expect(hasFoldableHeadings(headingOnlyDoc)).toBe(true);
      expect(hasCollapsibleToggles(headingOnlyDoc)).toBe(true);

      // ケース1: 外側が H1、内側がネストリスト → カーソルは最上位 H1 へ退避し両方閉じる
      let state1 = createHeadingState(
        '# 外側見出し\n\n- 親リスト\n  - 子リスト',
        '子リスト',
      );
      const listCalls1: boolean[] = [];
      const mockEditor1 = {
        get state() {
          return state1;
        },
        view: {
          dispatch: (tr: Parameters<EditorState['apply']>[0]) => {
            state1 = state1.apply(tr);
          },
        },
        storage: {
          listItem: {
            listeners: new Set(),
            setAllCollapsed: (collapsed: boolean) => listCalls1.push(collapsed),
          },
        },
      };

      setAllCollapsibleLists(mockEditor1, true);
      expect(listCalls1).toEqual([true]);
      expect(state1.selection.$from.parent.textContent).toBe('外側見出し');
      expect(
        HEADING_FOLDING_PLUGIN_KEY.getState(state1)?.collapsedPositions.size,
      ).toBe(1);

      // ケース2: 外側が listItem、内側が H3 見出し → カーソルは最上位 listItem 先頭段落へ退避
      let state2 = createHeadingState(
        '- 親項目\n\n  ### 子見出し\n\n  詳細テキスト',
        '詳細テキスト',
      );
      state2.doc.check();
      const listCalls2: boolean[] = [];
      const mockEditor2 = {
        get state() {
          return state2;
        },
        view: {
          dispatch: (tr: Parameters<EditorState['apply']>[0]) => {
            state2 = state2.apply(tr);
          },
        },
        storage: {
          listItem: {
            listeners: new Set(),
            setAllCollapsed: (collapsed: boolean) => listCalls2.push(collapsed),
          },
        },
      };

      setAllCollapsibleLists(mockEditor2, true);
      expect(listCalls2).toEqual([true]);
      expect(state2.selection.$from.parent.textContent).toBe('親項目');
      expect(
        HEADING_FOLDING_PLUGIN_KEY.getState(state2)?.collapsedPositions.size,
      ).toBe(1);

      // 全展開
      setAllCollapsibleLists(mockEditor2, false);
      expect(listCalls2).toEqual([true, false]);
      expect(
        HEADING_FOLDING_PLUGIN_KEY.getState(state2)?.collapsedPositions.size,
      ).toBe(0);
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
