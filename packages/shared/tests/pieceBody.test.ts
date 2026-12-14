import { describe, it, expect } from 'vitest';
import {
  appendMarkdownBody,
  formatParagraphsAsMarkdown,
} from '../src/domain';

describe('piece body markdown helpers', () => {
  it('formats paragraphs with optional timestamps as Markdown blocks', () => {
    expect(
      formatParagraphsAsMarkdown([
        { timestamp: '2026/12/13 14:30', content: 'First spark' },
        { content: 'Second entry without timestamp' },
        { timestamp: '  ', content: '  Trimmed content  ' },
      ]),
    ).toBe(
      '**2026/12/13 14:30** First spark\n\nSecond entry without timestamp\n\nTrimmed content',
    );
  });

  it('appends markdown additions with blank-line separation', () => {
    expect(appendMarkdownBody('', '## Heading\nText')).toBe(
      '## Heading\nText',
    );
    expect(appendMarkdownBody('First line\n\n', 'Second line')).toBe(
      'First line\n\nSecond line',
    );
    expect(appendMarkdownBody('Existing', '   ')).toBe('Existing');
  });
});
