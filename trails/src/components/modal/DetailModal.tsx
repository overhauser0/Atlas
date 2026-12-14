'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Save,
  Loader2,
  ExternalLink,
  MoreHorizontal,
  Trash2,
  Calendar,
  AlignLeft,
  ChevronDown,
  Tag,
  Link as LinkIcon,
  Search,
  UserRoundPlus,
  Maximize2,
  Clock,
  UsersRound,
  SquareArrowDown,
  SquareArrowUp,
} from 'lucide-react';
import { LifeItem, Person } from '@/types';
import { atlasFetch } from '@atlas/shared/api';
import {
  getScheduleRangeValidation,
  normalizeScheduleForApi,
  normalizeTimeForInput,
} from '@atlas/shared/date';
import {
  PIECE_NOTE_MAX_LENGTH,
  appendPieceMarkdownBlocks,
} from '@atlas/shared/notion';
import {
  appendLocalPieceBody,
  appendMarkdownBody,
  formatParagraphsAsMarkdown,
  type PieceBodyParagraphInput,
} from '@atlas/shared/pieceBody';
import type { AtlasDevice } from '@atlas/shared/device';
import { buildPieceShareActions } from '@atlas/shared/share';
import { useClickOutside } from '@atlas/shared/hooks/useClickOutside';
import { useConfirm } from '@atlas/shared/hooks/useConfirm';
import { useNotionBlocks } from '@atlas/shared/hooks/useNotionBlocks';
import { useLocalPieceBody } from '@atlas/shared/hooks/useLocalPieceBody';
import { formatPersonName } from '@/utils/person';
import { getStatusColor } from '@/utils/piece';
import { normalizePref } from '@/utils/prefecture';
import ShareMenuButton from '@/components/ui/ShareMenuButton';
import { useToast } from '@/components/ui/Toast';
import ConfirmModal from './ConfirmModal';
import DetailFullscreenView from './detail-modal/DetailFullscreenView';

const STATUSES = ['INBOX', 'Waiting', 'Going', 'Done'];
type LinkedPerson = Pick<Person, 'id' | 'family_name' | 'given_name'>;

interface Props {
  isOpen: boolean;
  onClose: () => void;
  item: Partial<LifeItem> | null;
  initialValues?: Partial<LifeItem> | null;
  onSaved?: () => void | Promise<void>;
  onPersonClick?: (personId: string) => void;
  onTagClick?: (tag: string) => void;
  hasExtension?: boolean;
  otherDevices?: AtlasDevice[];
  onSendToPC?: (url: string) => void;
  onSendToDevice?: (
    deviceId: string,
    deviceName: string,
    pieceId: string,
    source: 'NOTION' | 'LOCAL',
  ) => void;
}

export default function DetailModal({
  isOpen,
  onClose,
  item,
  initialValues,
  onSaved,
  onPersonClick,
  onTagClick,
  hasExtension = false,
  otherDevices = [],
  onSendToPC,
  onSendToDevice,
}: Props) {
  const { addToast } = useToast();
  const { confirm, confirmProps } = useConfirm();

  const [formData, setFormData] = useState<LifeItem>({
    id: '',
    title: '',
    status: 'INBOX',
    start_date: null,
    start_time: null,
    end_date: null,
    end_time: null,
    area: 'Life',
    type: null,
    topics: [],
    flags: [],
    fkw: [],
    note: '',
    body: '',
    url: '',
    prefs: [],
    imageUrl: '',
    iconType: 'leaf',
    source: '',
  });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isTransferring, setIsTransferring] = useState(false);
  const [isUrlInputOpen, setIsUrlInputOpen] = useState(false);
  const [linkedPeople, setLinkedPeople] = useState<LinkedPerson[]>([]);
  const [availablePeople, setAvailablePeople] = useState<Person[]>([]);
  const [isPeoplePickerOpen, setIsPeoplePickerOpen] = useState(false);
  const [isLoadingPeople, setIsLoadingPeople] = useState(false);
  const [isLinkingPerson, setIsLinkingPerson] = useState(false);
  const [personSearchQuery, setPersonSearchQuery] = useState('');
  const [peopleError, setPeopleError] = useState('');
  const [isStatusMenuOpen, setIsStatusMenuOpen] = useState(false);
  const statusMenuRef = useRef<HTMLDivElement>(null);
  const shareMenuRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const [isShareMenuOpen, setIsShareMenuOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);

  const [isMovingNoteToBody, setIsMovingNoteToBody] = useState(false);

  const isExistingNotionPiece = Boolean(
    item?.id && formData.id && formData.source === 'NOTION',
  );

  const isExistingLocalPiece = Boolean(
    item?.id && formData.id && formData.source === 'LOCAL',
  );

  const {
    blocks: notionBlocks,
    isLoading: isLoadingBlocks,
    error: blocksError,
    loadBlocks: loadNotionBlocks,
    appendBlocks: handleBlocksAppended,
    resetBlocks: resetNotionBlocks,
  } = useNotionBlocks({
    pieceId: formData.id,
    enabled: isOpen && isFullscreen && isExistingNotionPiece,
  });

  const {
    loadedBody: loadedLocalBody,
    isLoaded: isLocalBodyLoaded,
    isLoading: isLoadingLocalBody,
    error: localBodyError,
    loadBody: loadLocalBody,
    markSynced: markLocalBodySynced,
    resetBody: resetLocalBody,
  } = useLocalPieceBody({
    pieceId: formData.id,
    enabled: isOpen && isFullscreen && isExistingLocalPiece,
    onLoaded: (fetchedBody) =>
      setFormData((prev) => ({ ...prev, body: fetchedBody })),
  });

  // アニメーション制御用のState
  const [isRendered, setIsRendered] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const values = item ?? initialValues;
      setFormData({
        id: values?.id || '',
        title: values?.title || '',
        status: values?.status || 'INBOX',
        start_date: values?.start_date?.slice(0, 10) ?? null,
        start_time: values?.start_time ?? null,
        end_date: values?.end_date?.slice(0, 10) ?? null,
        end_time: values?.end_time ?? null,
        area: values?.area || 'Life',
        type: values?.type || 'Event',
        topics: values?.topics || [],
        flags: values?.flags || [],
        fkw: values?.fkw || [],
        note: values?.note || '',
        body: values?.body || '',
        url: values?.url || '',
        prefs: values?.prefs || [],
        imageUrl: values?.imageUrl || '',
        iconType: 'leaf',
        source: values?.source || 'NOTION',
      });
      setIsUrlInputOpen(Boolean(values?.url));
      setIsFullscreen(false);
      setIsPeoplePickerOpen(false);
      setPersonSearchQuery('');
      setIsStatusMenuOpen(false);
      setIsShareMenuOpen(false);
      setIsMoreMenuOpen(false);
      setIsMovingNoteToBody(false);
      resetNotionBlocks();
      resetLocalBody();
    }
  }, [isOpen, item, initialValues, resetNotionBlocks, resetLocalBody]);

  useEffect(() => {
    const pieceId = item?.id;
    const source = item?.source;
    if (!isOpen || !pieceId || (source !== 'NOTION' && source !== 'LOCAL')) {
      setLinkedPeople([]);
      return;
    }

    let cancelled = false;
    const loadLinkedPeople = async () => {
      try {
        const response = await atlasFetch(
          `/pieces/${encodeURIComponent(pieceId)}/people?source=${source}`,
        );
        if (!response.ok) {
          throw new Error(
            `関連する人物の取得に失敗しました (${response.status})`,
          );
        }
        const result: { people: LinkedPerson[] } = await response.json();
        if (!Array.isArray(result.people)) {
          throw new Error('関連する人物のレスポンス形式が正しくありません');
        }
        if (!cancelled) setLinkedPeople(result.people);
      } catch (error) {
        console.error('Failed to load linked people:', error);
        if (!cancelled) {
          setPeopleError(
            error instanceof Error
              ? error.message
              : '関連する人物の取得に失敗しました',
          );
        }
      }
    };

    setLinkedPeople([]);
    setPeopleError('');
    void loadLinkedPeople();

    return () => {
      cancelled = true;
    };
  }, [isOpen, item?.id, item?.source]);

  const shareActions = buildPieceShareActions({
    pieceId: item?.id ? formData.id || item.id : null,
    source: formData.source,
    hasExtension: Boolean(hasExtension && onSendToPC),
    otherDevices,
  });

  useEffect(() => {
    if (isOpen) {
      setIsRendered(true); // まずDOMを描画
      // 描画直後にアニメーションを発火させるため、わずかな遅延を入れる
      const timer = setTimeout(() => setIsVisible(true), 10);
      return () => clearTimeout(timer);
    } else {
      setIsVisible(false); // アニメーション（閉じる）を開始
      // アニメーション完了（300ms）を待ってからDOMを消す
      const timer = setTimeout(() => setIsRendered(false), 300);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  useClickOutside([
    { ref: statusMenuRef, onOutside: () => setIsStatusMenuOpen(false) },
    { ref: shareMenuRef, onOutside: () => setIsShareMenuOpen(false) },
    { ref: moreMenuRef, onOutside: () => setIsMoreMenuOpen(false) },
  ]);

  const startDateKey = formData.start_date?.slice(0, 10) || null;
  const startTimeInput = normalizeTimeForInput(formData.start_time);
  const { isInvalid: hasInvalidSchedule } = getScheduleRangeValidation({
    start_date: formData.start_date,
    start_time: formData.start_time,
    end_date: formData.end_date,
    end_time: formData.end_time,
  });

  const isPiece = formData.source === 'NOTION' || formData.source === 'LOCAL';
  const isSaveBtnNeeds = !item || (isPiece && Boolean(formData.id));
  const noteLength = (formData.note || '').length;
  const isNoteTooLong = isPiece && noteLength > PIECE_NOTE_MAX_LENGTH;

  const handleSave = useCallback(async () => {
    if (
      isSaving ||
      isDeleting ||
      isMovingNoteToBody ||
      isLoadingLocalBody ||
      hasInvalidSchedule ||
      !isSaveBtnNeeds
    ) {
      return;
    }
    if (isNoteTooLong) {
      addToast(
        `メモは${PIECE_NOTE_MAX_LENGTH}文字以内で入力してください`,
        'alert',
      );
      return;
    }
    setIsSaving(true);
    const isEditing = item !== null;
    const url = isEditing ? `/pieces/${formData.id}` : '/pieces';
    const method = isEditing ? 'PATCH' : 'POST';

    const normalizedSchedule = normalizeScheduleForApi({
      start_date: formData.start_date,
      start_time: formData.start_time,
      end_date: formData.end_date,
      end_time: formData.end_time,
    });

    const currentBody = formData.body ?? '';
    const shouldIncludeBody =
      formData.source === 'LOCAL' &&
      (isEditing
        ? isLocalBodyLoaded && currentBody !== loadedLocalBody
        : currentBody.length > 0);

    const payload = {
      title: formData.title || 'No Title',
      status: formData.status || 'INBOX',
      ...normalizedSchedule,
      area: formData.area,
      type: formData.type || 'Note',
      topics: formData.topics || [],
      flags: formData.flags || [],
      fkw: formData.fkw || [],
      prefs: formData.prefs || [],
      note: formData.note || '',
      ...(shouldIncludeBody ? { body: currentBody } : {}),
      url: formData.url || null,
      source: formData.source,
    };

    try {
      const res = await atlasFetch(url, {
        method,
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errorBody = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(errorBody?.message || `Save failed (${res.status})`);
      }

      await onSaved?.();
      onClose();
    } catch (e) {
      console.error('Update failed', e);
      addToast('アイテムの保存に失敗しました', 'alert');
    } finally {
      setIsSaving(false);
    }
  }, [
    isSaving,
    isDeleting,
    isMovingNoteToBody,
    isLoadingLocalBody,
    hasInvalidSchedule,
    isNoteTooLong,
    isSaveBtnNeeds,
    item,
    formData,
    isLocalBodyLoaded,
    loadedLocalBody,
    onSaved,
    onClose,
    addToast,
  ]);

  const handleAppendLocalSparks = useCallback(
    async (paragraphs: PieceBodyParagraphInput[]) => {
      if (!isExistingLocalPiece) return;
      const currentBody = formData.body ?? '';
      let nextBody: string;
      if (isLocalBodyLoaded && currentBody !== loadedLocalBody) {
        const addition = formatParagraphsAsMarkdown(paragraphs);
        nextBody = appendMarkdownBody(currentBody, addition);
        const patchRes = await atlasFetch(
          `/pieces/${encodeURIComponent(formData.id)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ body: nextBody, source: 'LOCAL' }),
          },
        );
        if (!patchRes.ok) {
          throw new Error(`本文の更新に失敗しました (${patchRes.status})`);
        }
      } else {
        nextBody = await appendLocalPieceBody(formData.id, { paragraphs });
      }
      setFormData((prev) => ({ ...prev, body: nextBody }));
      markLocalBodySynced(nextBody);
      await onSaved?.();
    },
    [
      isExistingLocalPiece,
      formData.id,
      formData.body,
      isLocalBodyLoaded,
      loadedLocalBody,
      markLocalBodySynced,
      onSaved,
    ],
  );

  const handleMoveNoteToBody = async () => {
    if (isMovingNoteToBody || isLoadingLocalBody) return;
    const noteToMove = formData.note || '';
    if (!noteToMove.trim()) return;

    if (formData.source === 'LOCAL') {
      if (!isExistingLocalPiece) {
        const nextBody = appendMarkdownBody(formData.body ?? '', noteToMove);
        setFormData((prev) => ({ ...prev, note: '', body: nextBody }));
        addToast('Note を本文（Body）へ移動しました', 'info');
        return;
      }

      if (
        !window.confirm(
          '現在の Note を本文の末尾に追記し、Note 欄を空にしますか？',
        )
      ) {
        return;
      }

      setIsMovingNoteToBody(true);
      try {
        let nextBody: string;
        if (isLocalBodyLoaded) {
          nextBody = appendMarkdownBody(formData.body ?? '', noteToMove);
          const patchRes = await atlasFetch(
            `/pieces/${encodeURIComponent(formData.id)}`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                note: '',
                body: nextBody,
                source: 'LOCAL',
              }),
            },
          );
          if (!patchRes.ok) {
            throw new Error(`本文への移動に失敗しました (${patchRes.status})`);
          }
        } else {
          nextBody = await appendLocalPieceBody(formData.id, {
            markdown: noteToMove,
          });
          const patchRes = await atlasFetch(
            `/pieces/${encodeURIComponent(formData.id)}`,
            {
              method: 'PATCH',
              body: JSON.stringify({ note: '', source: 'LOCAL' }),
            },
          );
          if (!patchRes.ok) {
            markLocalBodySynced(nextBody);
            setFormData((prev) => ({ ...prev, body: nextBody }));
            throw new Error(`Note のクリアに失敗しました (${patchRes.status})`);
          }
        }

        setFormData((prev) => ({ ...prev, note: '', body: nextBody }));
        markLocalBodySynced(nextBody);
        await onSaved?.();
        addToast('Note を本文（Body）へ移動しました', 'info');
      } catch (error) {
        console.error('Failed to move note to local body:', error);
        addToast(
          error instanceof Error
            ? error.message
            : '本文への移動に失敗しました',
          'alert',
        );
      } finally {
        setIsMovingNoteToBody(false);
      }
      return;
    }

    if (!isExistingNotionPiece) return;

    if (
      !window.confirm(
        '現在の Note を Markdown ブロックに変換して Notion 本文の末尾に追記し、Note 欄を空にしますか？',
      )
    ) {
      return;
    }

    setIsMovingNoteToBody(true);
    try {
      await appendPieceMarkdownBlocks(formData.id, noteToMove);

      const patchRes = await atlasFetch(
        `/pieces/${encodeURIComponent(formData.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ note: '', source: 'NOTION' }),
        },
      );
      if (!patchRes.ok) {
        await loadNotionBlocks(formData.id);
        throw new Error(`Note のクリアに失敗しました (${patchRes.status})`);
      }

      setFormData((prev) => ({ ...prev, note: '' }));
      await loadNotionBlocks(formData.id);
      await onSaved?.();
      addToast('Note を Notion 本文へ移動しました', 'info');
    } catch (error) {
      console.error('Failed to move note to Notion body:', error);
      addToast(
        error instanceof Error
          ? error.message
          : 'Notion 本文への移動に失敗しました',
        'alert',
      );
    } finally {
      setIsMovingNoteToBody(false);
    }
  };

  const handleDelete = async () => {
    if (!item?.id || isDeleting) return;
    if (!window.confirm('このアイテムを削除しますか？')) return;

    setIsDeleting(true);
    try {
      const response = await atlasFetch(`/pieces/${item.id}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        throw new Error(
          `Failed to delete item: ${response.status} ${response.statusText}`,
        );
      }
      onClose();
    } catch (error) {
      console.error('Delete failed', error);
      window.alert('アイテムの削除に失敗しました。もう一度お試しください。');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportToNotion = async () => {
    if (!item?.id || formData.source !== 'LOCAL' || isTransferring) return;
    if (
      !(await confirm(
        'Notionへエクスポート',
        <>
          このアイテムをNotionへエクスポートしますか？
          <br />
          <span className="text-xs text-gray-500">
            （本文もNotionへ移行され、元のローカルデータは削除されます）
          </span>
        </>,
        'エクスポート',
        'キャンセル',
      ))
    ) {
      return;
    }

    setIsTransferring(true);
    try {
      const response = await atlasFetch(`/pieces/${item.id}/promote`, {
        method: 'POST',
      });
      if (!response.ok) {
        const errorData: { message?: string } = await response
          .json()
          .catch(() => ({}));
        throw new Error(
          errorData.message || `Server Error: ${response.status}`,
        );
      }
      await onSaved?.();
      addToast('Notionへエクスポートしました', 'info');
      onClose();
    } catch (error) {
      console.error('Export to Notion failed', error);
      addToast('Notionへのエクスポートに失敗しました', 'alert');
    } finally {
      setIsTransferring(false);
    }
  };

  const handleImportToLocal = async () => {
    if (!item?.id || formData.source !== 'NOTION' || isTransferring) return;
    if (
      !(await confirm(
        'ローカルへインポート',
        <>
          このアイテムをローカルへインポートしますか？
          <br />
          <span className="text-xs text-gray-500">
            （Notion本文をMarkdownとして取り込み、元のNotionページはアーカイブされます）
          </span>
        </>,
        'インポート',
        'キャンセル',
      ))
    ) {
      return;
    }

    setIsTransferring(true);
    try {
      const response = await atlasFetch(`/pieces/${item.id}/demote`, {
        method: 'POST',
      });
      if (!response.ok) {
        const errorData: { message?: string } = await response
          .json()
          .catch(() => ({}));
        throw new Error(
          errorData.message || `Server Error: ${response.status}`,
        );
      }
      await onSaved?.();
      addToast('ローカルへインポートしました', 'info');
      onClose();
    } catch (error) {
      console.error('Import to Local failed', error);
      addToast('ローカルへのインポートに失敗しました', 'alert');
    } finally {
      setIsTransferring(false);
    }
  };

  const handleOpenPeoplePicker = async () => {
    setIsPeoplePickerOpen(true);
    setPeopleError('');
    if (availablePeople.length > 0) return;

    setIsLoadingPeople(true);
    try {
      const response = await atlasFetch('/people');
      if (!response.ok) {
        throw new Error(`人物一覧の取得に失敗しました (${response.status})`);
      }
      const result: { people: Person[] } = await response.json();
      if (!Array.isArray(result.people)) {
        throw new Error('人物一覧のレスポンス形式が正しくありません');
      }
      setAvailablePeople(result.people);
    } catch (error) {
      console.error('Failed to load people:', error);
      setPeopleError(
        error instanceof Error ? error.message : '人物一覧の取得に失敗しました',
      );
    } finally {
      setIsLoadingPeople(false);
    }
  };

  const linkPersonToPiece = useCallback(
    async (person: LinkedPerson): Promise<boolean> => {
      if (!item?.id) return false;
      setPeopleError('');
      try {
        const source = item.source === 'LOCAL' ? 'LOCAL' : 'NOTION';
        const response = await atlasFetch(
          `/people/${encodeURIComponent(person.id)}/pieces`,
          {
            method: 'POST',
            body: JSON.stringify(
              source === 'NOTION'
                ? { notion_piece_id: item.id }
                : { local_piece_id: item.id },
            ),
          },
        );
        if (!response.ok) {
          throw new Error(`人物の追加に失敗しました (${response.status})`);
        }

        setLinkedPeople((current) =>
          current.some(({ id }) => id === person.id)
            ? current
            : [...current, person],
        );
        return true;
      } catch (error) {
        console.error('Failed to link person to piece:', error);
        setPeopleError(
          error instanceof Error ? error.message : '人物の追加に失敗しました',
        );
        return false;
      }
    },
    [item?.id, item?.source],
  );

  const handleLinkPerson = async (person: Person) => {
    if (!item?.id || isLinkingPerson) return;
    setIsLinkingPerson(true);
    try {
      const linked = await linkPersonToPiece(person);
      if (linked) {
        setPersonSearchQuery('');
        setIsPeoplePickerOpen(false);
      }
    } finally {
      setIsLinkingPerson(false);
    }
  };

  const handleAddSuggestedPrefs = useCallback((prefsToAdd: string[]) => {
    if (prefsToAdd.length === 0) return;
    setFormData((prev) => {
      const existing = prev.prefs || [];
      const existingNormalized = new Set(existing.map(normalizePref));
      const next = [...existing];
      for (const pref of prefsToAdd) {
        const normalized = normalizePref(pref);
        if (!existingNormalized.has(normalized)) {
          existingNormalized.add(normalized);
          next.push(pref);
        }
      }
      return { ...prev, prefs: next };
    });
  }, []);

  const normalizedPersonSearchQuery = personSearchQuery
    .trim()
    .toLocaleLowerCase();
  const matchingPeople = normalizedPersonSearchQuery
    ? availablePeople
        .filter((person) => {
          if (
            linkedPeople.some((linkedPerson) => linkedPerson.id === person.id)
          ) {
            return false;
          }
          const name = [
            person.family_name,
            person.given_name,
            person.ruby_family_name,
            person.ruby_given_name,
          ]
            .filter(Boolean)
            .join(' ')
            .toLocaleLowerCase();
          return name.includes(normalizedPersonSearchQuery);
        })
        .slice(0, 10)
    : [];

  // ショートカットキー
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen || confirmProps.isOpen) return;

      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      if (e.key === 'Escape') {
        e.preventDefault();
        // ドロップダウン、ステータスメニュー優先
        if (
          isShareMenuOpen ||
          isMoreMenuOpen ||
          isStatusMenuOpen ||
          isPeoplePickerOpen
        ) {
          setIsShareMenuOpen(false);
          setIsMoreMenuOpen(false);
          setIsStatusMenuOpen(false);
          setIsPeoplePickerOpen(false);
          return;
        }
        onClose();
        return;
      }

      if (cmdOrCtrl && e.key === 'Enter') {
        e.preventDefault();
        void handleSave();
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isOpen,
    confirmProps.isOpen,
    onClose,
    handleSave,
    isShareMenuOpen,
    isMoreMenuOpen,
    isStatusMenuOpen,
    isPeoplePickerOpen,
  ]);

  if (!isRendered || !formData) return null;

  const renderMoreMenu = (buttonClassName: string) =>
    item?.id && isPiece ? (
      <div className="relative shrink-0" ref={moreMenuRef}>
        <button
          type="button"
          aria-label="More actions"
          aria-haspopup="menu"
          aria-expanded={isMoreMenuOpen}
          onClick={() => {
            setIsShareMenuOpen(false);
            setIsMoreMenuOpen((open) => !open);
          }}
          className={buttonClassName}
        >
          <MoreHorizontal className="w-5 h-5" />
        </button>
        {isMoreMenuOpen && (
          <div
            role="menu"
            className="absolute right-0 top-full mt-2 z-30 w-52 rounded-xl border border-gray-100 bg-white py-1.5 shadow-xl"
          >
            {formData.source === 'LOCAL' && (
              <button
                type="button"
                role="menuitem"
                disabled={isTransferring || isDeleting || isSaving}
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  void handleExportToNotion();
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-50"
              >
                {isTransferring ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <SquareArrowUp className="h-4 w-4" />
                )}
                Notionへエクスポート
              </button>
            )}
            {formData.source === 'NOTION' && (
              <button
                type="button"
                role="menuitem"
                disabled={isTransferring || isDeleting || isSaving}
                onClick={() => {
                  setIsMoreMenuOpen(false);
                  void handleImportToLocal();
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-50"
              >
                {isTransferring ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <SquareArrowDown className="h-4 w-4" />
                )}
                ローカルへインポート
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              disabled={isDeleting || isTransferring}
              onClick={() => {
                setIsMoreMenuOpen(false);
                void handleDelete();
              }}
              className="flex w-full items-center gap-3 border-t border-gray-100 px-4 py-3 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
            >
              {isDeleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              削除
            </button>
          </div>
        )}
      </div>
    ) : null;

  const renderStatusSelect = () =>
    isPiece ? (
      <div className="relative flex-1 min-w-0" ref={statusMenuRef}>
        <button
          type="button"
          aria-label="State"
          aria-expanded={isStatusMenuOpen}
          onClick={() => setIsStatusMenuOpen((open) => !open)}
          className={`w-full p-3 rounded-xl border bg-gray-50 text-gray-700 flex items-center justify-between transition-colors focus:outline-none ${
            isStatusMenuOpen
              ? 'border-gray-400'
              : 'border-gray-100 hover:border-gray-300'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${getStatusColor(formData.status)}`}
            />
            <span className="text-sm font-medium truncate">
              {formData.status}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className={`w-4 h-4 text-gray-500 transition-transform duration-200 ${
              isStatusMenuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {isStatusMenuOpen && (
          <div
            role="listbox"
            aria-label="State"
            className="absolute left-0 right-0 z-20 mt-2 p-1.5 rounded-xl border border-gray-100 bg-white shadow-xl flex flex-col gap-1"
          >
            {STATUSES.map((status) => (
              <button
                key={status}
                type="button"
                role="option"
                aria-selected={formData.status === status}
                onClick={() => {
                  setFormData({ ...formData, status });
                  setIsStatusMenuOpen(false);
                }}
                className={`p-3 rounded-lg flex items-center gap-3 transition-colors ${
                  formData.status === status
                    ? 'bg-gray-100 text-gray-900'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-2.5 h-2.5 rounded-full ${getStatusColor(status)}`}
                />
                <span className="text-sm font-medium">{status}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    ) : null;

  const renderSourceToggle = () =>
    !item ? (
      <div className="flex items-center gap-3">
        <div
          role="group"
          aria-label="Source"
          className="relative flex w-full rounded-xl bg-gray-100 p-1"
        >
          <div
            aria-hidden="true"
            className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-lg bg-white shadow-sm transition-transform duration-200 ${
              formData.source === 'NOTION' ? 'translate-x-full' : ''
            }`}
          />
          {(['LOCAL', 'NOTION'] as const).map((source) => (
            <button
              key={source}
              type="button"
              aria-pressed={formData.source === source}
              onClick={() => setFormData({ ...formData, source })}
              className={`relative z-10 flex-1 rounded-lg py-2 text-sm font-bold transition-colors ${
                formData.source === source
                  ? 'text-gray-900'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {source}
            </button>
          ))}
        </div>
      </div>
    ) : null;

  const renderUrlField = () =>
    formData.url || isUrlInputOpen ? (
      <div className="flex w-full gap-2">
        <div className="relative flex-1 min-w-0">
          <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
          <input
            type="url"
            value={formData.url || ''}
            onChange={(e) => setFormData({ ...formData, url: e.target.value })}
            onBlur={() => {
              if (!formData.url) setIsUrlInputOpen(false);
            }}
            placeholder="https://..."
            className="w-full bg-gray-50 py-3 pl-11 pr-3 rounded-xl text-sm text-gray-700 font-medium focus:outline-none border border-gray-100"
          />
        </div>
        {formData.url && (
          <button
            type="button"
            onClick={() =>
              window.open(formData.url, '_blank', 'noopener,noreferrer')
            }
            className="shrink-0 bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 rounded-xl transition-colors"
            title="Open URL"
            aria-label="Open URL"
          >
            <ExternalLink className="w-4 h-4" />
          </button>
        )}
      </div>
    ) : (
      <button
        type="button"
        onClick={() => setIsUrlInputOpen(true)}
        className="self-start flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-50 border border-gray-100 text-xs text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors"
        aria-label="Add URL"
      >
        <LinkIcon className="w-3.5 h-3.5" />
        URL
        <span className="text-gray-400">+</span>
      </button>
    );

  const renderPeopleSection = () =>
    item?.id && (item.source === 'NOTION' || item.source === 'LOCAL') ? (
      <div className="flex flex-col items-start gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {linkedPeople.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {linkedPeople.map((person) =>
                onPersonClick ? (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onPersonClick(person.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200/80 bg-gray-50 px-2.5 py-1.5 text-xs font-semibold text-gray-700 transition-colors hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700"
                  >
                    <UsersRound className="h-3.5 w-3.5 text-primary-500" />
                    {formatPersonName(person)}
                  </button>
                ) : (
                  <span
                    key={person.id}
                    className="rounded-lg bg-gray-50 px-2.5 py-1.5 text-xs text-gray-600"
                  >
                    {formatPersonName(person)}
                  </span>
                ),
              )}
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              if (isPeoplePickerOpen) {
                setIsPeoplePickerOpen(false);
              } else {
                void handleOpenPeoplePicker();
              }
            }}
            className="self-start flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-gray-50 border border-gray-100 text-xs text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            aria-label="Add person"
            aria-expanded={isPeoplePickerOpen}
          >
            <UserRoundPlus className="w-3.5 h-3.5" />
            人物
            <span className="text-gray-400">+</span>
          </button>
        </div>
        {isPeoplePickerOpen && (
          <div className="w-full space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                aria-label="Search people"
                value={personSearchQuery}
                onChange={(event) => setPersonSearchQuery(event.target.value)}
                placeholder={isLoadingPeople ? '読み込み中...' : '名前で検索'}
                disabled={isLoadingPeople || isLinkingPerson}
                className="w-full rounded-xl border border-gray-100 bg-gray-50 py-2.5 pl-9 pr-3 text-sm text-gray-700 focus:outline-none"
              />
            </div>
            <div className="h-24 overflow-y-auto rounded-xl border border-gray-100 bg-white p-1">
              {!normalizedPersonSearchQuery ? (
                <p className="flex h-full items-center justify-center text-sm text-gray-400">
                  名前を入力して検索
                </p>
              ) : (
                <>
                  {matchingPeople.map((person) => (
                    <button
                      key={person.id}
                      type="button"
                      disabled={isLinkingPerson}
                      onClick={() => void handleLinkPerson(person)}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                      <span>{formatPersonName(person)}</span>
                      {isLinkingPerson ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <span className="text-xs text-gray-400">追加</span>
                      )}
                    </button>
                  ))}
                  {!isLoadingPeople && matchingPeople.length === 0 && (
                    <p className="flex h-full items-center justify-center text-sm text-gray-500">
                      該当する人物がいません
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        )}
        {peopleError && (
          <p role="alert" className="text-xs text-red-600">
            {peopleError}
          </p>
        )}
      </div>
    ) : null;

  // ============================================================================
  // Fullscreen View
  // ============================================================================
  if (isFullscreen) {
    return (
      <>
        <DetailFullscreenView
          isVisible={isVisible}
          item={item}
          formData={formData}
          setFormData={setFormData}
          isPiece={isPiece}
          isSaveBtnNeeds={isSaveBtnNeeds}
          isSaving={isSaving}
          isDeleting={isDeleting || isTransferring}
          isExistingNotionPiece={isExistingNotionPiece}
          isExistingLocalPiece={isExistingLocalPiece}
          isLoadingLocalBody={isLoadingLocalBody}
          localBodyError={localBodyError}
          onRefreshLocalBody={() => void loadLocalBody(formData.id)}
          onAppendLocalSparks={handleAppendLocalSparks}
          isMovingNoteToBody={isMovingNoteToBody}
          hasInvalidSchedule={hasInvalidSchedule}
          noteLength={noteLength}
          isNoteTooLong={isNoteTooLong}
          startDateKey={startDateKey}
          shareActions={shareActions}
          isShareMenuOpen={isShareMenuOpen}
          setIsShareMenuOpen={setIsShareMenuOpen}
          shareMenuRef={shareMenuRef}
          setIsMoreMenuOpen={setIsMoreMenuOpen}
          setIsStatusMenuOpen={setIsStatusMenuOpen}
          onExitFullscreen={() => {
            setIsShareMenuOpen(false);
            setIsMoreMenuOpen(false);
            setIsFullscreen(false);
          }}
          onClose={onClose}
          onSave={handleSave}
          onSendToPC={onSendToPC}
          onSendToDevice={onSendToDevice}
          onMoveNoteToBody={handleMoveNoteToBody}
          linkedPeople={linkedPeople}
          onLinkPerson={linkPersonToPiece}
          onAddSuggestedPrefs={handleAddSuggestedPrefs}
          notionBlocks={notionBlocks}
          isLoadingBlocks={isLoadingBlocks}
          blocksError={blocksError}
          onRefreshBlocks={() => void loadNotionBlocks(formData.id)}
          onBlocksAppended={handleBlocksAppended}
          renderMoreMenu={renderMoreMenu}
          renderSourceToggle={renderSourceToggle}
          renderStatusSelect={renderStatusSelect}
          renderUrlField={renderUrlField}
          renderPeopleSection={renderPeopleSection}
        />
        <ConfirmModal {...confirmProps} />
      </>
    );
  }

  // ============================================================================
  // Compact Modal View (Default)
  // ============================================================================
  return (
    <>
    <div
      className={`fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 transition-all duration-300 ease-in-out ${
        isVisible
          ? 'bg-black/40 backdrop-blur-sm opacity-100'
          : 'bg-black/0 opacity-0'
      }`}
    >
      {/* onClick={onClose} バックドロップのクローズは一時停止 */}
      <div
        className={`relative bg-white w-full max-w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isVisible
            ? 'translate-y-0 sm:scale-100 sm:opacity-100'
            : 'translate-y-full sm:translate-y-0 sm:scale-95 sm:opacity-0'
        }`}
        onClick={(e) => e.stopPropagation()} // 中身のクリックでは閉じないようにする
      >
        <div className="overflow-y-auto flex-1 p-6 no-scrollbar flex flex-col gap-4">
          {/* 画像 */}
          {formData.imageUrl && (
            <div className="-mx-6 -mt-6 mb-6 h-56 relative bg-gray-100">
              <img
                src={formData.imageUrl}
                alt="Cover"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          {/* Title & Action Buttons */}
          <div className="flex gap-2">
            <input
              value={formData.title}
              onChange={(e) =>
                setFormData({ ...formData, title: e.target.value })
              }
              placeholder="Title"
              className="w-full font-bold text-2xl text-gray-900 placeholder-gray-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                setIsShareMenuOpen(false);
                setIsMoreMenuOpen(false);
                setIsFullscreen(true);
              }}
              aria-label="フルスクリーンに拡大"
              title="フルスクリーンで編集"
              className="z-10 w-10 h-10 bg-white/80 backdrop-blur-md border border-gray-200 rounded-full flex items-center justify-center text-gray-500 hover:text-primary-600 hover:bg-white shadow-sm transition-all shrink-0"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <ShareMenuButton
              actions={shareActions}
              isOpen={isShareMenuOpen}
              menuRef={shareMenuRef}
              buttonClassName="z-10 w-10 h-10 bg-white/80 backdrop-blur-md border border-gray-200 rounded-full flex items-center justify-center text-gray-500 hover:text-primary-600 hover:bg-white shadow-sm transition-all shrink-0"
              onToggle={() => {
                setIsMoreMenuOpen(false);
                setIsStatusMenuOpen(false);
                setIsShareMenuOpen((open) => !open);
              }}
              onCloseMenu={() => setIsShareMenuOpen(false)}
              onSendToPC={onSendToPC}
              onSendToDevice={onSendToDevice}
              onAfterSendToPC={onClose}
              iconClassName="w-4 h-4"
            />
            {renderMoreMenu(
              'z-10 w-10 h-10 bg-white/80 backdrop-blur-md border border-gray-200 rounded-full flex items-center justify-center text-gray-500 hover:text-gray-900 hover:bg-white shadow-sm transition-all',
            )}
          </div>

          {renderSourceToggle()}

          {/* Date, Time & Status */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center gap-3">
              <div className="relative flex-1 min-w-0">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Calendar className="w-4 h-4 text-gray-400" />
                </div>
                <input
                  aria-label="Date"
                  type="date"
                  value={formData.start_date?.slice(0, 10) || ''}
                  onChange={(e) => {
                    const nextDate = e.target.value || null;
                    setFormData((prev) => ({
                      ...prev,
                      start_date: nextDate,
                      ...(!nextDate
                        ? { start_time: null, end_date: null, end_time: null }
                        : {}),
                    }));
                  }}
                  className="w-full min-w-0 box-border appearance-none bg-gray-50 py-3 pl-9 pr-2 rounded-xl text-sm text-gray-700 font-medium focus:outline-none border border-gray-100"
                />
              </div>

              {renderStatusSelect()}
            </div>

            {formData.start_date && (
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Clock className="w-4 h-4 text-gray-400" />
                </div>
                <input
                  aria-label="Start Time"
                  type="time"
                  value={startTimeInput}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      start_time: e.target.value || null,
                    }))
                  }
                  className="w-full min-w-0 box-border appearance-none bg-gray-50 py-2.5 pl-9 pr-3 rounded-xl text-sm text-gray-700 font-medium focus:outline-none border border-gray-100"
                />
              </div>
            )}
          </div>

          {/* Type */}
          {isPiece && (
            <div className="relative">
              <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
              <select
                aria-label="Type"
                value={formData.type || 'Event'}
                onChange={(e) =>
                  setFormData({ ...formData, type: e.target.value })
                }
                className="w-full bg-gray-50 py-3 pl-11 pr-3 rounded-xl text-sm text-gray-700 font-medium focus:outline-none border border-gray-100 appearance-none"
              >
                <option value="Task">Task</option>
                <option value="Event">Event</option>
                <option value="Note">Note</option>
              </select>
            </div>
          )}

          {/* Note */}
          <div className="flex flex-col gap-1">
            <div className="relative">
              <AlignLeft className="absolute left-3 top-3 w-5 h-5 text-gray-400 pointer-events-none" />
              <textarea
                value={formData.note || ''}
                onChange={(e) =>
                  setFormData({ ...formData, note: e.target.value })
                }
                placeholder="Add a note..."
                className={`w-full bg-gray-50 py-3 pl-11 pr-3 rounded-xl text-sm text-gray-700 font-medium focus:outline-none border min-h-20 resize-none ${
                  isNoteTooLong ? 'border-red-300' : 'border-gray-100'
                }`}
              />
            </div>
            {isPiece && (
              <div className="flex items-center justify-between gap-2 px-1">
                {isNoteTooLong ? (
                  <p role="alert" className="text-[11px] text-red-500">
                    {PIECE_NOTE_MAX_LENGTH}文字以内にしてください
                    {isExistingNotionPiece ? '（詳細画面からBodyへ移動可）' : ''}
                  </p>
                ) : (
                  <span />
                )}
                <span
                  className={`font-mono text-[10px] ${
                    isNoteTooLong
                      ? 'text-red-500 font-bold'
                      : noteLength >= 800
                        ? 'text-amber-600'
                        : 'text-gray-400'
                  }`}
                >
                  {noteLength} / {PIECE_NOTE_MAX_LENGTH}
                </span>
              </div>
            )}
          </div>

          {/* URL */}
          {renderUrlField()}

          {/* People */}
          {renderPeopleSection()}

          {/* fkw array */}
          {formData.fkw && formData.fkw.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-2">
              {formData.fkw.map((tag) =>
                onTagClick ? (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      onClose();
                      onTagClick(tag);
                    }}
                    className="trails-badge transition-colors hover:bg-primary-50 hover:text-primary-700"
                  >
                    #{tag}
                  </button>
                ) : (
                  <span key={tag} className="trails-badge">
                    #{tag}
                  </span>
                ),
              )}
            </div>
          )}
        </div>

        {/* ==== 下部ボタン ==== */}
        <div className="p-6 pt-4 border-t border-gray-100 bg-white flex gap-3">
          {isSaveBtnNeeds && (
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={
                isSaving ||
                isDeleting ||
                isTransferring ||
                isMovingNoteToBody ||
                hasInvalidSchedule ||
                isNoteTooLong
              }
              className="trails-btn-primary w-full py-3.5"
            >
              {isSaving ? (
                <Loader2 className="animate-spin w-5 h-5" />
              ) : (
                <>
                  <Save className="w-4 h-4" /> Save
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="trails-btn-secondary w-full py-3.5"
          >
            Close
          </button>
        </div>
      </div>
    </div>
    <ConfirmModal {...confirmProps} />
    </>
  );
}
