export interface DocumentPictureInPictureOptions {
  width?: number;
  height?: number;
  disallowReturnToOpener?: boolean;
  preferInitialWindowPlacement?: boolean;
}

export interface DocumentPictureInPictureApi {
  requestWindow(options?: DocumentPictureInPictureOptions): Promise<Window>;
  readonly window: Window | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPictureInPictureApi;
  }
}

export interface PipWindowSize {
  width: number;
  height: number;
}

export const PIP_WINDOW_SIZE_STORAGE_KEY = 'gleis_wysiwyg_pip_size';

export const DEFAULT_PIP_WINDOW_SIZE: PipWindowSize = {
  width: 420,
  height: 540,
};

export const PIP_WINDOW_MIN_WIDTH = 280;
export const PIP_WINDOW_MAX_WIDTH = 1200;
export const PIP_WINDOW_MIN_HEIGHT = 240;
export const PIP_WINDOW_MAX_HEIGHT = 1200;

export function isDocumentPipSupported(win?: Window | null): boolean {
  const target = win ?? (typeof window !== 'undefined' ? window : null);
  return Boolean(
    target?.documentPictureInPicture &&
      typeof target.documentPictureInPicture.requestWindow === 'function',
  );
}

export function clampPipWindowSize(size: Partial<PipWindowSize>): PipWindowSize {
  const rawWidth =
    typeof size.width === 'number' && Number.isFinite(size.width)
      ? Math.round(size.width)
      : DEFAULT_PIP_WINDOW_SIZE.width;
  const rawHeight =
    typeof size.height === 'number' && Number.isFinite(size.height)
      ? Math.round(size.height)
      : DEFAULT_PIP_WINDOW_SIZE.height;

  return {
    width: Math.min(
      PIP_WINDOW_MAX_WIDTH,
      Math.max(PIP_WINDOW_MIN_WIDTH, rawWidth),
    ),
    height: Math.min(
      PIP_WINDOW_MAX_HEIGHT,
      Math.max(PIP_WINDOW_MIN_HEIGHT, rawHeight),
    ),
  };
}

export function loadPipWindowSize(
  storage?: Pick<Storage, 'getItem'> | null,
): PipWindowSize {
  try {
    const store =
      storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return { ...DEFAULT_PIP_WINDOW_SIZE };
    const raw = store.getItem(PIP_WINDOW_SIZE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PIP_WINDOW_SIZE };
    const parsed = JSON.parse(raw) as Partial<PipWindowSize> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_PIP_WINDOW_SIZE };
    }
    return clampPipWindowSize(parsed);
  } catch {
    return { ...DEFAULT_PIP_WINDOW_SIZE };
  }
}

export function savePipWindowSize(
  size: Partial<PipWindowSize>,
  storage?: Pick<Storage, 'setItem'> | null,
): PipWindowSize {
  const clamped = clampPipWindowSize(size);
  try {
    const store =
      storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    store?.setItem(PIP_WINDOW_SIZE_STORAGE_KEY, JSON.stringify(clamped));
  } catch {
    // Ignore storage quota or private mode errors
  }
  return clamped;
}

/**
 * 親ドキュメントのテーマ属性とスタイルシートを Document PiP ウィンドウへ同期する。
 */
export function syncDocumentStyles(
  sourceDoc: Document,
  targetDoc: Document,
): void {
  const sourceHtml = sourceDoc.documentElement;
  const targetHtml = targetDoc.documentElement;

  const theme = sourceHtml.getAttribute('data-theme');
  if (theme) {
    targetHtml.setAttribute('data-theme', theme);
  } else {
    targetHtml.removeAttribute('data-theme');
  }

  targetHtml.setAttribute('data-pip-window', 'true');
  if (sourceHtml.lang) {
    targetHtml.lang = sourceHtml.lang;
  }
  targetHtml.className = sourceHtml.className;

  if (sourceDoc.body) {
    targetDoc.body.className = sourceDoc.body.className;
  }

  // 既存のコピー済みスタイルを差し替える
  targetDoc.head
    .querySelectorAll('[data-gleis-pip-style="true"]')
    .forEach((node) => node.remove());

  Array.from(sourceDoc.styleSheets).forEach((sheet) => {
    try {
      const rules = Array.from(sheet.cssRules)
        .map((rule) => rule.cssText)
        .join('\n');
      const styleEl = targetDoc.createElement('style');
      styleEl.setAttribute('data-gleis-pip-style', 'true');
      styleEl.textContent = rules;
      targetDoc.head.appendChild(styleEl);
    } catch {
      if (sheet.href) {
        const linkEl = targetDoc.createElement('link');
        linkEl.setAttribute('data-gleis-pip-style', 'true');
        linkEl.rel = 'stylesheet';
        linkEl.href = sheet.href;
        targetDoc.head.appendChild(linkEl);
      }
    }
  });
}

/**
 * 親ドキュメントの data-theme 変更を監視し、PiP ウィンドウへリアルタイム反映する。
 */
export function observeThemeSync(
  sourceDoc: Document,
  targetDoc: Document,
): () => void {
  const observer = new MutationObserver(() => {
    const theme = sourceDoc.documentElement.getAttribute('data-theme');
    if (theme) {
      targetDoc.documentElement.setAttribute('data-theme', theme);
    } else {
      targetDoc.documentElement.removeAttribute('data-theme');
    }
  });

  observer.observe(sourceDoc.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  return () => observer.disconnect();
}

export interface TaskNonBodyComparable {
  title?: string | null;
  area?: string | null;
  status?: string | null;
  start_date?: string | null;
  start_time?: string | null;
  end_date?: string | null;
  end_time?: string | null;
  type?: string | null;
  topics?: string[] | null;
  fkw?: string[] | null;
  note?: string | null;
  url?: string | null;
  parent_id?: string | null;
  duration_minutes?: number | null;
}

const normalizeNullableDate = (value?: string | null): string | null =>
  value ? value.slice(0, 10) : null;

const normalizeStringArray = (value?: string[] | null): string =>
  JSON.stringify(Array.isArray(value) ? value : []);

/**
 * 既存タスクに対して、Body 以外のフィールドに未保存変更があるかを判定する。
 * PiP へ切り出した際に詳細モーダルを自動で閉じてよいかの判定に使う。
 */
export function hasNonBodyTaskChanges(
  originalTask: TaskNonBodyComparable | null | undefined,
  currentForm: TaskNonBodyComparable,
): boolean {
  if (!originalTask) return true;

  const origArea = originalTask.area === 'Life' ? 'Life' : 'Work';
  const currArea = currentForm.area === 'Life' ? 'Life' : 'Work';
  const origDuration =
    typeof originalTask.duration_minutes === 'number'
      ? originalTask.duration_minutes
      : null;
  const currDuration =
    typeof currentForm.duration_minutes === 'number'
      ? currentForm.duration_minutes
      : null;

  return (
    (originalTask.title || '') !== (currentForm.title || '') ||
    origArea !== currArea ||
    (originalTask.status || 'INBOX') !== (currentForm.status || 'INBOX') ||
    normalizeNullableDate(originalTask.start_date) !==
      normalizeNullableDate(currentForm.start_date) ||
    (originalTask.start_time ?? null) !== (currentForm.start_time ?? null) ||
    normalizeNullableDate(originalTask.end_date) !==
      normalizeNullableDate(currentForm.end_date) ||
    (originalTask.end_time ?? null) !== (currentForm.end_time ?? null) ||
    (originalTask.type || 'Task') !== (currentForm.type || 'Task') ||
    normalizeStringArray(originalTask.topics) !==
      normalizeStringArray(currentForm.topics) ||
    normalizeStringArray(originalTask.fkw) !==
      normalizeStringArray(currentForm.fkw) ||
    (originalTask.note || '') !== (currentForm.note || '') ||
    (originalTask.url || '') !== (currentForm.url || '') ||
    (originalTask.parent_id || null) !== (currentForm.parent_id || null) ||
    origDuration !== currDuration
  );
}
