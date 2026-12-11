// atlas-server/src/services/immich/immich.client.ts

import { AppError } from '../../utils/app-error';

export class ImmichServiceError extends AppError {
  constructor(
    public readonly status: 400 | 404 | 502,
    message: string,
  ) {
    super(status, message);
  }
}

export interface ImmichUser {
  id: string;
}

export interface ImmichExifInfo {
  dateTimeOriginal?: string | null;
  make?: string | null;
  model?: string | null;
  lensModel?: string | null;
  focalLength?: number | string | null;
  state?: string | null;
  city?: string | null;
}

export interface ImmichAssetPerson {
  id: string;
  name?: string | null;
}

export interface ImmichAsset {
  id: string;
  ownerId?: string;
  originalFileName?: string;
  fileCreatedAt?: string;
  localDateTime?: string;
  thumbhash?: string | null;
  exifInfo?: ImmichExifInfo | null;
  people?: ImmichAssetPerson[] | null;
}

export type ImmichSearchResponse =
  | ImmichAsset[]
  | {
      assets?: { items?: ImmichAsset[] };
      items?: ImmichAsset[];
    };

export const getImmichConfig = () => {
  const apiUrl = process.env.IMMICH_API_URL?.trim().replace(/\/+$/, '');
  const apiKey = process.env.IMMICH_API_KEY?.trim();

  if (!apiUrl) {
    throw new Error('IMMICH_API_URL is not configured');
  }
  if (!apiKey) {
    throw new Error('IMMICH_API_KEY is not configured');
  }

  return { apiUrl, apiKey };
};

interface ImmichFetchOptions {
  method?: string;
  body?: unknown;
  acceptJson?: boolean;
}

/** Immich API への認証済み HTTP リクエストを送信する共通クライアント。 */
export const immichFetch = async (
  path: string,
  options: ImmichFetchOptions = {},
): Promise<Response> => {
  const { apiUrl, apiKey } = getImmichConfig();
  const { method = 'GET', body, acceptJson = true } = options;

  const headers: Record<string, string> = {
    'x-api-key': apiKey,
  };
  if (acceptJson) {
    headers.Accept = 'application/json';
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  return fetch(`${apiUrl}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
};

export const extractImmichAssets = (
  json: ImmichSearchResponse,
): ImmichAsset[] => {
  if (Array.isArray(json)) return json;
  if (Array.isArray(json?.assets?.items)) return json.assets.items;
  if (Array.isArray(json?.items)) return json.items;
  return [];
};

/** Immich API から現在の認証ユーザーを取得する。 */
export const getMyImmichUser = async (): Promise<ImmichUser> => {
  const meRes = await immichFetch('/users/me');
  if (!meRes.ok) throw new Error('Failed to fetch user');
  return (await meRes.json()) as ImmichUser;
};

/** 自分のアセットを `/search/metadata` でページネーションしながら順次処理する。 */
export const forEachMyImmichAssetPage = async (
  myUserId: string,
  options: { maxPages: number; pageSize?: number },
  onPage: (items: ImmichAsset[]) => void,
): Promise<void> => {
  const pageSize = options.pageSize ?? 1000;
  let page = 1;

  while (page <= options.maxPages) {
    const searchRes = await immichFetch('/search/metadata', {
      method: 'POST',
      body: {
        withExif: true,
        ownerId: myUserId,
        page,
        size: pageSize,
      },
    });

    if (!searchRes.ok) break;

    const json = (await searchRes.json()) as ImmichSearchResponse;
    const items = extractImmichAssets(json);
    if (items.length === 0) break;

    onPage(items);

    if (items.length < pageSize) break;
    page++;
  }
};
