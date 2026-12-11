// src/hooks/usePaperless.ts
import { useState, useCallback, useRef } from 'react';
import { atlasFetch } from '@atlas/shared/api';
import { PaperlessDocument } from '@/types';
import {
  buildPaperlessViewUrl,
  type PaperlessUploadProgress,
  type PaperlessUploadResult,
} from '@/utils/paperless';

export const usePaperless = () => {
  const [documents, setDocuments] = useState<PaperlessDocument[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [uploadProgress, setUploadProgress] =
    useState<PaperlessUploadProgress | null>(null);
  const isUploadingRef = useRef(false);

  const isUploading = uploadProgress !== null;

  // 起動時にWorkのドキュメント一覧を一括取得する
  const fetchDocuments = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent ?? false;
      if (!silent) {
        setIsLoading(true);
      }
      try {
        const params = new URLSearchParams();
        params.append('correspondent', 'Work');

        const res = await atlasFetch(`/paperless?${params.toString()}`, {
          method: 'GET',
        });

        if (!res.ok) throw new Error('Failed to fetch documents');

        const data = await res.json();
        setDocuments(data.documents || []);
        return true;
      } catch (e) {
        console.warn('Fetch Documents Error:', e);
        return false;
      } finally {
        if (!silent) {
          setIsLoading(false);
        }
      }
    },
    [],
  );

  const getDocumentViewUrl = useCallback(
    async (
      paperlessId: number,
      options?: { absolute?: boolean },
    ): Promise<string | null> => {
      try {
        // BFF 経由でワンタイムチケットを発行（60秒有効・1回限り）
        const res = await atlasFetch(`/paperless/${paperlessId}/ticket`, {
          method: 'POST',
        });

        if (!res.ok) throw new Error('Failed to get view ticket');

        const { ticket } = (await res.json()) as { ticket: string };
        return buildPaperlessViewUrl(ticket, {
          absolute: options?.absolute,
        });
      } catch (e) {
        console.error('Get Document View URL Error:', e);
        return null;
      }
    },
    [],
  );

  const openDocument = useCallback(
    async (paperlessId: number) => {
      const viewUrl = await getDocumentViewUrl(paperlessId);
      if (!viewUrl) return;
      window.open(viewUrl, '_blank', 'noopener,noreferrer');
    },
    [getDocumentViewUrl],
  );

  // アップロード処理（1件ずつ進捗を更新し、部分失敗時も残りのファイルを処理する）
  const uploadDocuments = useCallback(
    async (files: File[]): Promise<PaperlessUploadResult | null> => {
      if (files.length === 0) {
        return {
          total: 0,
          succeeded: 0,
          failed: 0,
          succeededFileNames: [],
          failedFileNames: [],
        };
      }
      if (isUploadingRef.current) {
        return null;
      }

      isUploadingRef.current = true;
      let completed = 0;
      let succeeded = 0;
      let failed = 0;
      const succeededFileNames: string[] = [];
      const failedFileNames: string[] = [];

      setUploadProgress({
        total: files.length,
        completed: 0,
        succeeded: 0,
        failed: 0,
        currentFileName: files[0]?.name ?? null,
      });

      try {
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          if (i > 0) {
            setUploadProgress({
              total: files.length,
              completed,
              succeeded,
              failed,
              currentFileName: file.name,
            });
          }

          try {
            const formData = new FormData();
            formData.append('file', file);

            const res = await atlasFetch(`/paperless/upload`, {
              method: 'POST',
              body: formData,
            });

            if (!res.ok) throw new Error(`Failed to upload ${file.name}`);

            succeeded += 1;
            succeededFileNames.push(file.name);
          } catch (e) {
            console.warn(`Upload Document Error (${file.name}):`, e);
            failed += 1;
            failedFileNames.push(file.name);
          } finally {
            completed += 1;
            setUploadProgress({
              total: files.length,
              completed,
              succeeded,
              failed,
              currentFileName: files[i + 1]?.name ?? file.name,
            });
          }
        }

        return {
          total: files.length,
          succeeded,
          failed,
          succeededFileNames,
          failedFileNames,
        };
      } finally {
        isUploadingRef.current = false;
        setUploadProgress(null);
      }
    },
    [],
  );

  const syncDocuments = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await atlasFetch('/paperless/sync', {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Failed to sync documents');
      await fetchDocuments();
    } catch (e) {
      console.warn(e);
    } finally {
      setIsLoading(false);
    }
  }, [fetchDocuments]);

  return {
    documents,
    isLoading,
    isUploading,
    uploadProgress,
    syncDocuments,
    fetchDocuments,
    getDocumentViewUrl,
    openDocument,
    uploadDocuments,
  };
};
