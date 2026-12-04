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
