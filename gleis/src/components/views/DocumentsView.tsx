// src/components/views/DocumentsView.tsx

import { useMemo, useRef, useState, type DragEvent } from 'react';
import {
  ExternalLink,
  Plus,
  FileStack,
  Layers,
  UploadCloud,
  Loader2,
  MonitorUp,
} from 'lucide-react';
import { PaperlessDocument, Task } from '@/types';
import { getDateFullString } from '@atlas/shared/date';
import { IconButton } from '@/components/ui/IconButton';
import ProgressBar from '@/components/ui/ProgressBar';
import SearchBar from '@/components/ui/SearchBar';
import {
  calculateProgressPercent,
  hasDraggedFiles,
  type PaperlessUploadProgress,
} from '@/utils/paperless';

interface Props {
  documents: PaperlessDocument[];
  isLoading: boolean;
  uploadProgress: PaperlessUploadProgress | null;
  openDocument: (paperlessId: number) => void;
  onOpenDocumentOnPC?: (paperlessId: number) => Promise<boolean> | void;
  onUploadDocuments: (files: File[]) => Promise<void>;
  openTaskModal: (task?: Partial<Task>) => void;
}

export default function DocumentsView({
  documents,
  isLoading,
  uploadProgress,
  openDocument,
  onOpenDocumentOnPC,
  onUploadDocuments,
  openTaskModal,
}: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [sendingDocId, setSendingDocId] = useState<number | null>(null);
  const dragDepthRef = useRef(0);

  const isUploading = uploadProgress !== null;
  const uploadPercent = uploadProgress
    ? calculateProgressPercent(uploadProgress.completed, uploadProgress.total)
    : 0;

  const handleOpenOnPC = async (paperlessId: number) => {
    if (!onOpenDocumentOnPC || sendingDocId !== null) return;
    setSendingDocId(paperlessId);
    try {
      await onOpenDocumentOnPC(paperlessId);
    } finally {
      setSendingDocId(null);
    }
  };

  const filteredDocuments = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase();
    if (!query) return documents;
    return documents.filter((doc) =>
      doc.title.toLocaleLowerCase().includes(query),
    );
  }, [documents, searchQuery]);

  // D&Dイベントハンドラ（ファイルドラッグのみに反応し、子要素移動によるチラつきを防ぐ）
  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current += 1;
    if (!isUploading) {
      setIsDragging(true);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = isUploading ? 'none' : 'copy';
    if (!isUploading && !isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    if (!hasDraggedFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);

    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      await onUploadDocuments(files);
    }
  };

  return (
    <div
      className="relative flex flex-col h-full space-y-4"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* ドラッグ中・アップロード中のオーバーレイ */}
      {(isDragging || isUploading) && (
        <div className="absolute inset-0 z-50 pointer-events-none flex flex-col items-center justify-center bg-surface-elevated/85 backdrop-blur-sm rounded-2xl border-2 border-dashed border-neon/50 px-6">
          {uploadProgress ? (
            <div className="w-full max-w-xs flex flex-col items-center text-center">
              <Loader2 className="w-10 h-10 text-neon animate-spin mb-3" />
              <p className="text-sm font-medium text-fg">
                Uploading to Paperless...
              </p>
              {uploadProgress.currentFileName && (
                <p className="text-xs text-fg-secondary mt-1 max-w-full truncate">
                  {uploadProgress.currentFileName}
                </p>
              )}
              <div className="w-full mt-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-fg-muted">
                    {uploadProgress.completed} / {uploadProgress.total} 件完了
                  </span>
                  <span className="text-neon font-bold">{uploadPercent}%</span>
                </div>
                <ProgressBar
                  percent={uploadPercent}
                  fromColor="var(--theme-accent)"
                  toColor="var(--theme-accent-soft)"
                  fillClassName="duration-300"
                />
              </div>
              <p className="text-[11px] text-fg-muted mt-3">
                別タブへ移動してもアップロードは継続されます
              </p>
            </div>
          ) : (
            <>
              <UploadCloud className="w-10 h-10 text-neon mb-3 animate-bounce" />
              <p className="text-sm font-medium text-fg">
                Drop PDF / Image to Upload
              </p>
            </>
          )}
        </div>
      )}
      <div className="flex flex-col h-full">
        <div className="p-4 border-b border-line-subtle bg-surface-faint shrink-0">
          <SearchBar
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search documents..."
          />
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 p-4 noir-scrollbar">
          {isLoading ? (
            <div className="text-sm text-fg-subtle text-center py-4">
              Searching...
            </div>
          ) : filteredDocuments.length === 0 ? (
            <div className="text-sm text-fg-subtle text-center py-4">
              No documents found.
            </div>
          ) : (
            filteredDocuments.map((doc) => (
              <div
                key={doc.id}
                className="group grid grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_auto_auto] items-center gap-x-3 gap-y-2 p-3 bg-surface-subtle hover:bg-surface-hover border border-line-subtle rounded-xl cursor-pointer transition-colors sm:flex sm:justify-between"
              >
                <div className="col-start-1 row-span-3 flex min-w-0 flex-col gap-2 sm:flex-row">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileStack className="w-4 h-4 text-fg-muted shrink-0" />
                    <p className="text-sm font-medium text-fg-secondary truncate leading-snug">
                      {doc.title}
                    </p>
                  </div>

                  <div className="flex flex-nowrap items-center gap-2 shrink-0">
                    {doc.document_type && (
                      <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-neon/10 text-neon border border-neon/20 shrink-0">
                        <Layers className="w-3 h-3" />
                        {doc.document_type}
                      </span>
                    )}
                    {doc.tags?.map((tag) => (
                      <span
                        key={tag}
                        className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-surface-subtle border border-line text-fg-muted shrink-0"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                  {doc.document_date && (
                    <span className="text-xs font-mono text-fg-faint transition-colors group-hover:text-fg-muted sm:hidden">
                      {getDateFullString(doc.document_date)}
                    </span>
                  )}
                </div>

                <div className="col-start-2 row-start-1 flex shrink-0 items-center gap-3 sm:static">
                  {doc.document_date && (
                    <span className="hidden text-xs font-mono text-fg-faint transition-colors group-hover:text-fg-muted sm:inline">
                      {getDateFullString(doc.document_date)}
                    </span>
                  )}

                  <IconButton
                    icon={<Plus />}
                    onClick={() =>
                      openTaskModal({
                        title: doc.title,
                        url: `gleis://document/${doc.paperless_id}`,
                      })
                    }
                    title="タスク化"
                  />
                  {onOpenDocumentOnPC && (
                    <IconButton
                      icon={
                        sendingDocId === doc.paperless_id ? (
                          <Loader2 className="animate-spin text-status-info" />
                        ) : (
                          <MonitorUp className="text-status-info" />
                        )
                      }
                      onClick={() => void handleOpenOnPC(doc.paperless_id)}
                      title="PCで開く"
                    />
                  )}
                  <IconButton
                    icon={<ExternalLink />}
                    onClick={() => openDocument(doc.paperless_id)}
                    title="PDFを開く"
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
