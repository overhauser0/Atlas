'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FolderPlus,
  Link2,
  Loader2,
  MapPin,
  RefreshCw,
  UserRoundPlus,
} from 'lucide-react';
import { atlasFetch } from '@atlas/shared/api';
import AssetGrid, { type Asset } from '@/components/ui/AssetGrid';
import { useToast } from '@/components/ui/Toast';
import { formatPersonName } from '@/utils/person';
import {
  buildDefaultAlbumName,
  buildImmichRangeLabel,
  extractImmichAlbumIdFromUrl,
  extractSuggestedPrefectures,
  filterUnlinkedMatchedPeople,
  type ImmichMatchedPerson,
} from './immichUtils';
import { normalizeTimeForApi } from './sparkUtils';

const IMMICH_BASE_URL =
  process.env.NEXT_PUBLIC_IMMICH_URL?.trim().replace(/\/+$/, '') || '';

interface LinkedPersonLike {
  id: string;
  family_name: string;
  given_name: string | null;
}

interface CreatedAlbumState {
  id: string;
  albumName: string;
  assetCount: number;
}

interface DetailImmichSectionProps {
  pieceId: string | null;
  pieceSource: string;
  pieceTitle: string;
  pieceUrl: string;
  startDate: string | null;
  startTime: string | null;
  endDate: string | null;
  endTime: string | null;
  hasInvalidSchedule: boolean;
  isPiece: boolean;
  currentPrefs: string[];
  linkedPeople: LinkedPersonLike[];
  onLinkPerson: (person: LinkedPersonLike) => Promise<boolean>;
  onAddPrefs: (prefsToAdd: string[]) => void;
  onSetPieceUrl?: (url: string) => void;
}

export default function DetailImmichSection({
  pieceId,
  pieceSource,
  pieceTitle,
  pieceUrl,
  startDate,
  startTime,
  endDate,
  endTime,
  hasInvalidSchedule,
  isPiece,
  currentPrefs,
  linkedPeople,
  onLinkPerson,
  onAddPrefs,
  onSetPieceUrl,
}: DetailImmichSectionProps) {
  const { addToast } = useToast();
  const [photos, setPhotos] = useState<Asset[]>([]);
  const [matchedPeople, setMatchedPeople] = useState<ImmichMatchedPerson[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isGridExpanded, setIsGridExpanded] = useState(false);

  const [busyPersonIds, setBusyPersonIds] = useState<Set<string>>(new Set());
  const [isBulkLinkingPeople, setIsBulkLinkingPeople] = useState(false);

  const [isAlbumFormOpen, setIsAlbumFormOpen] = useState(false);
  const [albumNameDraft, setAlbumNameDraft] = useState('');
  const [isCreatingAlbum, setIsCreatingAlbum] = useState(false);
  const [isSyncingAlbum, setIsSyncingAlbum] = useState(false);
  const [createdAlbum, setCreatedAlbum] = useState<CreatedAlbumState | null>(
    null,
  );

  const startDateKey = startDate?.slice(0, 10) || null;
  const endDateKey = endDate?.slice(0, 10) || null;
  const normalizedStartTime = startDateKey
    ? normalizeTimeForApi(startTime)
    : null;
  const normalizedEndTime = startDateKey ? normalizeTimeForApi(endTime) : null;

  const canFetch = Boolean(startDateKey && !hasInvalidSchedule);

  const rangeLabel = useMemo(
    () =>
      buildImmichRangeLabel({
        startDate: startDateKey,
        endDate: endDateKey,
        startTime,
        endTime,
      }),
    [startDateKey, endDateKey, startTime, endTime],
  );

  useEffect(() => {
    setCreatedAlbum(null);
    setIsAlbumFormOpen(false);
    setIsGridExpanded(false);
  }, [pieceId]);

  const fetchPhotos = useCallback(
    async (signal?: AbortSignal) => {
      if (!startDateKey || hasInvalidSchedule) {
        setPhotos([]);
        setMatchedPeople([]);
        setError('');
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError('');

      const body: Record<string, unknown> = {
        startDate: startDateKey,
        withPeople: true,
      };
      if (endDateKey && endDateKey >= startDateKey) {
        body.endDate = endDateKey;
      }
      if (normalizedStartTime) {
        body.startTime = normalizedStartTime;
      }
      if (normalizedEndTime) {
        body.endTime = normalizedEndTime;
      }

      try {
        const res = await atlasFetch('/immich/search', {
          method: 'POST',
          body: JSON.stringify(body),
          signal,
        });
        if (!res.ok) {
          throw new Error(`写真の取得に失敗しました (${res.status})`);
        }
        const json = (await res.json()) as {
          data?: Asset[];
          matchedPeople?: ImmichMatchedPerson[];
        };
        if (signal?.aborted) return;

        const items = Array.isArray(json.data) ? json.data : [];
        const sorted = [...items].sort((a, b) =>
          (a.localDateTime ?? '').localeCompare(b.localDateTime ?? ''),
        );
        setPhotos(sorted);
        setMatchedPeople(
          Array.isArray(json.matchedPeople) ? json.matchedPeople : [],
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        console.error('Failed to fetch Piece Immich photos:', err);
        setError('Immich から写真を取得できませんでした');
        setPhotos([]);
        setMatchedPeople([]);
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [
      startDateKey,
      endDateKey,
      normalizedStartTime,
      normalizedEndTime,
      hasInvalidSchedule,
    ],
  );

  useEffect(() => {
    if (!canFetch) {
      setPhotos([]);
      setMatchedPeople([]);
      setError('');
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    void fetchPhotos(controller.signal);
    return () => controller.abort();
  }, [canFetch, fetchPhotos]);

  const unlinkedPeople = useMemo(
    () => filterUnlinkedMatchedPeople(matchedPeople, linkedPeople),
    [matchedPeople, linkedPeople],
  );

  const suggestedPrefs = useMemo(
    () => (isPiece ? extractSuggestedPrefectures(photos, currentPrefs) : []),
    [isPiece, photos, currentPrefs],
  );

  const canLinkPeople = Boolean(
    pieceId && (pieceSource === 'NOTION' || pieceSource === 'LOCAL'),
  );

  const linkedAlbumIdFromUrl = useMemo(
    () =>
      IMMICH_BASE_URL
        ? extractImmichAlbumIdFromUrl(pieceUrl, IMMICH_BASE_URL)
        : null,
    [pieceUrl],
  );
  const activeAlbumId = createdAlbum?.id ?? linkedAlbumIdFromUrl;
  const activeAlbumUrl =
    activeAlbumId && IMMICH_BASE_URL
      ? `${IMMICH_BASE_URL}/albums/${activeAlbumId}`
      : null;

  const handleOpenAlbumForm = () => {
    setAlbumNameDraft(
      buildDefaultAlbumName(pieceTitle, startDateKey, endDateKey),
    );
    setIsAlbumFormOpen(true);
  };

  const handleCreateAlbum = async () => {
    const albumName = albumNameDraft.trim();
    if (!albumName || photos.length === 0 || isCreatingAlbum) return;

    setIsCreatingAlbum(true);
    try {
      const res = await atlasFetch('/immich/albums', {
        method: 'POST',
        body: JSON.stringify({
          albumName,
          assetIds: photos.map((photo) => photo.id),
        }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(
          errBody?.message || `アルバム作成に失敗しました (${res.status})`,
        );
      }
      const json = (await res.json()) as { data?: CreatedAlbumState };
      if (!json.data?.id) {
        throw new Error('アルバム作成レスポンスが不正です');
      }
      setCreatedAlbum(json.data);
      setIsAlbumFormOpen(false);
      addToast(
        `Immich アルバム「${json.data.albumName}」を作成しました (${json.data.assetCount}枚)`,
        'info',
      );
    } catch (err) {
      console.error('Failed to create Immich album:', err);
      addToast('Immich アルバムの作成に失敗しました', 'alert');
    } finally {
      setIsCreatingAlbum(false);
    }
  };

  const handleSyncAlbum = async () => {
    if (!activeAlbumId || photos.length === 0 || isSyncingAlbum) return;

    setIsSyncingAlbum(true);
    try {
      const res = await atlasFetch(
        `/immich/albums/${encodeURIComponent(activeAlbumId)}/assets`,
        {
          method: 'PUT',
          body: JSON.stringify({
            assetIds: photos.map((photo) => photo.id),
          }),
        },
      );
      if (!res.ok) {
        throw new Error(`アルバム同期に失敗しました (${res.status})`);
      }
      const json = (await res.json()) as {
        data?: { added: number; duplicates: number; failed: number };
      };
      const added = json.data?.added ?? 0;
      const failed = json.data?.failed ?? 0;

      if (failed > 0) {
        addToast(
          `アルバムに ${added}枚追加しました（${failed}枚失敗）`,
          'alert',
        );
      } else if (added > 0) {
        addToast(`アルバムに ${added}枚の写真を追加しました`, 'info');
      } else {
        addToast('すべての写真は既にアルバムに含まれています', 'info');
      }
    } catch (err) {
      console.error('Failed to sync Immich album:', err);
      addToast('Immich アルバムの同期に失敗しました', 'alert');
    } finally {
      setIsSyncingAlbum(false);
    }
  };

  const handleLinkSinglePerson = async (person: ImmichMatchedPerson) => {
    if (isBulkLinkingPeople || busyPersonIds.has(person.id)) return;
    setBusyPersonIds((prev) => new Set(prev).add(person.id));
    try {
      const ok = await onLinkPerson({
        id: person.id,
        family_name: person.family_name,
        given_name: person.given_name,
      });
      if (ok) {
        addToast(`${formatPersonName(person)} を紐づけました`, 'info');
      }
    } finally {
      setBusyPersonIds((prev) => {
        const next = new Set(prev);
        next.delete(person.id);
        return next;
      });
    }
  };

  const handleLinkAllPeople = async () => {
    if (isBulkLinkingPeople || unlinkedPeople.length === 0) return;
    setIsBulkLinkingPeople(true);
    let linkedCount = 0;
    try {
      for (const person of unlinkedPeople) {
        const ok = await onLinkPerson({
          id: person.id,
          family_name: person.family_name,
          given_name: person.given_name,
        });
        if (ok) linkedCount++;
      }
      if (linkedCount > 0) {
        addToast(`${linkedCount}人の人物を紐づけました`, 'info');
      }
    } finally {
      setIsBulkLinkingPeople(false);
    }
  };

  if (!canFetch) return null;

  return (
    <section className="bg-white rounded-3xl border border-gray-100 p-5 shadow-sm space-y-3.5">
      {/* ヘッダー */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-primary-500" />
            <span className="trails-section-label">
              Immich Photos ({photos.length})
            </span>
          </div>
          {rangeLabel && (
            <span className="rounded-lg bg-gray-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-gray-500">
              {rangeLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {photos.length > 0 && !activeAlbumId && !isAlbumFormOpen && (
            <button
              type="button"
              onClick={handleOpenAlbumForm}
              className="inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 text-xs font-bold text-primary-700 hover:bg-primary-100 transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>アルバム作成</span>
            </button>
          )}

          {photos.length > 0 && activeAlbumId && (
            <>
              <button
                type="button"
                disabled={isSyncingAlbum}
                onClick={() => void handleSyncAlbum()}
                className="inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 text-xs font-bold text-primary-700 hover:bg-primary-100 disabled:opacity-50 transition-colors"
              >
                {isSyncingAlbum ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>アルバム同期</span>
              </button>

              {activeAlbumUrl && (
                <a
                  href={activeAlbumUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
                >
                  <span>Immichで開く</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}

              {activeAlbumUrl &&
                onSetPieceUrl &&
                pieceUrl.trim() !== activeAlbumUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      onSetPieceUrl(activeAlbumUrl);
                      addToast(
                        'アルバム URL を設定しました（Save で保存）',
                        'info',
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-600 hover:border-primary-300 hover:text-primary-700 transition-colors"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>URLにセット</span>
                  </button>
                )}
            </>
          )}

          {photos.length > 6 && (
            <button
              type="button"
              onClick={() => setIsGridExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
            >
              {isGridExpanded ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  <span>折りたたむ</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  <span>すべて表示</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            disabled={isLoading}
            onClick={() => void fetchPhotos()}
            title="写真を再読み込み"
            aria-label="写真を再読み込み"
            className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50 transition-colors"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
            />
          </button>
        </div>
      </div>

      {/* アルバム作成インラインフォーム */}
      {isAlbumFormOpen && photos.length > 0 && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-2xl border border-primary-100 bg-primary-50/50 p-3">
          <input
            type="text"
            aria-label="Immich アルバム名"
            value={albumNameDraft}
            onChange={(e) => setAlbumNameDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void handleCreateAlbum();
              } else if (e.key === 'Escape') {
                e.stopPropagation();
                setIsAlbumFormOpen(false);
              }
            }}
            placeholder="アルバム名を入力..."
            disabled={isCreatingAlbum}
            className="flex-1 min-w-0 rounded-xl border border-primary-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-800 placeholder:text-gray-400 focus:border-primary-400 focus:outline-none"
          />
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={!albumNameDraft.trim() || isCreatingAlbum}
              onClick={() => void handleCreateAlbum()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-600 disabled:opacity-50 transition-colors"
            >
              {isCreatingAlbum && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{photos.length}枚で作成</span>
            </button>
            <button
              type="button"
              disabled={isCreatingAlbum}
              onClick={() => setIsAlbumFormOpen(false)}
              className="rounded-xl bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-500 border border-gray-200 hover:bg-gray-50 transition-colors"
            >
              キャンセル
            </button>
          </div>
        </div>
      )}

      {/* コンテンツ */}
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-5 text-xs text-gray-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Immich から写真を読み込み中...</span>
        </div>
      ) : error ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-100 bg-red-50/70 px-4 py-3 text-xs text-red-600">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchPhotos()}
            className="shrink-0 font-bold underline hover:text-red-700"
          >
            再試行
          </button>
        </div>
      ) : photos.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-200 bg-gray-50/50 py-4 text-center text-xs text-gray-400">
          この期間の写真は見つかりませんでした
        </p>
      ) : (
        <div className="space-y-3.5">
          <AssetGrid
            assets={photos}
            wrap={isGridExpanded}
            emptyMessage={false}
          />

          {/* 顔認識からの人物提案 */}
          {canLinkPeople && unlinkedPeople.length > 0 && (
            <div className="space-y-2 border-t border-gray-100 pt-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500">
                  <UserRoundPlus className="w-3.5 h-3.5 text-primary-500" />
                  <span>写真に写っている人物（追加候補）</span>
                </div>
                {unlinkedPeople.length > 1 && (
                  <button
                    type="button"
                    disabled={isBulkLinkingPeople}
                    onClick={() => void handleLinkAllPeople()}
                    className="text-[11px] font-bold text-primary-600 hover:text-primary-700 disabled:opacity-50"
                  >
                    {isBulkLinkingPeople ? '紐づけ中...' : 'すべて紐づけ'}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {unlinkedPeople.map((person) => {
                  const isBusy =
                    isBulkLinkingPeople || busyPersonIds.has(person.id);
                  return (
                    <button
                      key={person.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleLinkSinglePerson(person)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-primary-200/80 bg-primary-50/60 px-2.5 py-1 text-xs font-semibold text-primary-700 hover:bg-primary-100 disabled:opacity-50 transition-colors"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <span>+</span>
                      )}
                      <span>{formatPersonName(person)}</span>
                      <span className="text-[10px] font-mono text-primary-500">
                        {person.photoCount}枚
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* EXIF からの都道府県提案 */}
          {suggestedPrefs.length > 0 && (
            <div className="space-y-2 border-t border-gray-100 pt-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500">
                  <MapPin className="w-3.5 h-3.5 text-sky-500" />
                  <span>写真の撮影地（都道府県候補）</span>
                </div>
                {suggestedPrefs.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      onAddPrefs(suggestedPrefs);
                      addToast(
                        `${suggestedPrefs.join('・')} を都道府県に追加しました（Save で保存）`,
                        'info',
                      );
                    }}
                    className="text-[11px] font-bold text-sky-600 hover:text-sky-700"
                  >
                    すべて追加
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {suggestedPrefs.map((pref) => (
                  <button
                    key={pref}
                    type="button"
                    onClick={() => {
                      onAddPrefs([pref]);
                      addToast(
                        `${pref} を都道府県に追加しました（Save で保存）`,
                        'info',
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100 transition-colors"
                  >
                    <span>+</span>
                    <span>{pref}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
