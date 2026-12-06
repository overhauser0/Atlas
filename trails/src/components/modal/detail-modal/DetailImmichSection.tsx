'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FolderHeart,
  FolderPlus,
  Images,
  Link2,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Unlink,
  UserRoundPlus,
  X,
} from 'lucide-react';
import { atlasFetch } from '@atlas/shared/api';
import AssetGrid, { type Asset } from '@/components/ui/AssetGrid';
import AuthImage from '@/components/ui/AuthImage';
import { useToast } from '@/components/ui/Toast';
import { formatPersonName } from '@/utils/person';
import {
  buildDefaultAlbumName,
  buildImmichRangeLabel,
  extractSuggestedPrefectures,
  filterUnlinkedMatchedPeople,
  formatImmichAlbumDateRange,
  rankAndFilterImmichAlbums,
  type ImmichAlbumListItem,
  type ImmichMatchedPerson,
  type PieceImmichAlbumLink,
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

type PhotoViewMode = 'range' | 'album';

interface DetailImmichSectionProps {
  pieceId: string | null;
  pieceSource: string;
  pieceTitle: string;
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
}

export default function DetailImmichSection({
  pieceId,
  pieceSource,
  pieceTitle,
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
}: DetailImmichSectionProps) {
  const { addToast } = useToast();

  // 期間写真 state
  const [rangePhotos, setRangePhotos] = useState<Asset[]>([]);
  const [rangeMatchedPeople, setRangeMatchedPeople] = useState<
    ImmichMatchedPerson[]
  >([]);
  const [isLoadingRange, setIsLoadingRange] = useState(false);
  const [rangeError, setRangeError] = useState('');

  // アルバム紐づけ state（DB 保存）
  const [linkedAlbum, setLinkedAlbum] = useState<PieceImmichAlbumLink | null>(
    null,
  );
  const [unsavedCreatedAlbum, setUnsavedCreatedAlbum] =
    useState<CreatedAlbumState | null>(null);
  const [isLoadingLink, setIsLoadingLink] = useState(false);
  const [isSavingLink, setIsSavingLink] = useState(false);
  const [isUnlinking, setIsUnlinking] = useState(false);

  // アルバム内写真 state（タブ切替時に遅延取得）
  const [viewMode, setViewMode] = useState<PhotoViewMode>('range');
  const [albumPhotos, setAlbumPhotos] = useState<Asset[]>([]);
  const [albumMatchedPeople, setAlbumMatchedPeople] = useState<
    ImmichMatchedPerson[]
  >([]);
  const [loadedAlbumId, setLoadedAlbumId] = useState<string | null>(null);
  const [isLoadingAlbumPhotos, setIsLoadingAlbumPhotos] = useState(false);
  const [albumPhotosError, setAlbumPhotosError] = useState('');

  // 既存アルバムピッカー state（開いたときだけ Immich API を叩く）
  const [isAlbumPickerOpen, setIsAlbumPickerOpen] = useState(false);
  const [availableAlbums, setAvailableAlbums] = useState<
    ImmichAlbumListItem[] | null
  >(null);
  const [isLoadingAlbumsList, setIsLoadingAlbumsList] = useState(false);
  const [albumsListError, setAlbumsListError] = useState('');
  const [albumSearchQuery, setAlbumSearchQuery] = useState('');

  // 新規アルバム作成・同期 state
  const [isAlbumFormOpen, setIsAlbumFormOpen] = useState(false);
  const [albumNameDraft, setAlbumNameDraft] = useState('');
  const [isCreatingAlbum, setIsCreatingAlbum] = useState(false);
  const [isSyncingAlbum, setIsSyncingAlbum] = useState(false);

  // 表示・人物紐づけ state
  const [isGridExpanded, setIsGridExpanded] = useState(false);
  const [busyPersonIds, setBusyPersonIds] = useState<Set<string>>(new Set());
  const [isBulkLinkingPeople, setIsBulkLinkingPeople] = useState(false);

  const isSavedPiece = Boolean(
    pieceId && (pieceSource === 'NOTION' || pieceSource === 'LOCAL'),
  );
  const savedSource: 'NOTION' | 'LOCAL' | null =
    pieceSource === 'NOTION' || pieceSource === 'LOCAL' ? pieceSource : null;

  const startDateKey = startDate?.slice(0, 10) || null;
  const endDateKey = endDate?.slice(0, 10) || null;
  const normalizedStartTime = startDateKey
    ? normalizeTimeForApi(startTime)
    : null;
  const normalizedEndTime = startDateKey ? normalizeTimeForApi(endTime) : null;

  const canFetchRange = Boolean(startDateKey && !hasInvalidSchedule);

  const activeAlbumId =
    linkedAlbum?.immich_album_id ?? unsavedCreatedAlbum?.id ?? null;
  const activeAlbumName =
    linkedAlbum?.album_name ||
    unsavedCreatedAlbum?.albumName ||
    'Immich アルバム';
  const activeAlbumUrl =
    activeAlbumId && IMMICH_BASE_URL
      ? `${IMMICH_BASE_URL}/albums/${activeAlbumId}`
      : null;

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

  // Piece が切り替わったらローカル UI 状態をリセット
  useEffect(() => {
    setLinkedAlbum(null);
    setUnsavedCreatedAlbum(null);
    setAlbumPhotos([]);
    setAlbumMatchedPeople([]);
    setLoadedAlbumId(null);
    setAlbumPhotosError('');
    setViewMode('range');
    setIsAlbumFormOpen(false);
    setIsAlbumPickerOpen(false);
    setAlbumSearchQuery('');
    setIsGridExpanded(false);
  }, [pieceId, pieceSource]);

  // 保存済み Piece の DB アルバム紐づけを取得（ローカル DB のみ・Immich 通信なし）
  useEffect(() => {
    if (!isSavedPiece || !pieceId || !savedSource) {
      setLinkedAlbum(null);
      setIsLoadingLink(false);
      return;
    }

    const controller = new AbortController();
    const loadLinkedAlbum = async () => {
      setIsLoadingLink(true);
      try {
        const res = await atlasFetch(
          `/pieces/${encodeURIComponent(pieceId)}/immich-album?source=${savedSource}`,
          { signal: controller.signal },
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          data?: PieceImmichAlbumLink | null;
        };
        if (controller.signal.aborted) return;
        setLinkedAlbum(json.data ?? null);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        console.error('Failed to load linked Immich album:', err);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingLink(false);
        }
      }
    };

    void loadLinkedAlbum();
    return () => controller.abort();
  }, [isSavedPiece, pieceId, savedSource]);

  // 日付範囲がなく紐づけアルバムがある場合は自動で「アルバム内」表示へ
  useEffect(() => {
    if (!canFetchRange && activeAlbumId) {
      setViewMode('album');
    } else if (!activeAlbumId && viewMode === 'album') {
      setViewMode('range');
    }
  }, [canFetchRange, activeAlbumId, viewMode]);

  // 期間写真の取得
  const fetchRangePhotos = useCallback(
    async (signal?: AbortSignal) => {
      if (!startDateKey || hasInvalidSchedule) {
        setRangePhotos([]);
        setRangeMatchedPeople([]);
        setRangeError('');
        setIsLoadingRange(false);
        return;
      }

      setIsLoadingRange(true);
      setRangeError('');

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
        setRangePhotos(sorted);
        setRangeMatchedPeople(
          Array.isArray(json.matchedPeople) ? json.matchedPeople : [],
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        console.error('Failed to fetch Piece Immich photos:', err);
        setRangeError('Immich から写真を取得できませんでした');
        setRangePhotos([]);
        setRangeMatchedPeople([]);
      } finally {
        if (!signal?.aborted) {
          setIsLoadingRange(false);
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
    if (!canFetchRange) {
      setRangePhotos([]);
      setRangeMatchedPeople([]);
      setRangeError('');
      setIsLoadingRange(false);
      return;
    }

    const controller = new AbortController();
    void fetchRangePhotos(controller.signal);
    return () => controller.abort();
  }, [canFetchRange, fetchRangePhotos]);

  // アルバム内写真の取得（遅延ロード）
  const fetchAlbumPhotos = useCallback(
    async (albumId: string, signal?: AbortSignal) => {
      setIsLoadingAlbumPhotos(true);
      setAlbumPhotosError('');

      try {
        const res = await atlasFetch('/immich/search', {
          method: 'POST',
          body: JSON.stringify({ albumId, withPeople: true }),
          signal,
        });
        if (!res.ok) {
          throw new Error(`アルバム写真の取得に失敗しました (${res.status})`);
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
        setAlbumPhotos(sorted);
        setAlbumMatchedPeople(
          Array.isArray(json.matchedPeople) ? json.matchedPeople : [],
        );
        setLoadedAlbumId(albumId);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        console.error('Failed to fetch Immich album photos:', err);
        setAlbumPhotosError('アルバム内の写真を取得できませんでした');
        setAlbumPhotos([]);
        setAlbumMatchedPeople([]);
      } finally {
        if (!signal?.aborted) {
          setIsLoadingAlbumPhotos(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (viewMode !== 'album' || !activeAlbumId) return;
    if (loadedAlbumId === activeAlbumId) return;

    const controller = new AbortController();
    void fetchAlbumPhotos(activeAlbumId, controller.signal);
    return () => controller.abort();
  }, [viewMode, activeAlbumId, loadedAlbumId, fetchAlbumPhotos]);

  // 既存アルバム一覧の取得（ピッカーを開いたときだけ）
  const fetchAvailableAlbums = useCallback(async () => {
    setIsLoadingAlbumsList(true);
    setAlbumsListError('');
    try {
      const res = await atlasFetch('/immich/albums');
      if (!res.ok) {
        throw new Error(`アルバム一覧の取得に失敗しました (${res.status})`);
      }
      const json = (await res.json()) as { data?: ImmichAlbumListItem[] };
      setAvailableAlbums(Array.isArray(json.data) ? json.data : []);
    } catch (err) {
      console.error('Failed to fetch Immich albums:', err);
      setAlbumsListError('Immich のアルバム一覧を取得できませんでした');
    } finally {
      setIsLoadingAlbumsList(false);
    }
  }, []);

  const handleToggleAlbumPicker = () => {
    if (isAlbumPickerOpen) {
      setIsAlbumPickerOpen(false);
      return;
    }
    setIsAlbumFormOpen(false);
    setIsAlbumPickerOpen(true);
    if (availableAlbums === null && !isLoadingAlbumsList) {
      void fetchAvailableAlbums();
    }
  };

  const rankedAlbums = useMemo(
    () =>
      rankAndFilterImmichAlbums(
        availableAlbums ?? [],
        albumSearchQuery,
        startDateKey,
        endDateKey,
      ),
    [availableAlbums, albumSearchQuery, startDateKey, endDateKey],
  );

  // DB へ紐づけを保存する共通ヘルパー
  const persistAlbumLink = useCallback(
    async (
      albumId: string,
      albumName: string,
    ): Promise<PieceImmichAlbumLink | null> => {
      if (!isSavedPiece || !pieceId || !savedSource) return null;
      const res = await atlasFetch(
        `/pieces/${encodeURIComponent(pieceId)}/immich-album`,
        {
          method: 'PUT',
          body: JSON.stringify({
            source: savedSource,
            immich_album_id: albumId,
            album_name: albumName,
          }),
        },
      );
      if (!res.ok) {
        throw new Error(`アルバムの紐づけに失敗しました (${res.status})`);
      }
      const json = (await res.json()) as { data?: PieceImmichAlbumLink };
      return json.data ?? null;
    },
    [isSavedPiece, pieceId, savedSource],
  );

  const handleSelectExistingAlbum = async (album: ImmichAlbumListItem) => {
    if (isSavingLink || !isSavedPiece) return;
    setIsSavingLink(true);
    try {
      const saved = await persistAlbumLink(album.id, album.albumName);
      if (saved) {
        setLinkedAlbum(saved);
        setUnsavedCreatedAlbum(null);
        if (loadedAlbumId !== album.id) {
          setLoadedAlbumId(null);
          setAlbumPhotos([]);
          setAlbumMatchedPeople([]);
        }
        setIsAlbumPickerOpen(false);
        setAlbumSearchQuery('');
        if (!canFetchRange) {
          setViewMode('album');
        }
        addToast(`アルバム「${album.albumName}」を紐づけました`, 'info');
      }
    } catch (err) {
      console.error('Failed to link Immich album:', err);
      addToast('アルバムの紐づけに失敗しました', 'alert');
    } finally {
      setIsSavingLink(false);
    }
  };

  const handleUnlinkAlbum = async () => {
    if (!isSavedPiece || !pieceId || !savedSource || isUnlinking) return;
    setIsUnlinking(true);
    try {
      const res = await atlasFetch(
        `/pieces/${encodeURIComponent(pieceId)}/immich-album?source=${savedSource}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        throw new Error(`紐づけ解除に失敗しました (${res.status})`);
      }
      setLinkedAlbum(null);
      setUnsavedCreatedAlbum(null);
      setAlbumPhotos([]);
      setAlbumMatchedPeople([]);
      setLoadedAlbumId(null);
      setAlbumPhotosError('');
      setViewMode('range');
      addToast(
        'アルバムの紐づけを解除しました（Immich 上のアルバムは残ります）',
        'info',
      );
    } catch (err) {
      console.error('Failed to unlink Immich album:', err);
      addToast('アルバムの紐づけ解除に失敗しました', 'alert');
    } finally {
      setIsUnlinking(false);
    }
  };

  const handleOpenAlbumForm = () => {
    setIsAlbumPickerOpen(false);
    setAlbumNameDraft(
      buildDefaultAlbumName(pieceTitle, startDateKey, endDateKey),
    );
    setIsAlbumFormOpen(true);
  };

  const handleCreateAlbum = async () => {
    const albumName = albumNameDraft.trim();
    if (!albumName || rangePhotos.length === 0 || isCreatingAlbum) return;

    setIsCreatingAlbum(true);
    try {
      const res = await atlasFetch('/immich/albums', {
        method: 'POST',
        body: JSON.stringify({
          albumName,
          assetIds: rangePhotos.map((photo) => photo.id),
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

      const created = json.data;
      setIsAlbumFormOpen(false);

      if (isSavedPiece) {
        try {
          const saved = await persistAlbumLink(created.id, created.albumName);
          if (saved) {
            setLinkedAlbum(saved);
            setUnsavedCreatedAlbum(null);
            setLoadedAlbumId(null);
            // アルバム一覧キャッシュがあれば無効化して次回最新を取得
            setAvailableAlbums(null);
            addToast(
              `Immich アルバム「${created.albumName}」を作成し、紐づけました (${created.assetCount}枚)`,
              'info',
            );
            return;
          }
        } catch (linkErr) {
          console.error('Created album but failed to persist link:', linkErr);
          setUnsavedCreatedAlbum(created);
          addToast(
            `アルバム「${created.albumName}」は作成しましたが、紐づけ保存に失敗しました`,
            'alert',
          );
          return;
        }
      }

      setUnsavedCreatedAlbum(created);
      addToast(
        `Immich アルバム「${created.albumName}」を作成しました (${created.assetCount}枚)`,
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
    if (!activeAlbumId || rangePhotos.length === 0 || isSyncingAlbum) return;

    setIsSyncingAlbum(true);
    try {
      const res = await atlasFetch(
        `/immich/albums/${encodeURIComponent(activeAlbumId)}/assets`,
        {
          method: 'PUT',
          body: JSON.stringify({
            assetIds: rangePhotos.map((photo) => photo.id),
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

      if (added > 0 && loadedAlbumId === activeAlbumId) {
        void fetchAlbumPhotos(activeAlbumId);
      }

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

  // アクティブ表示モードに応じた写真・人物・都道府県候補
  const isAlbumView = viewMode === 'album' && Boolean(activeAlbumId);
  const displayedPhotos = isAlbumView ? albumPhotos : rangePhotos;
  const displayedMatchedPeople = isAlbumView
    ? albumMatchedPeople
    : rangeMatchedPeople;
  const isDisplayedLoading = isAlbumView
    ? isLoadingAlbumPhotos
    : isLoadingRange;
  const displayedError = isAlbumView ? albumPhotosError : rangeError;

  const unlinkedPeople = useMemo(
    () => filterUnlinkedMatchedPeople(displayedMatchedPeople, linkedPeople),
    [displayedMatchedPeople, linkedPeople],
  );

  const suggestedPrefs = useMemo(
    () =>
      isPiece ? extractSuggestedPrefectures(displayedPhotos, currentPrefs) : [],
    [isPiece, displayedPhotos, currentPrefs],
  );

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

  const handleRefreshDisplayed = () => {
    if (isAlbumView && activeAlbumId) {
      void fetchAlbumPhotos(activeAlbumId);
    } else if (canFetchRange) {
      void fetchRangePhotos();
    }
  };

  if (!canFetchRange && !isSavedPiece) return null;

  const showPhotoContent = canFetchRange || Boolean(activeAlbumId);

  return (
    <section className="bg-white rounded-3xl border border-gray-100 p-5 shadow-sm space-y-3.5">
      {/* ヘッダー */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-primary-500" />
            <span className="trails-section-label">
              Immich Photos
              {showPhotoContent ? ` (${displayedPhotos.length})` : ''}
            </span>
          </div>
          {!isAlbumView && rangeLabel && (
            <span className="rounded-lg bg-gray-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-gray-500">
              {rangeLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!activeAlbumId && isSavedPiece && (
            <button
              type="button"
              onClick={handleToggleAlbumPicker}
              disabled={isLoadingLink}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                isAlbumPickerOpen
                  ? 'border-primary-300 bg-primary-50 text-primary-700'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-primary-300 hover:text-primary-700'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>既存アルバムを紐づけ</span>
            </button>
          )}

          {rangePhotos.length > 0 && !activeAlbumId && !isAlbumFormOpen && (
            <button
              type="button"
              onClick={handleOpenAlbumForm}
              className="inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 text-xs font-bold text-primary-700 hover:bg-primary-100 transition-colors"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>アルバム作成</span>
            </button>
          )}

          {displayedPhotos.length > 6 && (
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

          {showPhotoContent && (
            <button
              type="button"
              disabled={isDisplayedLoading}
              onClick={handleRefreshDisplayed}
              title="写真を再読み込み"
              aria-label="写真を再読み込み"
              className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:opacity-50 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isDisplayedLoading ? 'animate-spin' : ''}`}
              />
            </button>
          )}
        </div>
      </div>

      {/* 紐づけ済みアルバム情報バー */}
      {activeAlbumId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary-100 bg-primary-50/40 px-3.5 py-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <FolderHeart className="w-4 h-4 text-primary-500 shrink-0" />
            <span className="truncate text-xs font-bold text-gray-800">
              {activeAlbumName}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {rangePhotos.length > 0 && (
              <button
                type="button"
                disabled={isSyncingAlbum}
                onClick={() => void handleSyncAlbum()}
                className="inline-flex items-center gap-1 rounded-lg bg-primary-500 px-2.5 py-1 text-xs font-bold text-white hover:bg-primary-600 disabled:opacity-50 transition-colors"
              >
                {isSyncingAlbum ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>アルバム同期</span>
              </button>
            )}

            {activeAlbumUrl && (
              <a
                href={activeAlbumUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <span>Immichで開く</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}

            {isSavedPiece && (
              <>
                <button
                  type="button"
                  onClick={handleToggleAlbumPicker}
                  disabled={isSavingLink || isUnlinking}
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs font-semibold text-gray-600 hover:border-primary-300 hover:text-primary-700 disabled:opacity-50 transition-colors"
                >
                  <Link2 className="w-3 h-3" />
                  <span>変更</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleUnlinkAlbum()}
                  disabled={isSavingLink || isUnlinking}
                  title="紐づけを解除（Immich のアルバム自体は削除されません）"
                  className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs font-semibold text-gray-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 transition-colors"
                >
                  {isUnlinking ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Unlink className="w-3 h-3" />
                  )}
                  <span>解除</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* 期間の写真 / アルバム内 切り替えタブ */}
      {canFetchRange && activeAlbumId && (
        <div
          role="tablist"
          aria-label="写真の表示ソース"
          className="inline-flex rounded-xl bg-gray-100 p-0.5 text-xs font-semibold"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isAlbumView}
            onClick={() => setViewMode('range')}
            className={`rounded-lg px-3 py-1 transition-colors ${
              !isAlbumView
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            期間の写真 ({rangePhotos.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isAlbumView}
            onClick={() => setViewMode('album')}
            className={`rounded-lg px-3 py-1 transition-colors ${
              isAlbumView
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            アルバム内
            {loadedAlbumId === activeAlbumId ? ` (${albumPhotos.length})` : ''}
          </button>
        </div>
      )}

      {/* 既存アルバム選択ピッカー（インライン） */}
      {isAlbumPickerOpen && isSavedPiece && (
        <div className="space-y-2.5 rounded-2xl border border-primary-100 bg-gray-50/70 p-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                aria-label="Immich アルバムを検索"
                value={albumSearchQuery}
                onChange={(e) => setAlbumSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setIsAlbumPickerOpen(false);
                  }
                }}
                placeholder="アルバム名で検索..."
                className="w-full rounded-xl border border-gray-200 bg-white py-1.5 pl-8 pr-3 text-xs font-medium text-gray-800 placeholder:text-gray-400 focus:border-primary-400 focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={isLoadingAlbumsList}
              onClick={() => void fetchAvailableAlbums()}
              title="アルバム一覧を再読み込み"
              aria-label="アルバム一覧を再読み込み"
              className="rounded-lg border border-gray-200 bg-white p-1.5 text-gray-500 hover:bg-gray-50 hover:text-gray-700 disabled:opacity-50 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoadingAlbumsList ? 'animate-spin' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={() => setIsAlbumPickerOpen(false)}
              aria-label="アルバム選択を閉じる"
              className="rounded-lg border border-gray-200 bg-white p-1.5 text-gray-500 hover:bg-gray-50 hover:text-gray-700 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {isLoadingAlbumsList ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-gray-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Immich のアルバム一覧を読み込み中...</span>
            </div>
          ) : albumsListError ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-red-100 bg-red-50/70 px-3 py-2 text-xs text-red-600">
              <span>{albumsListError}</span>
              <button
                type="button"
                onClick={() => void fetchAvailableAlbums()}
                className="shrink-0 font-bold underline"
              >
                再試行
              </button>
            </div>
          ) : rankedAlbums.length === 0 ? (
            <p className="py-5 text-center text-xs text-gray-400">
              {albumSearchQuery.trim()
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
                    onClick={() => void handleSelectExistingAlbum(album)}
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
      )}

      {/* アルバム作成インラインフォーム */}
      {isAlbumFormOpen && rangePhotos.length > 0 && (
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
              {isCreatingAlbum && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              <span>{rangePhotos.length}枚で作成</span>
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
      {!showPhotoContent ? (
        <p className="rounded-2xl border border-dashed border-gray-200 bg-gray-50/50 py-3.5 px-4 text-center text-xs text-gray-400">
          日付を設定するか、既存の Immich アルバムを紐づけると写真を表示できます
        </p>
      ) : isDisplayedLoading ? (
        <div className="flex items-center justify-center gap-2 py-5 text-xs text-gray-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Immich から写真を読み込み中...</span>
        </div>
      ) : displayedError ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-red-100 bg-red-50/70 px-4 py-3 text-xs text-red-600">
          <span>{displayedError}</span>
          <button
            type="button"
            onClick={handleRefreshDisplayed}
            className="shrink-0 font-bold underline hover:text-red-700"
          >
            再試行
          </button>
        </div>
      ) : displayedPhotos.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-200 bg-gray-50/50 py-4 text-center text-xs text-gray-400">
          {isAlbumView
            ? 'このアルバムには写真がありません'
            : 'この期間の写真は見つかりませんでした'}
        </p>
      ) : (
        <div className="space-y-3.5">
          <AssetGrid
            assets={displayedPhotos}
            wrap={isGridExpanded}
            emptyMessage={false}
          />

          {/* 顔認識からの人物提案 */}
          {isSavedPiece && unlinkedPeople.length > 0 && (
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
