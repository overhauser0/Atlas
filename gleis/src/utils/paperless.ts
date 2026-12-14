import { parseGleisLink } from './scheme';

export const getAtlasPublicHttpUrl = (
  wsUrl: string | undefined = process.env.NEXT_PUBLIC_WS_URL,
): string | null => {
  const trimmed = wsUrl?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'wss:') parsed.protocol = 'https:';
    else if (parsed.protocol === 'ws:') parsed.protocol = 'http:';
    else if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return null;
  }
};

export const buildPaperlessViewUrl = (
  ticket: string,
  options?: {
    wsUrl?: string;
    origin?: string | null;
    absolute?: boolean;
  },
): string | null => {
  const trimmedTicket = ticket.trim();
  if (!trimmedTicket) return null;

  const encodedTicket = encodeURIComponent(trimmedTicket);
  const publicBaseUrl = getAtlasPublicHttpUrl(
    options && 'wsUrl' in options ? options.wsUrl : process.env.NEXT_PUBLIC_WS_URL,
  );

  // PWA外／PCブラウザへ渡すため、別オリジンの atlas-server 公開URLを優先する
  if (publicBaseUrl) {
    return `${publicBaseUrl}/paperless/view?ticket=${encodedTicket}`;
  }

  const relativePath = `/api/paperless/view?ticket=${encodedTicket}`;
  if (!options?.absolute) {
    return relativePath;
  }

  const fallbackOrigin =
    options && 'origin' in options
      ? options.origin
      : typeof window !== 'undefined'
        ? window.location.origin
        : null;

  if (!fallbackOrigin) return null;
  try {
    const parsedOrigin = new URL(fallbackOrigin);
    if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
      return null;
    }
    return `${parsedOrigin.origin}${relativePath}`;
  } catch {
    return null;
  }
};

export const extractPaperlessDocumentId = (url: string): number | null => {
  const parsed = parseGleisLink(url);
  if (!parsed || parsed.type !== 'document') return null;
  const paperlessId = Number(parsed.target);
  if (!Number.isSafeInteger(paperlessId) || paperlessId <= 0) return null;
  return paperlessId;
};

export interface PaperlessUploadProgress {
  total: number;
  completed: number;
  succeeded: number;
  failed: number;
  currentFileName: string | null;
}

export interface PaperlessUploadResult {
  total: number;
  succeeded: number;
  failed: number;
  succeededFileNames: string[];
  failedFileNames: string[];
}

const SUPPORTED_PAPERLESS_EXTENSIONS =
  /\.(pdf|png|jpe?g|webp|gif|tiff?|bmp|heic|heif)$/i;

export const isSupportedPaperlessFile = (
  file: Pick<File, 'type' | 'name'>,
): boolean => {
  if (file.type === 'application/pdf' || file.type.startsWith('image/')) {
    return true;
  }
  if (!file.type && file.name) {
    return SUPPORTED_PAPERLESS_EXTENSIONS.test(file.name);
  }
  return false;
};

export const partitionPaperlessUploadFiles = <
  T extends Pick<File, 'type' | 'name'>,
>(
  files: T[],
): { validFiles: T[]; skippedFiles: T[] } => {
  const validFiles: T[] = [];
  const skippedFiles: T[] = [];

  for (const file of files) {
    if (isSupportedPaperlessFile(file)) {
      validFiles.push(file);
    } else {
      skippedFiles.push(file);
    }
  }

  return { validFiles, skippedFiles };
};

export const hasDraggedFiles = (
  dataTransfer: Pick<DataTransfer, 'types'> | null | undefined,
): boolean => {
  if (!dataTransfer?.types) return false;
  return Array.from(dataTransfer.types).includes('Files');
};

export const calculateProgressPercent = (
  current: number,
  total: number,
): number => {
  if (!Number.isFinite(current) || !Number.isFinite(total) || total <= 0) {
    return 0;
  }
  const ratio = Math.min(1, Math.max(0, current / total));
  return Math.round(ratio * 100);
};

export const formatPaperlessUploadToast = (
  result: PaperlessUploadResult,
): {
  message: string;
  type: 'info' | 'alert';
  icon: 'document' | 'alert';
} | null => {
  if (result.total === 0) return null;

  if (result.failed === 0) {
    if (result.succeeded === 1 && result.succeededFileNames[0]) {
      return {
        message: `「${result.succeededFileNames[0]}」を Paperless に送信しました`,
        type: 'info',
        icon: 'document',
      };
    }
    return {
      message: `${result.succeeded}件の書類を Paperless に送信しました`,
      type: 'info',
      icon: 'document',
    };
  }

  const failedPreview = result.failedFileNames.slice(0, 2).join(', ');
  const moreSuffix =
    result.failedFileNames.length > 2
      ? ` ほか${result.failedFileNames.length - 2}件`
      : '';

  if (result.succeeded === 0) {
    return {
      message: failedPreview
        ? `アップロードに失敗しました（${failedPreview}${moreSuffix}）`
        : `${result.failed}件のアップロードに失敗しました`,
      type: 'alert',
      icon: 'alert',
    };
  }

  return {
    message: failedPreview
      ? `${result.succeeded}件送信完了・${result.failed}件失敗（${failedPreview}${moreSuffix}）`
      : `${result.succeeded}件送信完了・${result.failed}件失敗しました`,
    type: 'alert',
    icon: 'alert',
  };
};
