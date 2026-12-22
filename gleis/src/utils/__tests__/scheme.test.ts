import { describe, expect, it } from 'vitest';
import { parseGleisLink, resolveTaskLink } from '../scheme';

describe('parseGleisLink', () => {
  it('parses valid gleis:// links', () => {
    expect(parseGleisLink('gleis://view/daily')).toEqual({
      type: 'view',
      target: 'daily',
      rawUrl: 'gleis://view/daily',
    });
    expect(parseGleisLink('gleis://document/42')).toEqual({
      type: 'document',
      target: '42',
      rawUrl: 'gleis://document/42',
    });
    expect(parseGleisLink('gleis://task/piece-123')).toEqual({
      type: 'task',
      target: 'piece-123',
      rawUrl: 'gleis://task/piece-123',
    });
  });

  it('returns null for non-gleis URLs', () => {
    expect(parseGleisLink('https://example.com')).toBeNull();
    expect(parseGleisLink('')).toBeNull();
  });
});

describe('resolveTaskLink', () => {
  it('returns null for empty, whitespace, or nullish values', () => {
    expect(resolveTaskLink('')).toBeNull();
    expect(resolveTaskLink('   ')).toBeNull();
    expect(resolveTaskLink(null)).toBeNull();
    expect(resolveTaskLink(undefined)).toBeNull();
  });

  it('blocks dangerous schemes', () => {
    expect(resolveTaskLink('javascript:alert(1)')).toBeNull();
    expect(resolveTaskLink('  JAVASCRIPT:void(0) ')).toBeNull();
    expect(resolveTaskLink('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(resolveTaskLink('vbscript:msgbox(1)')).toBeNull();
  });

  it('resolves http/https URLs as external anchors with trimmed value', () => {
    expect(resolveTaskLink('  https://example.com/path?q=1  ')).toEqual({
      kind: 'external-anchor',
      url: 'https://example.com/path?q=1',
    });
    expect(resolveTaskLink('http://localhost:3000')).toEqual({
      kind: 'external-anchor',
      url: 'http://localhost:3000',
    });
  });

  it('resolves gleis:// links with appropriate detail modal close behavior', () => {
    expect(resolveTaskLink('gleis://view/kanban')).toEqual({
      kind: 'gleis-action',
      url: 'gleis://view/kanban',
      shouldCloseDetailModal: true,
    });
    expect(resolveTaskLink('gleis://action/aiagent')).toEqual({
      kind: 'gleis-action',
      url: 'gleis://action/aiagent',
      shouldCloseDetailModal: true,
    });
    expect(resolveTaskLink('gleis://document/99')).toEqual({
      kind: 'gleis-action',
      url: 'gleis://document/99',
      shouldCloseDetailModal: false,
    });
    expect(resolveTaskLink('gleis://task/abc')).toEqual({
      kind: 'gleis-action',
      url: 'gleis://task/abc',
      shouldCloseDetailModal: false,
    });
  });

  it('resolves other custom app schemes as actions without closing detail modal', () => {
    expect(resolveTaskLink('notion://www.notion.so/page')).toEqual({
      kind: 'gleis-action',
      url: 'notion://www.notion.so/page',
      shouldCloseDetailModal: false,
    });
  });
});
