import { describe, expect, it } from 'vitest';
import {
  MAX_MEDIA_FILE_SIZE_BYTES,
  formatMarkdownImage,
  insertMarkdownBlockAtSelection,
  validateMediaFile,
} from '../src/media';

describe('@atlas/shared/media', () => {
  it('validates allowed image file types and size limits', () => {
    const validPng = new File([new Uint8Array([1, 2, 3])], 'thumb.png', {
      type: 'image/png',
    });
    expect(validateMediaFile(validPng)).toBeNull();

    const emptyFile = new File([], 'empty.png', { type: 'image/png' });
    expect(validateMediaFile(emptyFile)).toContain('空のファイル');

    const svgFile = new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' });
    expect(validateMediaFile(svgFile)).toContain('PNG / JPEG / WebP / GIF');

    const hugeFile = {
      size: MAX_MEDIA_FILE_SIZE_BYTES + 1,
      type: 'image/png',
      name: 'huge.png',
    } as File;
    expect(validateMediaFile(hugeFile)).toContain('10MB');
  });

  it('escapes brackets and newlines in Markdown image alt text', () => {
    expect(
      formatMarkdownImage(
        'Canva [v2]\nthumb',
        '/api/atlas/media/550e8400-e29b-41d4-a716-446655440000',
      ),
    ).toBe(
      '![Canva \\[v2\\] thumb](/api/atlas/media/550e8400-e29b-41d4-a716-446655440000)',
    );
  });

  it('inserts block Markdown image with clean surrounding newlines', () => {
    const img = '![shot](/api/atlas/media/550e8400-e29b-41d4-a716-446655440000)';

    expect(insertMarkdownBlockAtSelection('', img, 0, 0)).toEqual({
      nextValue: `${img}\n`,
      nextCursor: img.length + 1,
    });

    expect(insertMarkdownBlockAtSelection('Hello', img, 5, 5)).toEqual({
      nextValue: `Hello\n\n${img}\n`,
      nextCursor: `Hello\n\n${img}\n`.length,
    });

    expect(insertMarkdownBlockAtSelection('Hello\nWorld', img, 5, 5)).toEqual({
      nextValue: `Hello\n\n${img}\n\nWorld`,
      nextCursor: `Hello\n\n${img}\n`.length,
    });
  });
});
