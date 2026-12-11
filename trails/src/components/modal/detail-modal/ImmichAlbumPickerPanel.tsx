'use client';

import { Images, Loader2, RefreshCw, Search, X } from 'lucide-react';
import AuthImage from '@/components/ui/AuthImage';
import {
  formatImmichAlbumDateRange,
  type RankedImmichAlbum,
} from './immichUtils';

interface ImmichAlbumPickerPanelProps {
  searchQuery: string;
  onChangeSearchQuery: (query: string) => void;
  isLoading: boolean;
  error: string;
  rankedAlbums: RankedImmichAlbum[];
  activeAlbumId: string | null;
  isSavingLink: boolean;
  onRefresh: () => void;
  onClose: () => void;
  onSelectAlbum: (album: RankedImmichAlbum) => void;
}

export default function ImmichAlbumPickerPanel({
  searchQuery,
  onChangeSearchQuery,
  isLoading,
  error,
  rankedAlbums,
  activeAlbumId,
  isSavingLink,
  onRefresh,
  onClose,
  onSelectAlbum,
}: ImmichAlbumPickerPanelProps) {
  return (
    <div className="space-y-2.5 rounded-2xl border border-primary-100 bg-gray-50/70 p-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            aria-label="Immich アルバムを検索"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                onClose();
              }
            }}
            placeholder="アルバム名で検索..."
            className="w-full rounded-xl border border-gray-200 bg-white py-1.5 pl-8 pr-3 text-xs font-medium text-gray-800 placeholder:text-gray-400 focus:border-primary-400 focus:outline-none"
          />
        </div>
        <button
          type="button"
          disabled={isLoading}
          onClick={onRefresh}
          title="アルバム一覧を再読み込み"
          aria-label="アルバム一覧を再読み込み"
          className="rounded-lg border border-gray-200 bg-white p-1.5 text-gray-500 hover:bg-gray-50 hover:text-gray-700 disabled:opacity-50 transition-colors"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
          />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="アルバム選択を閉じる"
          className="rounded-lg border border-gray-200 bg-white p-1.5 text-gray-500 hover:bg-gray-50 hover:text-gray-700 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-xs text-gray-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Immich のアルバム一覧を読み込み中...</span>
        </div>
      ) : error ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-red-100 bg-red-50/70 px-3 py-2 text-xs text-red-600">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="shrink-0 font-bold underline"
          >
            再試行
          </button>
        </div>
      ) : rankedAlbums.length === 0 ? (
        <p className="py-5 text-center text-xs text-gray-400">
          {searchQuery.trim()
            ? '条件に一致するアルバムが見つかりませんでした'
            : 'Immich にアルバムがありません'}
        </p>
      ) : (
        <div className="max-h-64 space-y-1 overflow-y-auto pr-0.5 trails-scrollbar">
          {rankedAlbums.map((album) => {
            const isCurrent = album.id === activeAlbumId;
            const albumRange = formatImmichAlbumDateRange(
              album.startDate,
              album.endDate,
            );
            return (
              <button
                key={album.id}
                type="button"
                disabled={isSavingLink || isCurrent}
                onClick={() => onSelectAlbum(album)}
                className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                  isCurrent
                    ? 'border-primary-200 bg-primary-50/70 cursor-default'
                    : 'border-transparent bg-white hover:border-primary-200 hover:bg-primary-50/40 disabled:opacity-50'
                }`}
              >
                <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-gray-100 border border-gray-200/60">
                  {album.albumThumbnailAssetId ? (
                    <AuthImage
                      src={`/immich/assets/${encodeURIComponent(album.albumThumbnailAssetId)}/thumbnail`}
                      alt={album.albumName}
                      className="h-full w-full"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-gray-300">
                      <Images className="w-4 h-4" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-gray-800">
                      {album.albumName}
                    </span>
                    {album.isDateMatch && (
                      <span className="shrink-0 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 border border-emerald-200/70">
                        期間一致
                      </span>
                    )}
                    {isCurrent && (
                      <span className="shrink-0 rounded-md bg-primary-100 px-1.5 py-0.5 text-[10px] font-bold text-primary-700">
                        紐づけ中
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-gray-400">
                    <span>{album.assetCount}枚</span>
                    {albumRange && (
                      <span className="font-mono">{albumRange}</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
