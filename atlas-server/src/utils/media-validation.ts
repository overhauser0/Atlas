// atlas-server/src/utils/media-validation.ts

import type { AllowedImageMimeType } from '../models/media.model';

export interface DetectedImageType {
  mimeType: AllowedImageMimeType;
  extension: 'png' | 'jpg' | 'webp' | 'gif';
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** バイナリ先頭のマジックバイトから許可対象の画像フォーマットを判定する。 */
export const detectImageType = (buffer: Buffer): DetectedImageType | null => {
  if (buffer.length < 12) {
    // GIF / JPEG の最小ヘッダチェック用に4バイト未満は即弾く
    if (buffer.length < 4) return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }

  // JPEG: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // GIF: GIF87a / GIF89a
  if (
    buffer.length >= 6 &&
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return { mimeType: 'image/gif', extension: 'gif' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }

  return null;
};

/** 元のファイル名からパス区切りや制御文字を除去し安全な表示名にする。 */
export const sanitizeOriginalFilename = (filename: string | undefined): string => {
  if (!filename) return '';
  const basename = filename.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const cleaned = basename.replace(/[\x00-\x1f\x7f]/g, '').trim();
  return cleaned.slice(0, 255);
};

export const isUuid = (value: string): boolean => UUID_REGEX.test(value);
