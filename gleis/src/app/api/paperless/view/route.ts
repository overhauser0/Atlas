import { getInternalApiUrl } from '@atlas/shared/server/proxy';
import { verifyRequestSession } from '@atlas/shared/server/session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const jsonResponse = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });

export async function GET(request: Request) {
  const session = verifyRequestSession(request, 'gleis');
  if (!session) {
    return jsonResponse({ success: false, error: 'Unauthorized' }, 401);
  }

  const incomingUrl = new URL(request.url);
  const ticket = incomingUrl.searchParams.get('ticket')?.trim();
  if (!ticket) {
    return jsonResponse({ success: false, error: 'Ticket is required' }, 400);
  }

  const upstream = await fetch(
    `${getInternalApiUrl()}/paperless/view?ticket=${encodeURIComponent(ticket)}`,
    { method: 'GET' },
  );

  const responseHeaders = new Headers();
  responseHeaders.set(
    'Content-Type',
    upstream.headers.get('content-type') || 'application/pdf',
  );
  const contentDisposition = upstream.headers.get('content-disposition');
  if (contentDisposition) {
    responseHeaders.set('Content-Disposition', contentDisposition);
  }
  responseHeaders.set('Cache-Control', 'private, no-store');

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}
