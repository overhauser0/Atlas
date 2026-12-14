import { describe, it, expect } from 'vitest';
import {
  DEFAULT_SLASH_COMMANDS,
  applyIndent,
  applyInlineWrap,
  applyLinkInsert,
  applySlashCommand,
  applySmartEnter,
  applyUrlPaste,
  detectSlashQuery,
  filterSlashCommands,
} from '../src/markdownEditor';

describe('markdownEditor', () => {
  describe('applySmartEnter', () => {
    it('continues bullet, checklist, numbered list, and blockquote lines', () => {
      expect(applySmartEnter('- item', 6, 6)).toEqual({
        nextValue: '- item\n- ',
        selectionStart: 9,
        selectionEnd: 9,
      });

      expect(applySmartEnter('  - [x] done', 12, 12)).toEqual({
        nextValue: '  - [x] done\n  - [ ] ',
        selectionStart: 21,
        selectionEnd: 21,
      });

      expect(applySmartEnter('1. first', 8, 8)).toEqual({
        nextValue: '1. first\n2. ',
        selectionStart: 12,
        selectionEnd: 12,
      });

      expect(applySmartEnter('> quote', 7, 7)).toEqual({
        nextValue: '> quote\n> ',
        selectionStart: 10,
        selectionEnd: 10,
      });
    });

    it('exits list or quote when Enter is pressed on an empty marker line', () => {
      expect(applySmartEnter('- item\n- ', 9, 9)).toEqual({
        nextValue: '- item\n',
        selectionStart: 7,
        selectionEnd: 7,
      });

      expect(applySmartEnter('- [ ] ', 6, 6)).toEqual({
        nextValue: '',
        selectionStart: 0,
        selectionEnd: 0,
      });

      expect(applySmartEnter('2. ', 3, 3)).toEqual({
        nextValue: '',
        selectionStart: 0,
        selectionEnd: 0,
      });

      expect(applySmartEnter('> ', 2, 2)).toEqual({
        nextValue: '',
        selectionStart: 0,
        selectionEnd: 0,
      });
    });

    it('returns null on plain text lines or non-collapsed selection', () => {
      expect(applySmartEnter('hello world', 11, 11)).toBeNull();
      expect(applySmartEnter('- item', 2, 6)).toBeNull();
    });
  });

  describe('applyIndent', () => {
    it('indents and outdents list lines from anywhere on the line', () => {
      const indented = applyIndent('- item', 6, 6, 'indent');
      expect(indented).toEqual({
        nextValue: '  - item',
        selectionStart: 8,
        selectionEnd: 8,
      });

      const outdented = applyIndent('  - item', 8, 8, 'outdent');
      expect(outdented).toEqual({
        nextValue: '- item',
        selectionStart: 6,
        selectionEnd: 6,
      });
    });

    it('indents and outdents multi-line selections', () => {
      const text = '- a\n- b\n- c';
      const indented = applyIndent(text, 0, 7, 'indent');
      expect(indented.nextValue).toBe('  - a\n  - b\n- c');
      expect(indented.selectionStart).toBe(2);
      expect(indented.selectionEnd).toBe(11);

      const outdented = applyIndent(
        indented.nextValue,
        indented.selectionStart,
        indented.selectionEnd,
        'outdent',
      );
      expect(outdented.nextValue).toBe(text);
    });
  });

  describe('applyInlineWrap', () => {
    it('wraps selected text and toggles off when already wrapped', () => {
      const wrapped = applyInlineWrap('hello world', 6, 11, '**');
      expect(wrapped).toEqual({
        nextValue: 'hello **world**',
        selectionStart: 8,
        selectionEnd: 13,
      });

      const unwrapped = applyInlineWrap(
        wrapped.nextValue,
        wrapped.selectionStart,
        wrapped.selectionEnd,
        '**',
      );
      expect(unwrapped).toEqual({
        nextValue: 'hello world',
        selectionStart: 6,
        selectionEnd: 11,
      });
    });
  });

  describe('applyLinkInsert & applyUrlPaste', () => {
    it('wraps selected text with link syntax and selects URL placeholder', () => {
      const res = applyLinkInsert('see Atlas docs', 4, 9);
      expect(res).toEqual({
        nextValue: 'see [Atlas](https://) docs',
        selectionStart: 12,
        selectionEnd: 20,
      });
    });

    it('converts URL paste over selected text into a Markdown link', () => {
      const res = applyUrlPaste('check Atlas now', 6, 11, 'https://atlas.local');
      expect(res).toEqual({
        nextValue: 'check [Atlas](https://atlas.local) now',
        selectionStart: 34,
        selectionEnd: 34,
      });

      expect(applyUrlPaste('check Atlas now', 6, 11, 'not a url')).toBeNull();
      expect(applyUrlPaste('check Atlas now', 6, 6, 'https://atlas.local')).toBeNull();
    });
  });

  describe('slash commands', () => {
    it('detects slash queries at line start (with optional indent) and ignores mid-line slashes', () => {
      expect(detectSlashQuery('/to', 3)).toEqual({
        start: 0,
        end: 3,
        query: 'to',
      });
      expect(detectSlashQuery('first\n  /h2', 11)).toEqual({
        start: 8,
        end: 11,
        query: 'h2',
      });
      expect(detectSlashQuery('https://example.com', 19)).toBeNull();
      expect(detectSlashQuery('foo /bar', 8)).toBeNull();
    });

    it('filters commands by English and Japanese keywords and applies snippet', () => {
      const matches = filterSlashCommands(DEFAULT_SLASH_COMMANDS, 'チェック');
      expect(matches.map((m) => m.id)).toContain('todo');

      const todoCmd = matches.find((m) => m.id === 'todo')!;
      const applied = applySlashCommand('line1\n  /to', { start: 8, end: 11 }, todoCmd);
      expect(applied).toEqual({
        nextValue: 'line1\n  - [ ] ',
        selectionStart: 14,
        selectionEnd: 14,
      });
    });
  });
});
