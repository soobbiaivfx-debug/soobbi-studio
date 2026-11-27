import { put } from '@vercel/blob';
import { handleUpload } from '@vercel/blob/client';
import { metric } from '@vercel/functions';
import { verifyAdminSession } from './_lib/store.js';

export async function POST(request) {
  const startedAt = performance.now();
  try {
    const body = await request.json();

    // Enforce admin cookie for client token generation; allow signed Vercel upload-completed callback through to handleUpload verification.
    if (body?.type !== 'blob.upload-completed' && !verifyAdminSession(request)) {
      metric('cms.media_upload_token', 1, { outcome: 'unauthorized' });
      return Response.json({ error: 'Admin authentication required' }, { status: 401 });
    }

    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => {
        if (!verifyAdminSession(request)) {
          throw new Error('Unauthorized');
        }
        return {
          allowedContentTypes: [
            'image/jpeg',
            'image/png',
            'image/webp',
            'image/gif',
            'image/avif',
            'image/svg+xml',
            'video/mp4',
            'video/quicktime',
            'video/webm',
            'video/ogg',
            'video/x-m4v',
          ],
          addRandomSuffix: true,
          maximumSizeInBytes: 500 * 1024 * 1024,
        };
      },
      onUploadCompleted: async () => {
        // Upload finalized cleanly in Vercel Blob
      },
    });

    metric('cms.media_upload_token', 1, { outcome: 'success' });
    return Response.json(jsonResponse);
  } catch (err) {
    console.error('POST /api/upload error:', err);
    metric('cms.media_upload_token', 1, { outcome: 'error' });
    return Response.json({ error: err?.message || 'Upload token error' }, { status: 400 });
  } finally {
    metric('cms.media_upload_token.duration_ms', performance.now() - startedAt);
  }
}

// Direct streaming upload fallback for smaller files (<= 4 MB)
export async function PUT(request) {
  const startedAt = performance.now();
  try {
    if (!verifyAdminSession(request)) {
      metric('cms.media_upload_direct', 1, { outcome: 'unauthorized' });
      return Response.json({ error: 'Admin authentication required' }, { status: 401 });
    }
    const url = new URL(request.url);
    const rawName = (url.searchParams.get('filename') || 'upload.bin').replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);
    const contentType = request.headers.get('content-type') || 'application/octet-stream';
    const blob = await put(`media/${rawName}`, request.body, {
      access: 'public',
      addRandomSuffix: true,
      contentType,
    });
    metric('cms.media_upload_direct', 1, { outcome: 'success' });
    return Response.json({ url: blob.url, pathname: blob.pathname });
  } catch (err) {
    console.error('PUT /api/upload error:', err);
    metric('cms.media_upload_direct', 1, { outcome: 'error' });
    return Response.json({ error: err?.message || 'Direct upload failed' }, { status: 500 });
  } finally {
    metric('cms.media_upload_direct.duration_ms', performance.now() - startedAt);
  }
}
