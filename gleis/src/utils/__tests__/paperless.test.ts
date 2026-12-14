import { describe, expect, it } from 'vitest';
import {
  buildPaperlessViewUrl,
  calculateProgressPercent,
  extractPaperlessDocumentId,
  formatPaperlessUploadToast,
  getAtlasPublicHttpUrl,
  hasDraggedFiles,
  isSupportedPaperlessFile,
  partitionPaperlessUploadFiles,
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

  describe('isSupportedPaperlessFile & partitionPaperlessUploadFiles', () => {
    it('accepts PDF and image MIME types as well as extension fallback when MIME is empty', () => {
      expect(
        isSupportedPaperlessFile({ name: 'invoice.pdf', type: 'application/pdf' }),
      ).toBe(true);
      expect(
        isSupportedPaperlessFile({ name: 'receipt.png', type: 'image/png' }),
      ).toBe(true);
      expect(isSupportedPaperlessFile({ name: 'scan.PDF', type: '' })).toBe(true);
      expect(isSupportedPaperlessFile({ name: 'photo.heic', type: '' })).toBe(
        true,
      );
      expect(
        isSupportedPaperlessFile({ name: 'notes.txt', type: 'text/plain' }),
      ).toBe(false);
      expect(isSupportedPaperlessFile({ name: 'archive.zip', type: '' })).toBe(
        false,
      );
    });

    it('partitions supported and unsupported files cleanly', () => {
      const files = [
        { name: 'a.pdf', type: 'application/pdf' },
        { name: 'b.txt', type: 'text/plain' },
        { name: 'c.jpg', type: 'image/jpeg' },
      ];
      const { validFiles, skippedFiles } = partitionPaperlessUploadFiles(files);
      expect(validFiles.map((f) => f.name)).toEqual(['a.pdf', 'c.jpg']);
      expect(skippedFiles.map((f) => f.name)).toEqual(['b.txt']);
    });
  });

  describe('hasDraggedFiles', () => {
    it('returns true only when DataTransfer types contains Files', () => {
      expect(hasDraggedFiles({ types: ['Files', 'text/plain'] })).toBe(true);
      expect(hasDraggedFiles({ types: ['text/plain', 'text/html'] })).toBe(false);
      expect(hasDraggedFiles(null)).toBe(false);
      expect(hasDraggedFiles(undefined)).toBe(false);
    });
  });

  describe('calculateProgressPercent', () => {
    it('calculates rounded clamped percentages safely', () => {
      expect(calculateProgressPercent(0, 3)).toBe(0);
      expect(calculateProgressPercent(1, 3)).toBe(33);
      expect(calculateProgressPercent(2, 3)).toBe(67);
      expect(calculateProgressPercent(3, 3)).toBe(100);
      expect(calculateProgressPercent(5, 3)).toBe(100);
      expect(calculateProgressPercent(-1, 3)).toBe(0);
      expect(calculateProgressPercent(1, 0)).toBe(0);
    });
  });

  describe('formatPaperlessUploadToast', () => {
    it('returns null when total is 0', () => {
      expect(
        formatPaperlessUploadToast({
          total: 0,
          succeeded: 0,
          failed: 0,
          succeededFileNames: [],
          failedFileNames: [],
        }),
      ).toBeNull();
    });

    it('formats single and multiple successful uploads', () => {
      expect(
        formatPaperlessUploadToast({
          total: 1,
          succeeded: 1,
          failed: 0,
          succeededFileNames: ['contract.pdf'],
          failedFileNames: [],
        }),
      ).toEqual({
        message: '「contract.pdf」を Paperless に送信しました',
        type: 'info',
        icon: 'document',
      });

      expect(
        formatPaperlessUploadToast({
          total: 3,
          succeeded: 3,
          failed: 0,
          succeededFileNames: ['a.pdf', 'b.pdf', 'c.pdf'],
          failedFileNames: [],
        }),
      ).toEqual({
        message: '3件の書類を Paperless に送信しました',
        type: 'info',
        icon: 'document',
      });
    });

    it('formats partial and complete failures as alert toasts', () => {
      expect(
        formatPaperlessUploadToast({
          total: 3,
          succeeded: 2,
          failed: 1,
          succeededFileNames: ['a.pdf', 'b.pdf'],
          failedFileNames: ['bad.pdf'],
        }),
      ).toEqual({
        message: '2件送信完了・1件失敗（bad.pdf）',
        type: 'alert',
        icon: 'alert',
      });

      expect(
        formatPaperlessUploadToast({
          total: 3,
          succeeded: 0,
          failed: 3,
          succeededFileNames: [],
          failedFileNames: ['a.pdf', 'b.pdf', 'c.pdf'],
        }),
      ).toEqual({
        message: 'アップロードに失敗しました（a.pdf, b.pdf ほか1件）',
        type: 'alert',
        icon: 'alert',
      });
    });
  });
});
