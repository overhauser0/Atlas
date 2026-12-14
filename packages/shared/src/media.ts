// packages/shared/src/media.ts

import { atlasFetch } from './api';

export const MAX_MEDIA_FILE_SIZE_MB = 10;
export const MAX_MEDIA_FILE_SIZE_BYTES = MAX_MEDIA_FILE_SIZE_MB * 1024 * 1024;

export const ALLOWED_MEDIA_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export const ALLOWED_MEDIA_ACCEPT = ALLOWED_MEDIA_MIME_TYPES.join(',');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface UploadedMediaAsset {
  id: string;
  url: string;
  original_filename: string;
  mime_type: string;
  size_bytes: number;
  local_piece_id: string | null;
  created_at: string;
}

/** ファイルの種別・サイズをアップロード前に簡易検証する。 */
export const validateMediaFile = (file: File): string | null => {
  if (file.size <= 0) {
    return '空のファイルはアップロードできません';
  }
  if (file.size > MAX_MEDIA_FILE_SIZE_BYTES) {
    return `画像サイズは ${MAX_MEDIA_FILE_SIZE_MB}MB 以下にしてください`;
  }
  if (
    file.type &&
    !(ALLOWED_MEDIA_MIME_TYPES as readonly string[]).includes(file.type)
  ) {
    return 'PNG / JPEG / WebP / GIF 形式の画像のみアップロードできます';
  }
  return null;
};

/** ローカル Piece 用の画像を Atlas サーバーへアップロードする。 */
export const uploadPieceMedia = async (
  file: File,
  options?: { localPieceId?: string | null },
): Promise<UploadedMediaAsset> => {
  const validationError = validateMediaFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const formData = new FormData();
  formData.append('file', file);

  const localPieceId = options?.localPieceId?.trim();
  if (localPieceId && UUID_REGEX.test(localPieceId)) {
    formData.append('localPieceId', localPieceId);
  }

  const response = await atlasFetch('/media', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    let errorMessage = `画像のアップロードに失敗しました (HTTP ${response.status})`;
    try {
      const payload = (await response.json()) as {
        error?: string;
        message?: string;
      };
      if (payload?.message) {
        errorMessage = payload.message;
      } else if (payload?.error) {
        errorMessage = payload.error;
      }
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(errorMessage);
  }

  const data = (await response.json()) as { media?: UploadedMediaAsset };
  if (!data?.media?.url) {
    throw new Error('サーバーから画像URLを取得できませんでした');
  }
  return data.media;
};

/** DataTransfer（クリップボードや D&D）から画像ファイル一覧を抽出する。 */
export const extractImageFilesFromDataTransfer = (
  dataTransfer: DataTransfer | null | undefined,
): File[] => {
  if (!dataTransfer) return [];
  const files: File[] = [];

  if (dataTransfer.items && dataTransfer.items.length > 0) {
    for (let i = 0; i < dataTransfer.items.length; i += 1) {
      const item = dataTransfer.items[i];
      if (item.kind !== 'file') continue;
      const file = item.getAsFile();
      if (file && file.type.startsWith('image/')) {
        files.push(file);
      }
    }
  }

  if (files.length === 0 && dataTransfer.files && dataTransfer.files.length > 0) {
    for (let i = 0; i < dataTransfer.files.length; i += 1) {
      const file = dataTransfer.files[i];
      if (file && file.type.startsWith('image/')) {
        files.push(file);
      }
    }
  }

  return files;
};

/** Markdown 画像記法 `![alt](url)` を生成する。 */
export const formatMarkdownImage = (alt: string, url: string): string => {
  const safeAlt = alt
    .replace(/[\r\n]+/g, ' ')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .trim();
  return `![${safeAlt}](${url})`;
};

/** テキストエリアの指定位置にブロック画像 Markdown を適切な改行付きで挿入する。 */
export const insertMarkdownBlockAtSelection = (
  current: string,
  blockText: string,
  start: number,
  end: number,
): { nextValue: string; nextCursor: number } => {
  const before = current.slice(0, start);
  const after = current.slice(end);

  const leadingBreak =
    before.length === 0
      ? ''
      : before.endsWith('\n\n')
        ? ''
        : before.endsWith('\n')
          ? '\n'
          : '\n\n';

  const trailingBreak =
    after.length === 0
      ? '\n'
      : after.startsWith('\n\n')
        ? ''
        : after.startsWith('\n')
          ? '\n'
          : '\n\n';

  const inserted = `${leadingBreak}${blockText}${trailingBreak}`;
  return {
    nextValue: `${before}${inserted}${after}`,
    nextCursor: before.length + inserted.length,
  };
};
