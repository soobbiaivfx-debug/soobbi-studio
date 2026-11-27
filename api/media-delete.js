import { del } from '@vercel/blob';
import { metric } from '@vercel/functions';
import { isManagedBlobUrl, verifyAdminSession } from './_lib/store.js';

export async function POST(request) {
  try {
    if (!verifyAdminSession(request)) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json();
    const url = String(body?.url ?? '').trim();
    if (!isManagedBlobUrl(url)) {
      return Response.json({ ok: true, skipped: true });
    }
    await del(url);
    metric('cms.media_delete', 1, { outcome: 'success' });
    return Response.json({ ok: true });
  } catch (err) {
    console.error('POST /api/media-delete error:', err);
    metric('cms.media_delete', 1, { outcome: 'error' });
    return Response.json({ error: 'Failed to delete media' }, { status: 500 });
  }
}
