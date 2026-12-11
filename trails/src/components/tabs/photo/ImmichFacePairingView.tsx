'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckSquare,
  EyeOff,
  Loader2,
  RefreshCw,
  ScanFace,
  X,
} from 'lucide-react';
import { atlasFetch } from '@atlas/shared/api';
import type { LifeItem, Person } from '@/types';
import { useConfirm } from '@atlas/shared/hooks/useConfirm';
import ConfirmModal from '@/components/modal/ConfirmModal';
import AuthImage from '@/components/ui/AuthImage';
import { useToast } from '@/components/ui/Toast';
import ImmichFacePairingModal from './ImmichFacePairingModal';

interface UnnamedImmichFace {
  id: string;
  thumbnailPath?: string | null;
  isHidden: boolean;
}

interface UnnamedPeopleApiResponse {
  data?: {
    people?: UnnamedImmichFace[];
    page?: number;
    size?: number;
    hasNextPage?: boolean;
  };
}

interface ImmichFacePairingViewProps {
  people: Person[];
  events: LifeItem[];
  onRefreshPeople: () => Promise<void>;
}

const PAGE_SIZE = 48;

export default function ImmichFacePairingView({
  people,
  events,
  onRefreshPeople,
}: ImmichFacePairingViewProps) {
  const { addToast } = useToast();
  const { confirm, confirmProps } = useConfirm();

  const [faces, setFaces] = useState<UnnamedImmichFace[]>([]);
  const [page, setPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState('');

  // モーダル選択中の顔
  const [activeFaceId, setActiveFaceId] = useState<string | null>(null);

  // 複数選択（一括非表示）モード
  const [isSelectMode, setIsSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isBulkHiding, setIsBulkHiding] = useState(false);

  const loadFaces = useCallback(
    async (targetPage: number, append: boolean, signal?: AbortSignal) => {
      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
        setError('');
      }

      try {
        const res = await atlasFetch(
          `/immich/people/unnamed?page=${targetPage}&size=${PAGE_SIZE}`,
          { method: 'GET', signal },
        );
        if (!res.ok) {
          throw new Error(
            `未割り当ての人物一覧の取得に失敗しました (${res.status})`,
          );
        }
        const json = (await res.json()) as UnnamedPeopleApiResponse;
        if (signal?.aborted) return;

        const nextItems = Array.isArray(json.data?.people)
          ? json.data.people
          : [];
        setPage(targetPage);
        setHasNextPage(Boolean(json.data?.hasNextPage));
        setFaces((prev) => {
          if (!append) return nextItems;
          const existing = new Set(prev.map((item) => item.id));
          return [
            ...prev,
            ...nextItems.filter((item) => !existing.has(item.id)),
          ];
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        console.error('Failed to load unnamed Immich people:', err);
        const message =
          err instanceof Error
            ? err.message
            : '未割り当ての人物一覧の取得に失敗しました';
        if (append) {
          addToast(message, 'alert');
        } else {
          setError(message);
        }
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [addToast],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadFaces(1, false, controller.signal);
    return () => controller.abort();
  }, [loadFaces]);

  const handleToggleSelectMode = () => {
    setIsSelectMode((prev) => {
      if (prev) setSelectedIds(new Set());
      return !prev;
    });
  };

  const handleToggleFaceSelection = (faceId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(faceId)) {
        next.delete(faceId);
      } else {
        next.add(faceId);
      }
      return next;
    });
  };

  const handleBulkHide = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0 || isBulkHiding) return;

    const confirmed = await confirm(
      'まとめて非表示の確認',
      <>選択した {ids.length} 件の顔を Immich で非表示にしますか？</>,
      '非表示にする',
      'キャンセル',
    );
    if (!confirmed) return;

    setIsBulkHiding(true);
    try {
      const res = await atlasFetch('/immich/people/hide', {
        method: 'POST',
        body: JSON.stringify({ personIds: ids }),
      });
      if (!res.ok) {
        throw new Error(`一括非表示に失敗しました (${res.status})`);
      }
      const json = (await res.json().catch(() => null)) as {
        data?: { hiddenIds?: string[]; failedIds?: string[] };
      } | null;

      const hiddenSet = new Set(json?.data?.hiddenIds ?? []);
      const failedCount = json?.data?.failedIds?.length ?? 0;

      if (hiddenSet.size > 0) {
        setFaces((prev) => prev.filter((face) => !hiddenSet.has(face.id)));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          hiddenSet.forEach((id) => next.delete(id));
          return next;
        });
      }

      if (failedCount > 0) {
        addToast(
          `${hiddenSet.size}件を非表示にしました（${failedCount}件失敗）`,
          'alert',
        );
      } else {
        addToast(`${hiddenSet.size}件の顔を非表示にしました`, 'info');
        setIsSelectMode(false);
        setSelectedIds(new Set());
      }
    } catch (err) {
      console.error('Failed to bulk hide Immich faces:', err);
      addToast('一括非表示に失敗しました', 'alert');
    } finally {
      setIsBulkHiding(false);
    }
  };

  const handleFaceResolved = (resolvedFaceId: string) => {
    setFaces((prev) => prev.filter((face) => face.id !== resolvedFaceId));
    setSelectedIds((prev) => {
      if (!prev.has(resolvedFaceId)) return prev;
      const next = new Set(prev);
      next.delete(resolvedFaceId);
      return next;
    });
    setActiveFaceId(null);
  };

  return (
    <div className="space-y-4">
      {/* ツールバー */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <ScanFace className="w-4 h-4 text-primary-500" />
          {isSelectMode ? (
            <span className="font-bold text-primary-700">
              {selectedIds.size}件を選択中
            </span>
          ) : (
            <span>
              名前未設定の顔{' '}
              <strong className="text-gray-900 font-bold tabular-nums">
                {faces.length}件
              </strong>
              {hasNextPage ? '+' : ''}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSelectMode ? (
            <>
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  disabled={isBulkHiding}
                  onClick={() => setSelectedIds(new Set())}
                  className="rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50 transition-colors"
                >
                  選択解除
                </button>
              )}
              <button
                type="button"
                disabled={selectedIds.size === 0 || isBulkHiding}
                onClick={() => void handleBulkHide()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-500 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-600 disabled:opacity-40 transition-colors"
              >
                {isBulkHiding ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" />
                )}
                <span>まとめて非表示 ({selectedIds.size})</span>
              </button>
              <button
                type="button"
                disabled={isBulkHiding}
                onClick={handleToggleSelectMode}
                className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-100 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>完了</span>
              </button>
            </>
          ) : (
            <>
              {faces.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleSelectMode}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>複数選択</span>
                </button>
              )}
              <button
                type="button"
                disabled={isLoading || isLoadingMore}
                onClick={() => void loadFaces(1, false)}
                title="一覧を再読み込み"
                aria-label="一覧を再読み込み"
                className="trails-nav-icon-btn"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
                />
              </button>
            </>
          )}
        </div>
      </div>

      {/* グリッド本体 */}
      {isLoading ? (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-10 flex items-center justify-center gap-2 text-sm font-medium text-gray-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Immich から未割り当ての顔を読み込み中...</span>
        </div>
      ) : error ? (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-8 text-center space-y-3">
          <p className="text-sm font-medium text-red-500">{error}</p>
          <button
            type="button"
            onClick={() => void loadFaces(1, false)}
            className="text-xs font-bold text-primary-600 hover:underline"
          >
            再試行
          </button>
        </div>
      ) : faces.length === 0 ? (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-10 text-center space-y-2">
          <ScanFace className="w-8 h-8 text-gray-300 mx-auto" />
          <p className="text-sm font-semibold text-gray-500">
            未割り当ての顔はありません
          </p>
          <p className="text-xs text-gray-400">
            Immich 上の人物はすべて名前が設定されているか非表示になっています。
          </p>
        </div>
      ) : (
        <section className="bg-white rounded-3xl shadow-sm border border-gray-100 p-4 md:p-5 space-y-5">
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {faces.map((face) => {
              const isSelected = selectedIds.has(face.id);
              return (
                <button
                  key={face.id}
                  type="button"
                  aria-pressed={isSelectMode ? isSelected : undefined}
                  onClick={() => {
                    if (isSelectMode) {
                      handleToggleFaceSelection(face.id);
                    } else {
                      setActiveFaceId(face.id);
                    }
                  }}
                  className={`relative group aspect-square rounded-2xl overflow-hidden bg-gray-100 transition-all focus:outline-none focus:ring-2 focus:ring-primary-500 ${
                    isSelectMode && isSelected
                      ? 'ring-2 ring-primary-500 ring-offset-2'
                      : 'border border-gray-200/80 hover:shadow-md'
                  }`}
                >
                  <AuthImage
                    src={`/immich/people/${encodeURIComponent(face.id)}/thumbnail`}
                    alt="未割り当ての顔"
                    className={`w-full h-full object-cover transition-transform duration-300 ${
                      isSelectMode && isSelected
                        ? 'scale-95 brightness-90'
                        : 'group-hover:scale-105'
                    }`}
                  />

                  {isSelectMode && (
                    <span
                      aria-hidden="true"
                      className={`absolute top-2 right-2 w-6 h-6 rounded-full flex items-center justify-center border-2 transition-colors shadow-xs ${
                        isSelected
                          ? 'bg-primary-500 border-primary-500 text-white'
                          : 'bg-white/85 border-gray-300 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {hasNextPage && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                disabled={isLoadingMore}
                onClick={() => void loadFaces(page + 1, true)}
                className="inline-flex items-center gap-2 rounded-2xl border border-gray-200 bg-gray-50 px-5 py-2.5 text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-50 transition-colors"
              >
                {isLoadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isLoadingMore ? '読み込み中...' : 'もっと読み込む'}</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* 顔ペアリングモーダル */}
      {activeFaceId && (
        <ImmichFacePairingModal
          faceId={activeFaceId}
          people={people}
          events={events}
          onClose={() => setActiveFaceId(null)}
          onResolved={handleFaceResolved}
          onRefreshPeople={onRefreshPeople}
        />
      )}

      <ConfirmModal {...confirmProps} />
    </div>
  );
}
