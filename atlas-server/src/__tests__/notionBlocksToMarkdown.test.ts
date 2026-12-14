import { describe, it, expect } from 'vitest';
import {
  convertNotionBlocksToMarkdown,
  convertRichTextToMarkdown,
} from '../utils/notionBlocksToMarkdown';

const rt = (
  plain_text: string,
  opts?: {
    bold?: boolean;
    italic?: boolean;
    strikethrough?: boolean;
    code?: boolean;
    href?: string | null;
  },
) => ({
  type: 'text',
  plain_text,
  href: opts?.href ?? null,
  annotations: {
    bold: opts?.bold ?? false,
    italic: opts?.italic ?? false,
    strikethrough: opts?.strikethrough ?? false,
    code: opts?.code ?? false,
  },
});

describe('notionBlocksToMarkdown', () => {
  it('returns empty string for empty block list', () => {
    expect(convertNotionBlocksToMarkdown([])).toBe('');
  });

  it('converts rich text annotations, links, inline code, and equations', () => {
    const md = convertRichTextToMarkdown([
      rt('Hello '),
      rt('bold', { bold: true }),
      rt(' '),
      rt('italic', { italic: true }),
      rt(' '),
      rt('gone', { strikethrough: true }),
      rt(' '),
      rt('a`b', { code: true }),
      rt(' '),
      rt('Atlas', { href: 'https://example.com/atlas' }),
      { type: 'equation', equation: { expression: 'x^2 + y^2' } },
    ]);

    expect(md).toBe(
      'Hello **bold** *italic* ~~gone~~ ``a`b`` [Atlas](https://example.com/atlas)$x^2 + y^2$',
    );
  });

  it('converts headings, paragraphs, lists, checklists, quotes, callouts, code, dividers, and tables', () => {
    const md = convertNotionBlocksToMarkdown([
      {
        id: '1',
        type: 'heading_1',
        heading_1: { rich_text: [rt('Title')] },
      },
      {
        id: '2',
        type: 'paragraph',
        paragraph: { rich_text: [rt('Intro paragraph')] },
      },
      {
        id: '3',
        type: 'bulleted_list_item',
        bulleted_list_item: { rich_text: [rt('Parent item')] },
        has_children: true,
        children_blocks: [
          {
            id: '3-1',
            type: 'bulleted_list_item',
            bulleted_list_item: { rich_text: [rt('Child item')] },
          },
        ],
      },
      {
        id: '4',
        type: 'to_do',
        to_do: { rich_text: [rt('Done item')], checked: true },
      },
      {
        id: '5',
        type: 'to_do',
        to_do: { rich_text: [rt('Open item')], checked: false },
      },
      {
        id: '6',
        type: 'numbered_list_item',
        numbered_list_item: { rich_text: [rt('First')] },
      },
      {
        id: '7',
        type: 'numbered_list_item',
        numbered_list_item: { rich_text: [rt('Second')] },
      },
      {
        id: '8',
        type: 'quote',
        quote: { rich_text: [rt('Quoted line')] },
      },
      {
        id: '9',
        type: 'callout',
        callout: {
          icon: { type: 'emoji', emoji: '💡' },
          rich_text: [rt('Remember this')],
        },
      },
      {
        id: '10',
        type: 'code',
        code: {
          language: 'typescript',
          rich_text: [rt('const x = 1;')],
        },
      },
      {
        id: '11',
        type: 'divider',
        divider: {},
      },
      {
        id: '12',
        type: 'table',
        table: { table_width: 2 },
        has_children: true,
        children_blocks: [
          {
            id: '12-1',
            type: 'table_row',
            table_row: { cells: [[rt('Col A')], [rt('Col B')]] },
          },
          {
            id: '12-2',
            type: 'table_row',
            table_row: { cells: [[rt('1|2')], [rt('ok')]] },
          },
        ],
      },
    ]);

    expect(md).toBe(
      [
        '# Title',
        '',
        'Intro paragraph',
        '',
        '- Parent item',
        '  - Child item',
        '- [x] Done item',
        '- [ ] Open item',
        '1. First',
        '2. Second',
        '',
        '> Quoted line',
        '',
        '> 💡 Remember this',
        '',
        '```typescript',
        'const x = 1;',
        '```',
        '',
        '---',
        '',
        '| Col A | Col B |',
        '| --- | --- |',
        '| 1\\|2 | ok |',
      ].join('\n'),
    );
  });

  it('flattens column_list / synced_block and formats bookmarks and images', () => {
    const md = convertNotionBlocksToMarkdown([
      {
        id: 'col-list',
        type: 'column_list',
        has_children: true,
        children_blocks: [
          {
            id: 'col-1',
            type: 'column',
            has_children: true,
            children_blocks: [
              {
                id: 'p1',
                type: 'paragraph',
                paragraph: { rich_text: [rt('Inside column')] },
              },
            ],
          },
        ],
      },
      {
        id: 'bm',
        type: 'bookmark',
        bookmark: {
          url: 'https://example.com',
          caption: [rt('Example Site')],
        },
      },
      {
        id: 'img',
        type: 'image',
        image: {
          type: 'external',
          external: { url: 'https://example.com/pic.png' },
          caption: [rt('Photo')],
        },
      },
    ]);

    expect(md).toBe(
      [
        'Inside column',
        '',
        '[Example Site](https://example.com)',
        '',
        '![Photo](https://example.com/pic.png)',
      ].join('\n'),
    );
  });
});
