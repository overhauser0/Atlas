import { describe, expect, it } from 'vitest';
import {
  buildRichTextFromInlineMarkdown,
  convertMarkdownToNotionBlocks,
} from '../utils/markdownToNotionBlocks';

describe('markdownToNotionBlocks', () => {
  it('returns empty array for empty or whitespace-only markdown', () => {
    expect(convertMarkdownToNotionBlocks('')).toEqual([]);
    expect(convertMarkdownToNotionBlocks('   \n\n  ')).toEqual([]);
  });

  it('converts headings, lists, checklists, quotes, dividers, code blocks, tables, and paragraphs', () => {
    const md = [
      '# 見出し1',
      '## 見出し2',
      '#### 見出し4',
      '',
      '- [ ] 未完了タスク',
      '- [x] 完了タスク',
      '- 箇条書き',
      '1. 番号付き',
      '> 引用1行目',
      '> 引用2行目',
      '---',
      '```ts',
      'const x = 1;',
      '```',
      '| A | B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '| 3 |',
      '',
      '通常の段落テキスト',
    ].join('\n');

    const blocks = convertMarkdownToNotionBlocks(md);

    expect(blocks.map((b) => b.type)).toEqual([
      'heading_1',
      'heading_2',
      'heading_3',
      'to_do',
      'to_do',
      'bulleted_list_item',
      'numbered_list_item',
      'quote',
      'divider',
      'code',
      'table',
      'paragraph',
    ]);

    expect(blocks[3]).toEqual({
      object: 'block',
      type: 'to_do',
      to_do: {
        checked: false,
        rich_text: [{ type: 'text', text: { content: '未完了タスク' } }],
      },
    });

    expect(blocks[4]).toEqual({
      object: 'block',
      type: 'to_do',
      to_do: {
        checked: true,
        rich_text: [{ type: 'text', text: { content: '完了タスク' } }],
      },
    });

    expect(blocks[7]).toEqual({
      object: 'block',
      type: 'quote',
      quote: {
        rich_text: [{ type: 'text', text: { content: '引用1行目\n引用2行目' } }],
      },
    });

    expect(blocks[9]).toEqual({
      object: 'block',
      type: 'code',
      code: {
        language: 'typescript',
        rich_text: [{ type: 'text', text: { content: 'const x = 1;' } }],
      },
    });

    // セル数が不足する行も table_width に揃えられること
    expect(blocks[10]).toEqual({
      object: 'block',
      type: 'table',
      table: {
        table_width: 2,
        has_column_header: true,
        has_row_header: false,
        children: [
          {
            object: 'block',
            type: 'table_row',
            table_row: {
              cells: [
                [{ type: 'text', text: { content: 'A' } }],
                [{ type: 'text', text: { content: 'B' } }],
              ],
            },
          },
          {
            object: 'block',
            type: 'table_row',
            table_row: {
              cells: [
                [{ type: 'text', text: { content: '1' } }],
                [{ type: 'text', text: { content: '2' } }],
              ],
            },
          },
          {
            object: 'block',
            type: 'table_row',
            table_row: {
              cells: [
                [{ type: 'text', text: { content: '3' } }],
                [],
              ],
            },
          },
        ],
      },
    });
  });

  it('falls back to plain text for unknown code block languages', () => {
    const blocks = convertMarkdownToNotionBlocks('```unknownlang\nhello\n```');
    expect(blocks).toEqual([
      {
        object: 'block',
        type: 'code',
        code: {
          language: 'plain text',
          rich_text: [{ type: 'text', text: { content: 'hello' } }],
        },
      },
    ]);
  });

  it('converts inline markdown formatting and splits chunks exceeding 2000 characters', () => {
    const richText = buildRichTextFromInlineMarkdown(
      'See `code`, **bold**, ~~del~~, *em*, [Docs](https://example.com), and https://atlas.dev',
    );
    expect(richText).toEqual([
      { type: 'text', text: { content: 'See ' } },
      { type: 'text', text: { content: 'code' }, annotations: { code: true } },
      { type: 'text', text: { content: ', ' } },
      { type: 'text', text: { content: 'bold' }, annotations: { bold: true } },
      { type: 'text', text: { content: ', ' } },
      {
        type: 'text',
        text: { content: 'del' },
        annotations: { strikethrough: true },
      },
      { type: 'text', text: { content: ', ' } },
      { type: 'text', text: { content: 'em' }, annotations: { italic: true } },
      { type: 'text', text: { content: ', ' } },
      {
        type: 'text',
        text: { content: 'Docs', link: { url: 'https://example.com' } },
      },
      { type: 'text', text: { content: ', and ' } },
      {
        type: 'text',
        text: {
          content: 'https://atlas.dev',
          link: { url: 'https://atlas.dev' },
        },
      },
    ]);

    const longRichText = buildRichTextFromInlineMarkdown('あ'.repeat(4500));
    expect(longRichText).toHaveLength(3);
    expect(longRichText[0].text.content).toHaveLength(2000);
    expect(longRichText[1].text.content).toHaveLength(2000);
    expect(longRichText[2].text.content).toHaveLength(500);
  });
});
