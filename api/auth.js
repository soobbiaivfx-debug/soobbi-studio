import { metric } from '@vercel/functions';
import {
  clearSessionCookie,
  createSessionCookie,
  getExpectedDefaultHash,
  hashPassword,
  readVaultState,
  safeEqualHex,
  verifyAdminSession,
  writeVaultState,
} from './_lib/store.js';

export async function GET(request) {
  return Response.json(
    { authenticated: verifyAdminSession(request) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request) {
  const startedAt = performance.now();
  try {
    const body = await request.json();
    const password = String(body?.password ?? '');
    if (!password) {
      metric('cms.admin_login', 1, { outcome: 'invalid' });
      return Response.json({ ok: false, error: 'Password required' }, { status: 400 });
    }

    const vault = await readVaultState();
    const expectedHash = vault.adminHash || getExpectedDefaultHash();
    const candidateHash = hashPassword(password);

    if (!safeEqualHex(candidateHash, expectedHash)) {
      metric('cms.admin_login', 1, { outcome: 'rejected' });
      return Response.json({ ok: false, error: 'Invalid password' }, { status: 401 });
    }

    metric('cms.admin_login', 1, { outcome: 'success' });
    return Response.json(
      { ok: true },
      {
        headers: {
          'Set-Cookie': createSessionCookie(),
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (err) {
    console.error('POST /api/auth error:', err);
    metric('cms.admin_login', 1, { outcome: 'error' });
    return Response.json({ ok: false, error: 'Authentication failed' }, { status: 500 });
  } finally {
    metric('cms.admin_login.duration_ms', performance.now() - startedAt);
  }
}

export async function PATCH(request) {
  try {
    if (!verifyAdminSession(request)) {
      return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json();
    const newPassword = String(body?.newPassword ?? '').trim();
    if (newPassword.length < 4) {
      return Response.json({ ok: false, error: 'Password must be at least 4 characters' }, { status: 400 });
    }
    await writeVaultState({ adminHash: hashPassword(newPassword) });
    metric('cms.admin_password_change', 1, { outcome: 'success' });
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('PATCH /api/auth error:', err);
    metric('cms.admin_password_change', 1, { outcome: 'error' });
    return Response.json({ ok: false, error: 'Failed to update password' }, { status: 500 });
  }
}

export async function DELETE() {
  return Response.json(
    { ok: true },
    {
      headers: {
        'Set-Cookie': clearSessionCookie(),
        'Cache-Control': 'no-store',
      },
    }
  );
}
