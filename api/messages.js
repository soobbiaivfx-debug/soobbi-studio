import { metric } from '@vercel/functions';
import { readVaultState, verifyAdminSession, writeVaultState } from './_lib/store.js';

export async function GET(request) {
  try {
    if (!verifyAdminSession(request)) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const vault = await readVaultState();
    return Response.json({ messages: vault.messages }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('GET /api/messages error:', err);
    return Response.json({ error: 'Failed to fetch messages' }, { status: 500 });
  }
}

export async function POST(request) {
  const startedAt = performance.now();
  try {
    const body = await request.json();
    const name = String(body?.name ?? '').trim().slice(0, 120);
    const email = String(body?.email ?? '').trim().slice(0, 180);
    const subject = String(body?.subject ?? '프로젝트 협업 문의').trim().slice(0, 200);
    const messageBody = String(body?.body ?? '').trim().slice(0, 4000);

    if (!name || !email || !messageBody) {
      return Response.json({ error: 'Required fields missing' }, { status: 400 });
    }

    const msg = {
      id: 'msg-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      name,
      email,
      subject: subject || '프로젝트 협업 문의',
      body: messageBody,
      date: new Date().toLocaleDateString('ko-KR'),
    };

    const vault = await readVaultState();
    const nextMessages = [msg, ...vault.messages];
    await writeVaultState({ messages: nextMessages });
    metric('cms.contact_message', 1, { outcome: 'success' });
    return Response.json({ ok: true, message: msg }, { status: 201 });
  } catch (err) {
    console.error('POST /api/messages error:', err);
    metric('cms.contact_message', 1, { outcome: 'error' });
    return Response.json({ error: 'Failed to submit message' }, { status: 500 });
  } finally {
    metric('cms.contact_message.duration_ms', performance.now() - startedAt);
  }
}

export async function DELETE(request) {
  try {
    if (!verifyAdminSession(request)) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const url = new URL(request.url);
    const id = url.searchParams.get('id') || '';
    if (!id) {
      return Response.json({ error: 'Missing message id' }, { status: 400 });
    }
    const vault = await readVaultState();
    const nextMessages = vault.messages.filter((m) => m.id !== id);
    await writeVaultState({ messages: nextMessages });
    return Response.json({ ok: true, messages: nextMessages });
  } catch (err) {
    console.error('DELETE /api/messages error:', err);
    return Response.json({ error: 'Failed to delete message' }, { status: 500 });
  }
}
