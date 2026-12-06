'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Camera,
  EyeOff,
  GitMerge,
  Link2,
  Loader2,
  Search,
  Sparkles,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react';
import { atlasFetch } from '@atlas/shared/api';
import type { LifeItem, Person } from '@/types';
import { formatPersonName, formatPersonRuby } from '@/utils/person';
import {
  extractMatchingEventsFromAssets,
  filterPeopleForPairing,
  parseTagsInput,
} from '@/utils/immichFacePairing';
import AuthImage from '@/components/ui/AuthImage';
import type { Asset } from '@/components/ui/AssetGrid';
import PersonPhotoModal from '@/components/modal/PersonPhotoModal';
import { useToast } from '@/components/ui/Toast';

interface SimilarAtlasPerson {
  id: string;
  family_name: string;
  given_name: string | null;
  immich_person_id: string;
  rank: number;
}

interface MergeTarget {
  atlasPersonId: string;
  name: string;
  targetImmichPersonId: string;
}

interface ImmichFacePairingModalProps {
  faceId: string;
  people: Person[];
  events: LifeItem[];
  onClose: () => void;
  onResolved: (faceId: string) => void;
  onRefreshPeople: () => Promise<void>;
}

type ModalMode = 'assign' | 'create';

export default function ImmichFacePairingModal({
  faceId,
  people,
  events,
  onClose,
  onResolved,
  onRefreshPeople,
}: ImmichFacePairingModalProps) {
  const { addToast } = useToast();
  const [mode, setMode] = useState<ModalMode>('assign');
  const [searchQuery, setSearchQuery] = useState('');

  // ヒント情報（モーダル展開時のみ取得）
  const [similarPeople, setSimilarPeople] = useState<SimilarAtlasPerson[]>([]);
  const [faceAssets, setFaceAssets] = useState<Asset[]>([]);
  const [isLoadingHints, setIsLoadingHints] = useState(true);

  // モーダル内サブビュー
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [mergeTarget, setMergeTarget] = useState<MergeTarget | null>(null);

  // 実行中状態
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');

  // 新規作成インラインフォーム
  const [familyName, setFamilyName] = useState('');
  const [givenName, setGivenName] = useState('');
  const [rubyFamilyName, setRubyFamilyName] = useState('');
  const [rubyGivenName, setRubyGivenName] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [birthday, setBirthday] = useState('');

  // 顔類似度＆写っている写真ヒントの並列取得
  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingHints(true);
    setSimilarPeople([]);
    setFaceAssets([]);

    void (async () => {
      try {
        const [similarRes, assetsRes] = await Promise.allSettled([
          atlasFetch(`/immich/people/${encodeURIComponent(faceId)}/similar`, {
            method: 'GET',
            signal: controller.signal,
          }),
          atlasFetch('/immich/search', {
            method: 'POST',
            body: JSON.stringify({ personId: faceId }),
            signal: controller.signal,
          }),
        ]);

        if (controller.signal.aborted) return;

        if (similarRes.status === 'fulfilled' && similarRes.value.ok) {
          const json = (await similarRes.value.json().catch(() => null)) as {
            data?: SimilarAtlasPerson[];
          } | null;
          if (Array.isArray(json?.data)) {
            setSimilarPeople(json.data);
          }
        }

        if (assetsRes.status === 'fulfilled' && assetsRes.value.ok) {
          const json = (await assetsRes.value.json().catch(() => null)) as {
            data?: Asset[];
          } | null;
          if (Array.isArray(json?.data)) {
            setFaceAssets(json.data);
          }
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingHints(false);
        }
      }
    })();

    return () => controller.abort();
  }, [faceId]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isPhotoModalOpen || isSubmitting) return;
      event.preventDefault();
      if (mergeTarget) {
        setMergeTarget(null);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPhotoModalOpen, isSubmitting, mergeTarget, onClose]);

  const matchingEvents = useMemo(
    () => extractMatchingEventsFromAssets(faceAssets, events, 5),
    [faceAssets, events],
  );

  const filteredPeople = useMemo(
    () => filterPeopleForPairing(people, searchQuery, 40),
    [people, searchQuery],
  );

  const handleLinkToUnlinkedPerson = async (person: Person) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setActionError('');
    try {
      const res = await atlasFetch(
        `/people/${encodeURIComponent(person.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ immich_person_id: faceId }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(
          body?.message || `連携の保存に失敗しました (${res.status})`,
        );
      }

      addToast(
        `${formatPersonName(person)} と連携しました（Immichへも反映済み）`,
        'info',
      );
      void onRefreshPeople();
      onResolved(faceId);
    } catch (err) {
      console.error('Failed to link Immich face to Atlas person:', err);
      setActionError(
        err instanceof Error ? err.message : '連携の保存に失敗しました',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectExistingPerson = (person: Person) => {
    if (isSubmitting) return;
    setActionError('');
    if (person.immich_person_id) {
      setMergeTarget({
        atlasPersonId: person.id,
        name: formatPersonName(person),
        targetImmichPersonId: person.immich_person_id,
      });
    } else {
      void handleLinkToUnlinkedPerson(person);
    }
  };

  const handleConfirmMerge = async () => {
    if (!mergeTarget || isSubmitting) return;
    setIsSubmitting(true);
    setActionError('');
    try {
      const res = await atlasFetch('/immich/people/merge', {
        method: 'POST',
        body: JSON.stringify({
          targetPersonId: mergeTarget.targetImmichPersonId,
          sourcePersonIds: [faceId],
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(
          body?.message || `Immich での統合に失敗しました (${res.status})`,
        );
      }

      addToast(`${mergeTarget.name} に統合しました`, 'info');
      onResolved(faceId);
    } catch (err) {
      console.error('Failed to merge Immich people:', err);
      setActionError(
        err instanceof Error ? err.message : 'Immich での統合に失敗しました',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleHideFace = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setActionError('');
    try {
      const res = await atlasFetch('/immich/people/hide', {
        method: 'POST',
        body: JSON.stringify({ personIds: [faceId] }),
      });
      if (!res.ok) {
        throw new Error(`非表示処理に失敗しました (${res.status})`);
      }
      const json = (await res.json().catch(() => null)) as {
        data?: { hiddenIds?: string[]; failedIds?: string[] };
      } | null;
      if (json?.data?.failedIds?.length) {
        throw new Error('Immich で非表示にできませんでした');
      }

      addToast('Immich で非表示にしました', 'info');
      onResolved(faceId);
    } catch (err) {
      console.error('Failed to hide Immich face:', err);
      setActionError(
        err instanceof Error ? err.message : '非表示処理に失敗しました',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateAndLink = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedFamily = familyName.trim();
    if (!trimmedFamily || isSubmitting) return;

    setIsSubmitting(true);
    setActionError('');
    try {
      const tags = parseTagsInput(tagsInput);
      const res = await atlasFetch('/people', {
        method: 'POST',
        body: JSON.stringify({
          family_name: trimmedFamily,
          given_name: givenName.trim() || null,
          ruby_family_name: rubyFamilyName.trim() || null,
          ruby_given_name: rubyGivenName.trim() || null,
          tags: tags.length > 0 ? tags : null,
          birthday: birthday.trim() || null,
          immich_person_id: faceId,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(
          body?.message || `人物の新規作成に失敗しました (${res.status})`,
        );
      }

      const displayName = [trimmedFamily, givenName.trim()]
        .filter(Boolean)
        .join(' ');
      addToast(
        `${displayName} を新規登録して Immich に反映しました`,
        'info',
      );
      void onRefreshPeople();
      onResolved(faceId);
    } catch (err) {
      console.error('Failed to create and link Atlas person:', err);
      setActionError(
        err instanceof Error ? err.message : '人物の新規作成に失敗しました',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="face-pairing-modal-title"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !isSubmitting) {
            onClose();
          }
        }}
      >
        <div className="bg-white w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
          {/* ヘッダー：対象の顔サムネイル＆基本アクション */}
          <div className="p-5 pb-4 border-b border-gray-100 flex items-start justify-between gap-4 shrink-0">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-16 h-16 rounded-2xl overflow-hidden bg-gray-100 border border-gray-200 shrink-0 shadow-xs">
                <AuthImage
                  src={`/immich/people/${encodeURIComponent(faceId)}/thumbnail`}
                  alt="未割り当ての顔"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <h2
                  id="face-pairing-modal-title"
                  className="text-base font-bold text-gray-900"
                >
                  未割り当ての人物をペアリング
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setIsPhotoModalOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5 text-primary-500" />
                    <span>
                      写真を見る
                      {!isLoadingHints ? ` (${faceAssets.length}枚)` : ''}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleHideFace()}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 transition-colors"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>非表示</span>
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              aria-label="閉じる"
              className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* コンテンツ本体 */}
          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 trails-scrollbar">
            {actionError && (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-600"
              >
                {actionError}
              </div>
            )}

            {/* マージ確認ビュー（2つの顔サムネイルを並べて確認） */}
            {mergeTarget ? (
              <div className="space-y-4 py-2">
                <div className="flex items-center justify-center gap-4 sm:gap-6 py-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 px-4">
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-20 h-20 rounded-2xl overflow-hidden bg-gray-100 border-2 border-white shadow-md">
                      <AuthImage
                        src={`/immich/people/${encodeURIComponent(faceId)}/thumbnail`}
                        alt="未割り当ての顔"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="text-xs font-semibold text-gray-500">
                      未割り当て
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-1 text-amber-600">
                    <ArrowRight className="w-6 h-6" />
                    <span className="text-[10px] font-bold uppercase tracking-wider">
                      Merge
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-2">
                    <div className="w-20 h-20 rounded-2xl overflow-hidden bg-gray-100 border-2 border-primary-300 shadow-md">
                      <AuthImage
                        src={`/immich/people/${encodeURIComponent(mergeTarget.targetImmichPersonId)}/thumbnail`}
                        alt={mergeTarget.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="text-xs font-bold text-gray-900">
                      {mergeTarget.name}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 rounded-2xl bg-gray-50 border border-gray-200 p-3.5 text-xs text-gray-600 leading-relaxed">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-gray-900">
                      {mergeTarget.name}
                    </strong>{' '}
                    はすでに Immich と連携済みです。未割り当ての顔クラスタを同一人物として統合しますか？
                    <br />
                    ※ Immich 上のマージ操作は元に戻せません。
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setMergeTarget(null)}
                    className="rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-600 hover:bg-gray-100 disabled:opacity-50"
                  >
                    戻る
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleConfirmMerge()}
                    className="trails-btn-primary px-5 py-2.5 text-sm"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <GitMerge className="w-4 h-4" />
                    )}
                    <span>統合する</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* 写っている日の Trails イベントヒント */}
                {isLoadingHints ? (
                  <div className="flex items-center gap-2 rounded-2xl bg-gray-50 px-3.5 py-2.5 text-xs text-gray-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>類似候補・関連イベントを確認中...</span>
                  </div>
                ) : (
                  matchingEvents.length > 0 && (
                    <div className="rounded-2xl border border-sky-100 bg-sky-50/50 p-3.5 space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-700">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>写っている日の Trails イベント</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {matchingEvents.map(({ event, matchedPhotoCount }) => (
                          <span
                            key={event.id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-sky-200/70 px-2.5 py-1 text-xs font-medium text-gray-700"
                          >
                            <span className="font-mono text-[11px] text-sky-600">
                              {event.start_date?.slice(0, 10)}
                            </span>
                            <span className="truncate max-w-[180px] font-semibold">
                              {event.title}
                            </span>
                            <span className="text-[10px] font-mono text-gray-400">
                              {matchedPhotoCount}枚
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )
                )}

                {/* モード切替（既存人物へ割り当て / 新規作成） */}
                <div className="flex rounded-xl bg-gray-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('assign');
                      setActionError('');
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all ${
                      mode === 'assign'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    <UsersRound className="w-3.5 h-3.5" />
                    <span>既存の人物から選ぶ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('create');
                      setActionError('');
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all ${
                      mode === 'create'
                        ? 'bg-white text-gray-900 shadow-xs'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>新規作成して連携</span>
                  </button>
                </div>

                {mode === 'assign' ? (
                  <div className="space-y-4">
                    {/* Immich 顔類似度による候補 */}
                    {similarPeople.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-600">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>顔が似ている連携済み人物（マージ候補）</span>
                        </div>
                        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                          {similarPeople.map((candidate) => {
                            const name = formatPersonName(candidate);
                            return (
                              <button
                                key={candidate.id}
                                type="button"
                                disabled={isSubmitting}
                                onClick={() =>
                                  setMergeTarget({
                                    atlasPersonId: candidate.id,
                                    name,
                                    targetImmichPersonId:
                                      candidate.immich_person_id,
                                  })
                                }
                                className="flex items-center gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/50 hover:bg-amber-50 px-2.5 py-2 shrink-0 transition-colors text-left"
                              >
                                <div className="w-9 h-9 rounded-xl overflow-hidden bg-gray-100 shrink-0">
                                  <AuthImage
                                    src={`/immich/people/${encodeURIComponent(candidate.immich_person_id)}/thumbnail`}
                                    alt={name}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="min-w-0 pr-1">
                                  <p className="text-xs font-bold text-gray-900 whitespace-nowrap">
                                    {name}
                                  </p>
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700">
                                    <GitMerge className="w-2.5 h-2.5" />
                                    マージ候補
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Atlas 人物検索 */}
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="名前・ふりがな・タグで検索..."
                          aria-label="Atlas人物を検索"
                          className="trails-input pl-9 pr-3"
                        />
                      </div>

                      <div className="max-h-64 overflow-y-auto rounded-2xl border border-gray-100 divide-y divide-gray-100 trails-scrollbar">
                        {filteredPeople.length === 0 ? (
                          <p className="py-8 text-center text-xs text-gray-400">
                            該当する人物がいません
                          </p>
                        ) : (
                          filteredPeople.map((person) => {
                            const name = formatPersonName(person);
                            const ruby = formatPersonRuby(person);
                            const isLinked = Boolean(person.immich_person_id);
                            return (
                              <button
                                key={person.id}
                                type="button"
                                disabled={isSubmitting}
                                onClick={() =>
                                  handleSelectExistingPerson(person)
                                }
                                className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-gray-50 disabled:opacity-50 transition-colors"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {person.immich_person_id ? (
                                    <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-100 shrink-0 border border-gray-200">
                                      <AuthImage
                                        src={`/immich/people/${encodeURIComponent(person.immich_person_id)}/thumbnail`}
                                        alt={name}
                                        className="w-full h-full object-cover"
                                      />
                                    </div>
                                  ) : (
                                    <div className="w-8 h-8 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center shrink-0">
                                      <UsersRound className="w-4 h-4" />
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-sm font-bold text-gray-900 truncate">
                                      {name}
                                    </p>
                                    {ruby && (
                                      <p className="text-[11px] text-gray-400 truncate">
                                        {ruby}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                {isLinked ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-700 shrink-0">
                                    <GitMerge className="w-3 h-3" />
                                    マージ
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 border border-primary-200 px-2.5 py-1 text-[11px] font-bold text-primary-700 shrink-0">
                                    <Link2 className="w-3 h-3" />
                                    リンク
                                  </span>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  /* 新規 Atlas 人物作成フォーム */
                  <form
                    onSubmit={(e) => void handleCreateAndLink(e)}
                    className="space-y-3.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-gray-600">
                          姓 <span className="text-red-500">*</span>
                        </span>
                        <input
                          required
                          autoFocus
                          maxLength={255}
                          value={familyName}
                          onChange={(e) => setFamilyName(e.target.value)}
                          placeholder="山田"
                          className="trails-input"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-gray-600">
                          名
                        </span>
                        <input
                          maxLength={255}
                          value={givenName}
                          onChange={(e) => setGivenName(e.target.value)}
                          placeholder="太郎（任意）"
                          className="trails-input"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-gray-600">
                          姓のふりがな
                        </span>
                        <input
                          maxLength={255}
                          value={rubyFamilyName}
                          onChange={(e) => setRubyFamilyName(e.target.value)}
                          placeholder="やまだ"
                          className="trails-input"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-gray-600">
                          名のふりがな
                        </span>
                        <input
                          maxLength={255}
                          value={rubyGivenName}
                          onChange={(e) => setRubyGivenName(e.target.value)}
                          placeholder="たろう"
                          className="trails-input"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-gray-600">
                          タグ（カンマ区切り）
                        </span>
                        <input
                          value={tagsInput}
                          onChange={(e) => setTagsInput(e.target.value)}
                          placeholder="大学, 同期"
                          className="trails-input"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-gray-600">
                          誕生日
                        </span>
                        <input
                          type="date"
                          value={birthday}
                          onChange={(e) => setBirthday(e.target.value)}
                          className="trails-input"
                        />
                      </label>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={!familyName.trim() || isSubmitting}
                        className="trails-btn-primary px-5 py-2.5 text-sm"
                      >
                        {isSubmitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <UserPlus className="w-4 h-4" />
                        )}
                        <span>登録して連携</span>
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* 写っている写真を確認するモーダル */}
      <PersonPhotoModal
        isOpen={isPhotoModalOpen}
        personId={faceId}
        personName="未割り当ての人物"
        onClose={() => setIsPhotoModalOpen(false)}
      />
    </>
  );
}
