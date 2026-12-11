'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPieceBlocks, type NotionBlock } from '../notion';

interface UseNotionBlocksOptions {
  pieceId: string | null | undefined;
  enabled: boolean;
  depth?: number;
}

export function useNotionBlocks({
  pieceId,
  enabled,
  depth = 2,
}: UseNotionBlocksOptions) {
  const [blocks, setBlocks] = useState<NotionBlock[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const loadedPieceIdRef = useRef<string | null>(null);

  const loadBlocks = useCallback(
    async (targetPieceId: string, signal?: AbortSignal) => {
      if (!targetPieceId) return;
      setIsLoading(true);
      setError('');
      try {
        const fetched = await fetchPieceBlocks(targetPieceId, {
          depth,
          signal,
        });
        if (signal?.aborted) return;
        setBlocks(fetched);
        loadedPieceIdRef.current = targetPieceId;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        console.error('Failed to load Notion blocks:', err);
        setError('Notion 本文の取得に失敗しました');
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [depth],
  );

  useEffect(() => {
    if (!enabled || !pieceId) return;
    if (loadedPieceIdRef.current === pieceId) return;

    const controller = new AbortController();
    void loadBlocks(pieceId, controller.signal);
    return () => controller.abort();
  }, [enabled, pieceId, loadBlocks]);

  const appendBlocks = useCallback((newBlocks: NotionBlock[]) => {
    if (newBlocks.length === 0) return;
    setBlocks((prev) => [...(prev ?? []), ...newBlocks]);
  }, []);

  const resetBlocks = useCallback(() => {
    setBlocks(null);
    setError('');
    setIsLoading(false);
    loadedPieceIdRef.current = null;
  }, []);

  return {
    blocks,
    setBlocks,
    isLoading,
    error,
    loadBlocks,
    appendBlocks,
    resetBlocks,
  };
}
