import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchLocalPieceBody } from '../pieceBody';

interface UseLocalPieceBodyOptions {
  pieceId: string;
  enabled: boolean;
  onLoaded?: (body: string) => void;
}

/** LOCAL Piece の本文（Markdown）を GET /pieces/:id から遅延取得・状態管理するフック。 */
export function useLocalPieceBody({
  pieceId,
  enabled,
  onLoaded,
}: UseLocalPieceBodyOptions) {
  const [loadedBody, setLoadedBody] = useState('');
  const [isLoaded, setIsLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const onLoadedRef = useRef(onLoaded);
  onLoadedRef.current = onLoaded;

  const loadBody = useCallback(
    async (targetPieceId: string, signal?: AbortSignal) => {
      if (!targetPieceId) return;
      setIsLoading(true);
      setError('');
      try {
        const fetched = await fetchLocalPieceBody(targetPieceId, { signal });
        if (signal?.aborted) return;
        setLoadedBody(fetched);
        setIsLoaded(true);
        onLoadedRef.current?.(fetched);
      } catch (err) {
        if (signal?.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        console.error('Failed to load local piece body:', err);
        setError('本文の取得に失敗しました');
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!enabled || !pieceId) return;
    if (isLoaded) return;

    const controller = new AbortController();
    void loadBody(pieceId, controller.signal);
    return () => controller.abort();
  }, [enabled, pieceId, isLoaded, loadBody]);

  const markSynced = useCallback((nextBody: string) => {
    setLoadedBody(nextBody);
    setIsLoaded(true);
    setError('');
  }, []);

  const resetBody = useCallback(() => {
    setLoadedBody('');
    setIsLoaded(false);
    setIsLoading(false);
    setError('');
  }, []);

  return {
    loadedBody,
    isLoaded,
    isLoading,
    error,
    loadBody,
    markSynced,
    resetBody,
  };
}
