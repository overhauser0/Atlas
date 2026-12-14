// packages/shared/src/hooks/useLocalPieceImageUpload.ts

import { useCallback, useRef, useState } from 'react';
import {
  extractImageFilesFromDataTransfer,
  formatMarkdownImage,
  insertMarkdownBlockAtSelection,
  uploadPieceMedia,
  type UploadedMediaAsset,
} from '../media';

interface UseLocalPieceImageUploadOptions {
  pieceId?: string | null;
  value: string;
  onChange: (nextValue: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  disabled?: boolean;
  onUploaded?: (media: UploadedMediaAsset) => void;
  onError?: (message: string) => void;
}

const stripExtension = (filename: string): string =>
  filename.replace(/\.[^.]+$/, '');

/**
 * LOCAL Piece の Markdown 本文エディタ向け画像アップロードフック。
 * クリップボード貼り付け・ドラッグ＆ドロップ・ファイル選択から
 * /api/atlas/media へアップロードし、カーソル位置に Markdown 画像記法を挿入する。
 */
export function useLocalPieceImageUpload({
  pieceId,
  value,
  onChange,
  textareaRef,
  disabled = false,
  onUploaded,
  onError,
}: UseLocalPieceImageUploadOptions) {
  const [isUploading, setIsUploading] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onUploadedRef = useRef(onUploaded);
  const onErrorRef = useRef(onError);
  const pieceIdRef = useRef(pieceId);

  valueRef.current = value;
  onChangeRef.current = onChange;
  onUploadedRef.current = onUploaded;
  onErrorRef.current = onError;
  pieceIdRef.current = pieceId;

  const uploadFiles = useCallback(
    async (files: File[]) => {
      if (disabled || files.length === 0) return;

      const el = textareaRef.current;
      let cursorStart = el?.selectionStart ?? valueRef.current.length;
      let cursorEnd = el?.selectionEnd ?? cursorStart;

      setIsUploading(true);
      try {
        for (const file of files) {
          try {
            const media = await uploadPieceMedia(file, {
              localPieceId: pieceIdRef.current,
            });
            const alt = stripExtension(media.original_filename || file.name || 'image');
            const markdownImage = formatMarkdownImage(alt, media.url);
            const currentValue = valueRef.current;
            const safeStart = Math.min(cursorStart, currentValue.length);
            const safeEnd = Math.min(cursorEnd, currentValue.length);
            const { nextValue, nextCursor } = insertMarkdownBlockAtSelection(
              currentValue,
              markdownImage,
              safeStart,
              safeEnd,
            );

            valueRef.current = nextValue;
            onChangeRef.current(nextValue);
            cursorStart = nextCursor;
            cursorEnd = nextCursor;
            onUploadedRef.current?.(media);
          } catch (error) {
            const message =
              error instanceof Error
                ? error.message
                : '画像のアップロードに失敗しました';
            onErrorRef.current?.(message);
          }
        }

        if (el) {
          const finalCursor = cursorStart;
          requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(finalCursor, finalCursor);
          });
        }
      } finally {
        setIsUploading(false);
      }
    },
    [disabled, textareaRef],
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      if (disabled) return;
      const imageFiles = extractImageFilesFromDataTransfer(e.clipboardData);
      if (imageFiles.length === 0) return;
      e.preventDefault();
      void uploadFiles(imageFiles);
    },
    [disabled, uploadFiles],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent<HTMLTextAreaElement>) => {
      if (disabled) return;
      const types = Array.from(e.dataTransfer?.types ?? []);
      if (!types.includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isDragOver) setIsDragOver(true);
    },
    [disabled, isDragOver],
  );

  const handleDragLeave = useCallback(() => {
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLTextAreaElement>) => {
      setIsDragOver(false);
      if (disabled) return;
      const imageFiles = extractImageFilesFromDataTransfer(e.dataTransfer);
      if (imageFiles.length === 0) return;
      e.preventDefault();
      void uploadFiles(imageFiles);
    },
    [disabled, uploadFiles],
  );

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      e.target.value = '';
      if (files.length === 0) return;
      void uploadFiles(files);
    },
    [uploadFiles],
  );

  const openFilePicker = useCallback(() => {
    if (disabled || isUploading) return;
    fileInputRef.current?.click();
  }, [disabled, isUploading]);

  return {
    isUploading,
    isDragOver,
    fileInputRef,
    uploadFiles,
    handlePaste,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleFileInputChange,
    openFilePicker,
  };
}
