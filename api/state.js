import { metric } from '@vercel/functions';
import {
  isBlobConfigured,
  readPublicState,
  writePublicState,
  readVaultState,
  verifyAdminSession,
} from './_lib/store.js';

export async function GET(request) {
  const startedAt = performance.now();
  try {
    const pub = await readPublicState();
    const isAdmin = verifyAdminSession(request);
    let messagesCount = 0;
    if (isAdmin && isBlobConfigured()) {
      const vault = await readVaultState();
      messagesCount = vault.messages.length;
    }
    metric('cms.state_read', 1, { outcome: 'success' });
    return Response.json(
      {
        works: pub.works,
        about: pub.about,
        notes: pub.notes,
        updatedAt: pub.updatedAt,
        cloudEnabled: isBlobConfigured(),
        isAdmin,
        messagesCount,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('GET /api/state error:', err);
    metric('cms.state_read', 1, { outcome: 'error' });
    return Response.json({ error: 'Failed to load portfolio state' }, { status: 500 });
  } finally {
    metric('cms.state_read.duration_ms', performance.now() - startedAt);
  }
}

export async function PUT(request) {
  const startedAt = performance.now();
  try {
    if (!verifyAdminSession(request)) {
      metric('cms.state_write', 1, { outcome: 'unauthorized' });
      return Response.json({ error: 'Admin authentication required' }, { status: 401 });
    }
    const body = await request.json();
    const next = await writePublicState({
      works: body?.works,
      about: body?.about,
      notes: body?.notes,
    });
    metric('cms.state_write', 1, { outcome: 'success' });
    return Response.json(
      { ok: true, works: next.works, about: next.about, notes: next.notes, updatedAt: next.updatedAt },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('PUT /api/state error:', err);
    metric('cms.state_write', 1, { outcome: 'error' });
    return Response.json({ error: err?.message || 'Failed to save portfolio state' }, { status: 500 });
  } finally {
    metric('cms.state_write.duration_ms', performance.now() - startedAt);
  }
}
