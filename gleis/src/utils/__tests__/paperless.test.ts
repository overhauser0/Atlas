import { describe, expect, it } from 'vitest';
import {
  buildPaperlessViewUrl,
  extractPaperlessDocumentId,
  getAtlasPublicHttpUrl,
} from '../paperless';

describe('gleis paperless utilities', () => {
  describe('getAtlasPublicHttpUrl', () => {
    it('converts wss/ws URLs to https/http without trailing slash', () => {
      expect(getAtlasPublicHttpUrl('wss://atlas.example.com/')).toBe(
        'https://atlas.example.com',
      );
      expect(getAtlasPublicHttpUrl('ws://localhost:5675///')).toBe(
        'http://localhost:5675',
      );
      expect(getAtlasPublicHttpUrl('https://atlas.example.com/base/')).toBe(
        'https://atlas.example.com/base',
      );
    });

    it('returns null for empty, invalid, or non-http/ws URLs', () => {
      expect(getAtlasPublicHttpUrl(undefined)).toBeNull();
      expect(getAtlasPublicHttpUrl('')).toBeNull();
      expect(getAtlasPublicHttpUrl('not-a-url')).toBeNull();
      expect(getAtlasPublicHttpUrl('javascript:alert(1)')).toBeNull();
    });
  });

  describe('buildPaperlessViewUrl', () => {
    it('builds public cross-origin atlas-server URL when wsUrl is configured', () => {
      expect(
        buildPaperlessViewUrl('ticket-123', {
          wsUrl: 'wss://atlas.example.com',
          absolute: true,
        }),
      ).toBe('https://atlas.example.com/paperless/view?ticket=ticket-123');
    });

    it('falls back to relative proxy path when absolute is false and wsUrl is absent', () => {
      expect(
        buildPaperlessViewUrl('t/1+2', {
          wsUrl: undefined,
          absolute: false,
        }),
      ).toBe('/api/paperless/view?ticket=t%2F1%2B2');
    });

    it('uses origin for absolute fallback when wsUrl is absent, and returns null without valid origin', () => {
      expect(
        buildPaperlessViewUrl('ticket-abc', {
          wsUrl: undefined,
          origin: 'https://gleis.example.com',
          absolute: true,
        }),
      ).toBe('https://gleis.example.com/api/paperless/view?ticket=ticket-abc');

      expect(
        buildPaperlessViewUrl('ticket-abc', {
          wsUrl: undefined,
          origin: null,
          absolute: true,
        }),
      ).toBeNull();

      expect(
        buildPaperlessViewUrl('   ', {
          wsUrl: 'wss://atlas.example.com',
          absolute: true,
        }),
      ).toBeNull();
    });
  });

  describe('extractPaperlessDocumentId', () => {
    it('extracts positive integer IDs from gleis://document/<id>', () => {
      expect(extractPaperlessDocumentId('gleis://document/42')).toBe(42);
    });

    it('returns null for non-document schemes or invalid IDs', () => {
      expect(extractPaperlessDocumentId('https://example.com')).toBeNull();
      expect(extractPaperlessDocumentId('gleis://task/42')).toBeNull();
      expect(extractPaperlessDocumentId('gleis://document/0')).toBeNull();
      expect(extractPaperlessDocumentId('gleis://document/abc')).toBeNull();
      expect(extractPaperlessDocumentId('')).toBeNull();
    });
  });
});
