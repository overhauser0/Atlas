'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { atlasFetch } from '@atlas/shared/api';
import type { ToastAddFn } from '@/components/ui/Toast';
import {
  isDocumentPipSupported,
  loadPipWindowSize,
  observeThemeSync,
  savePipWindowSize,
  syncDocumentStyles,
} from '@/utils/documentPip';

export type PipSaveStatus = 'saved' | 'dirty' | 'saving' | 'error';
export type PipTargetType = 'piece' | 'note';

export interface OpenWysiwygPipParams {
  pieceId: string;
  targetType?: PipTargetType;
  title: string;
  initialBody: string;
  /** 元画面上で未保存の本文変更がある場合 true */
  isDirty?: boolean;
}

export interface PipReturnPayload {
  pieceId: string;
  targetType: PipTargetType;
  body: string;
  saved: boolean;
}

interface UseWysiwygPipSessionOptions {
  addToast: ToastAddFn;
  onBodySaved?: (
    pieceId: string,
    savedBody: string,
    targetType: PipTargetType,
  ) => void;
  onReturnToDetail?: (payload: PipReturnPayload) => void;
  onPipClosed?: (payload: {
    pieceId: string;
    targetType: PipTargetType;
    body: string;
  }) => void;
}

const AUTOSAVE_DELAY_MS = 1500;
const RESIZE_SAVE_DELAY_MS = 250;

export function useWysiwygPipSession({
  addToast,
  onBodySaved,
  onReturnToDetail,
  onPipClosed,
}: UseWysiwygPipSessionOptions) {
  const [isSupported, setIsSupported] = useState(false);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(
    null,
  );
  const [pieceId, setPieceId] = useState<string | null>(null);
  const [targetType, setTargetType] = useState<PipTargetType>('piece');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [contentVersion, setContentVersion] = useState(0);
  const [saveStatus, setSaveStatus] = useState<PipSaveStatus>('saved');
  const [saveError, setSaveError] = useState('');

  const pipWindowRef = useRef<Window | null>(null);
  const pieceIdRef = useRef<string | null>(null);
  const targetTypeRef = useRef<PipTargetType>('piece');
  const bodyRef = useRef('');
  const savedBodyRef = useRef('');
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resizeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isSavingRef = useRef(false);
  const pendingResaveRef = useRef(false);
  const cleanupListenersRef = useRef<(() => void) | null>(null);
  const isClosingInternallyRef = useRef(false);

  const addToastRef = useRef(addToast);
  const onBodySavedRef = useRef(onBodySaved);
  const onReturnToDetailRef = useRef(onReturnToDetail);
  const onPipClosedRef = useRef(onPipClosed);

  addToastRef.current = addToast;
  onBodySavedRef.current = onBodySaved;
  onReturnToDetailRef.current = onReturnToDetail;
  onPipClosedRef.current = onPipClosed;

  useEffect(() => {
    setIsSupported(isDocumentPipSupported());
  }, []);

  const clearAutosaveTimer = useCallback(() => {
    if (autosaveTimerRef.current !== null) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  const clearResizeTimer = useCallback(() => {
    if (resizeTimerRef.current !== null) {
      clearTimeout(resizeTimerRef.current);
      resizeTimerRef.current = null;
    }
  }, []);

  const patchTargetBody = useCallback(
    async (
      targetId: string,
      targetKind: PipTargetType,
      nextBody: string,
      options?: { keepalive?: boolean },
    ): Promise<boolean> => {
      try {
        const endpoint =
          targetKind === 'note'
            ? `/notes/${encodeURIComponent(targetId)}`
            : `/pieces/${encodeURIComponent(targetId)}`;
        const payload =
          targetKind === 'note'
            ? { content: nextBody }
            : { body: nextBody, source: 'LOCAL' };

        const res = await atlasFetch(endpoint, {
          method: 'PATCH',
          body: JSON.stringify(payload),
          ...(options?.keepalive ? { keepalive: true } : {}),
        });
        if (!res.ok) {
          throw new Error(`保存に失敗しました (${res.status})`);
        }
        onBodySavedRef.current?.(targetId, nextBody, targetKind);
        return true;
      } catch (err) {
        console.error('Failed to save PiP body:', err);
        return false;
      }
    },
    [],
  );

  const saveNow = useCallback(
    async (options?: { silentToast?: boolean; keepalive?: boolean }): Promise<boolean> => {
      clearAutosaveTimer();

      const currentId = pieceIdRef.current;
      const currentTargetType = targetTypeRef.current;
      if (!currentId) return true;

      const snapshotBody = bodyRef.current;
      if (snapshotBody === savedBodyRef.current) {
        setSaveStatus('saved');
        setSaveError('');
        return true;
      }

      if (isSavingRef.current) {
        pendingResaveRef.current = true;
        return false;
      }

      isSavingRef.current = true;
      setSaveStatus('saving');
      setSaveError('');

      const ok = await patchTargetBody(
        currentId,
        currentTargetType,
        snapshotBody,
        {
          keepalive: options?.keepalive,
        },
      );

      isSavingRef.current = false;

      // セッションが別アイテムへ切り替わっていたら UI 状態は触らない
      if (
        pieceIdRef.current !== currentId ||
        targetTypeRef.current !== currentTargetType
      ) {
        return ok;
      }

      if (ok) {
        savedBodyRef.current = snapshotBody;
        if (pendingResaveRef.current || bodyRef.current !== snapshotBody) {
          pendingResaveRef.current = false;
          return saveNow({ silentToast: true });
        }
        setSaveStatus('saved');
        setSaveError('');
        return true;
      }

      pendingResaveRef.current = false;
      setSaveStatus('error');
      setSaveError('保存に失敗しました');
      if (!options?.silentToast) {
        addToastRef.current('本文の保存に失敗しました', 'alert');
      }
      return false;
    },
    [clearAutosaveTimer, patchTargetBody],
  );

  const flushDetachedSnapshot = useCallback(
    (
      targetId: string | null,
      targetKind: PipTargetType,
      currentBody: string,
      syncedBody: string,
    ) => {
      if (!targetId || currentBody === syncedBody) return;
      void patchTargetBody(targetId, targetKind, currentBody, {
        keepalive: true,
      }).then((ok) => {
        if (!ok) {
          addToastRef.current(
            '最前面ウィンドウの未保存内容を保存できませんでした',
            'alert',
          );
        }
      });
    },
    [patchTargetBody],
  );

  const teardownSessionState = useCallback(() => {
    clearAutosaveTimer();
    clearResizeTimer();
    cleanupListenersRef.current?.();
    cleanupListenersRef.current = null;

    pipWindowRef.current = null;
    pieceIdRef.current = null;
    targetTypeRef.current = 'piece';
    bodyRef.current = '';
    savedBodyRef.current = '';
    isSavingRef.current = false;
    pendingResaveRef.current = false;

    setPipWindow(null);
    setPortalContainer(null);
    setPieceId(null);
    setTargetType('piece');
    setTitle('');
    setBody('');
    setSaveStatus('saved');
    setSaveError('');
  }, [clearAutosaveTimer, clearResizeTimer]);

  const scheduleAutosave = useCallback(() => {
    clearAutosaveTimer();
    autosaveTimerRef.current = setTimeout(() => {
      autosaveTimerRef.current = null;
      void saveNow({ silentToast: true });
    }, AUTOSAVE_DELAY_MS);
  }, [clearAutosaveTimer, saveNow]);

  const updateBody = useCallback(
    (nextBody: string) => {
      bodyRef.current = nextBody;
      setBody(nextBody);

      if (nextBody === savedBodyRef.current) {
        clearAutosaveTimer();
        if (!isSavingRef.current) {
          setSaveStatus('saved');
          setSaveError('');
        }
        return;
      }

      if (!isSavingRef.current) {
        setSaveStatus('dirty');
        setSaveError('');
      }
      scheduleAutosave();
    },
    [clearAutosaveTimer, scheduleAutosave],
  );

  const openPip = useCallback(
    async ({
      pieceId: nextPieceId,
      targetType: nextTargetType = 'piece',
      title: nextTitle,
      initialBody,
      isDirty = false,
    }: OpenWysiwygPipParams): Promise<boolean> => {
      if (!nextPieceId) return false;
      if (!isDocumentPipSupported()) {
        addToastRef.current(
          'このブラウザは最前面ミニウィンドウ (Document PiP) に対応していません',
          'alert',
        );
        return false;
      }

      const existingWin = pipWindowRef.current;
      const existingPieceId = pieceIdRef.current;
      const existingTargetType = targetTypeRef.current;

      // すでに開いている PiP ウィンドウを再利用（User Activation 制約も回避）
      if (existingWin && !existingWin.closed) {
        if (
          existingPieceId &&
          (existingPieceId !== nextPieceId ||
            existingTargetType !== nextTargetType)
        ) {
          clearAutosaveTimer();
          flushDetachedSnapshot(
            existingPieceId,
            existingTargetType,
            bodyRef.current,
            savedBodyRef.current,
          );
        }

        const resolvedTitle = nextTitle.trim() || 'Untitled';
        existingWin.document.title = `${resolvedTitle} — Gleis`;

        pieceIdRef.current = nextPieceId;
        targetTypeRef.current = nextTargetType;
        bodyRef.current = initialBody;
        savedBodyRef.current = isDirty ? '__FORCE_DIRTY__' : initialBody;
        isSavingRef.current = false;
        pendingResaveRef.current = false;

        setPieceId(nextPieceId);
        setTargetType(nextTargetType);
        setTitle(resolvedTitle);
        setBody(initialBody);
        setContentVersion((v) => v + 1);
        setSaveError('');
        if (isDirty) {
          setSaveStatus('dirty');
          scheduleAutosave();
        } else {
          setSaveStatus('saved');
        }

        existingWin.focus();
        return true;
      }

      // 新規 PiP ウィンドウを同期的に要求（クリックイベント直下で呼ぶ）
      let win: Window;
      try {
        const size = loadPipWindowSize();
        win = await window.documentPictureInPicture!.requestWindow({
          width: size.width,
          height: size.height,
        });
      } catch (err) {
        console.error('Failed to open Document PiP window:', err);
        addToastRef.current('最前面ウィンドウを開けませんでした', 'alert');
        return false;
      }

      syncDocumentStyles(document, win.document);
      const resolvedTitle = nextTitle.trim() || 'Untitled';
      win.document.title = `${resolvedTitle} — Gleis`;

      const container = win.document.createElement('div');
      container.id = 'gleis-pip-root';
      container.className = 'h-full w-full overflow-hidden';
      win.document.body.innerHTML = '';
      win.document.body.appendChild(container);

      const stopThemeObserver = observeThemeSync(document, win.document);

      const handleResize = () => {
        clearResizeTimer();
        resizeTimerRef.current = setTimeout(() => {
          if (win.closed) return;
          savePipWindowSize({
            width: win.innerWidth,
            height: win.innerHeight,
          });
        }, RESIZE_SAVE_DELAY_MS);
      };

      const handlePageHide = () => {
        if (isClosingInternallyRef.current) return;
        const closingId = pieceIdRef.current;
        const closingType = targetTypeRef.current;
        const closingBody = bodyRef.current;
        const closingSaved = savedBodyRef.current;
        teardownSessionState();
        if (closingId) {
          onPipClosedRef.current?.({
            pieceId: closingId,
            targetType: closingType,
            body: closingBody,
          });
        }
        flushDetachedSnapshot(closingId, closingType, closingBody, closingSaved);
      };

      win.addEventListener('resize', handleResize);
      win.addEventListener('pagehide', handlePageHide);

      cleanupListenersRef.current = () => {
        stopThemeObserver();
        win.removeEventListener('resize', handleResize);
        win.removeEventListener('pagehide', handlePageHide);
      };

      pipWindowRef.current = win;
      pieceIdRef.current = nextPieceId;
      targetTypeRef.current = nextTargetType;
      bodyRef.current = initialBody;
      savedBodyRef.current = isDirty ? '__FORCE_DIRTY__' : initialBody;
      isSavingRef.current = false;
      pendingResaveRef.current = false;

      setPipWindow(win);
      setPortalContainer(container);
      setPieceId(nextPieceId);
      setTargetType(nextTargetType);
      setTitle(resolvedTitle);
      setBody(initialBody);
      setContentVersion((v) => v + 1);
      setSaveError('');
      if (isDirty) {
        setSaveStatus('dirty');
        scheduleAutosave();
      } else {
        setSaveStatus('saved');
      }

      return true;
    },
    [
      clearAutosaveTimer,
      clearResizeTimer,
      flushDetachedSnapshot,
      scheduleAutosave,
      teardownSessionState,
    ],
  );

  const closePip = useCallback(async () => {
    const currentWin = pipWindowRef.current;
    const currentId = pieceIdRef.current;
    const currentType = targetTypeRef.current;
    const currentBody = bodyRef.current;
    const syncedBody = savedBodyRef.current;

    if (!currentWin && !currentId) return;

    isClosingInternallyRef.current = true;
    try {
      clearAutosaveTimer();
      if (currentWin && !currentWin.closed) {
        savePipWindowSize({
          width: currentWin.innerWidth,
          height: currentWin.innerHeight,
        });
        currentWin.close();
      }
      teardownSessionState();
      if (currentId && currentBody !== syncedBody) {
        const ok = await patchTargetBody(currentId, currentType, currentBody, {
          keepalive: true,
        });
        if (!ok) {
          addToastRef.current(
            '最前面ウィンドウの未保存内容を保存できませんでした',
            'alert',
          );
        }
      }
    } finally {
      isClosingInternallyRef.current = false;
    }
  }, [clearAutosaveTimer, patchTargetBody, teardownSessionState]);

  const returnToDetail = useCallback(async () => {
    const currentWin = pipWindowRef.current;
    const currentId = pieceIdRef.current;
    const currentType = targetTypeRef.current;
    const currentBody = bodyRef.current;
    const syncedBody = savedBodyRef.current;

    if (!currentId) return;

    isClosingInternallyRef.current = true;
    let saved = true;
    try {
      clearAutosaveTimer();
      if (currentBody !== syncedBody) {
        setSaveStatus('saving');
        saved = await patchTargetBody(currentId, currentType, currentBody);
        if (!saved) {
          addToastRef.current(
            currentType === 'note'
              ? '本文の保存に失敗しました（編集内容はノート画面へ引き継ぎます）'
              : '本文の保存に失敗しました（編集内容は詳細モーダルへ引き継ぎます）',
            'alert',
          );
        }
      }
      if (currentWin && !currentWin.closed) {
        savePipWindowSize({
          width: currentWin.innerWidth,
          height: currentWin.innerHeight,
        });
        currentWin.close();
      }
      teardownSessionState();
    } finally {
      isClosingInternallyRef.current = false;
    }

    if (typeof window !== 'undefined') {
      window.focus();
    }
    onReturnToDetailRef.current?.({
      pieceId: currentId,
      targetType: currentType,
      body: currentBody,
      saved,
    });
  }, [clearAutosaveTimer, patchTargetBody, teardownSessionState]);

  const focusPip = useCallback(() => {
    const win = pipWindowRef.current;
    if (win && !win.closed) {
      win.focus();
    }
  }, []);

  const syncTitle = useCallback(
    (
      targetId: string,
      nextTitle: string,
      expectedType?: PipTargetType,
    ) => {
      if (pieceIdRef.current !== targetId) return;
      if (expectedType && targetTypeRef.current !== expectedType) return;
      const resolvedTitle = nextTitle.trim() || 'Untitled';
      setTitle(resolvedTitle);
      const win = pipWindowRef.current;
      if (win && !win.closed) {
        win.document.title = `${resolvedTitle} — Gleis`;
      }
    },
    [],
  );

  // 親ウィンドウがアンマウント・リロードされた際に未保存分をフラッシュしてPiPを閉じる
  useEffect(() => {
    const handleBeforeUnload = () => {
      const currentId = pieceIdRef.current;
      const currentType = targetTypeRef.current;
      const currentBody = bodyRef.current;
      const syncedBody = savedBodyRef.current;
      flushDetachedSnapshot(currentId, currentType, currentBody, syncedBody);
      if (pipWindowRef.current && !pipWindowRef.current.closed) {
        isClosingInternallyRef.current = true;
        pipWindowRef.current.close();
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      const win = pipWindowRef.current;
      if (win && !win.closed) {
        isClosingInternallyRef.current = true;
        win.close();
      }
      teardownSessionState();
    };
  }, [flushDetachedSnapshot, teardownSessionState]);

  return {
    isSupported,
    isOpen: Boolean(pipWindow && portalContainer && pieceId),
    pipWindow,
    portalContainer,
    pieceId,
    targetType,
    title,
    body,
    contentKey: `${targetType}:${pieceId ?? 'none'}:${contentVersion}`,
    saveStatus,
    saveError,
    openPip,
    updateBody,
    saveNow,
    closePip,
    returnToDetail,
    focusPip,
    syncTitle,
  };
}
