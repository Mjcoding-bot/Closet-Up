interface WorkerR2Object {
  body: ReadableStream | null;
  httpMetadata?: { contentType?: string };
  etag?: string;
}

interface WorkerR2Bucket {
  put(
    key: string,
    value: ArrayBuffer | ReadableStream | string,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string } }
  ): Promise<unknown>;
  get(key: string): Promise<WorkerR2Object | null>;
  delete(key: string): Promise<void>;
}

interface WorkerAssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  ASSETS: WorkerAssetsFetcher;
  MEDIA_BUCKET?: WorkerR2Bucket;
  SUPABASE_URL?: string;
}

const ALLOWED_MIME = new Set(['image/webp', 'image/png', 'image/jpeg']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    },
  });
}

function extensionForMime(mime: string): string {
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/png') return 'png';
  return 'jpg';
}

function sanitizeSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'anon';
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        },
      });
    }

    // Health check endpoint
    if (url.pathname === '/api/health') {
      return jsonResponse({
        ok: true,
        service: 'closet-up',
        hasR2: Boolean(env.MEDIA_BUCKET),
      });
    }

    // Upload garment image to Cloudflare R2
    if (url.pathname === '/api/media/upload' && request.method === 'POST') {
      if (!env.MEDIA_BUCKET) {
        return jsonResponse(
          { error: 'R2 storage is not enabled yet on this Worker.' },
          503
        );
      }
      try {
        const contentType = (
          request.headers.get('Content-Type') || 'image/webp'
        )
          .split(';')[0]
          .trim()
          .toLowerCase();

        if (!ALLOWED_MIME.has(contentType)) {
          return jsonResponse(
            { error: 'Unsupported image type. Use WebP, PNG, or JPEG.' },
            415
          );
        }

        const bytes = await request.arrayBuffer();
        if (bytes.byteLength === 0 || bytes.byteLength > MAX_UPLOAD_BYTES) {
          return jsonResponse(
            { error: 'Image must be between 1 byte and 5 MB.' },
            413
          );
        }

        const userSeg = sanitizeSegment(
          url.searchParams.get('userId') || 'public'
        );
        const itemSeg = sanitizeSegment(
          url.searchParams.get('itemId') || crypto.randomUUID()
        );
        const variantSeg = sanitizeSegment(
          url.searchParams.get('variant') || 'image'
        );
        const ext = extensionForMime(contentType);
        const key = `users/${userSeg}/${itemSeg}-${variantSeg}.${ext}`;

        await env.MEDIA_BUCKET.put(key, bytes, {
          httpMetadata: {
            contentType,
            cacheControl: 'public, max-age=31536000, immutable',
          },
        });

        console.log(
          JSON.stringify({
            event: 'r2_upload',
            key,
            bytes: bytes.byteLength,
            contentType,
          })
        );

        return jsonResponse({
          key,
          url: `${url.origin}/api/media/${key}`,
        });
      } catch (err) {
        console.error(
          JSON.stringify({
            event: 'r2_upload_error',
            message: err instanceof Error ? err.message : 'unknown',
          })
        );
        return jsonResponse({ error: 'Failed to store image in R2.' }, 500);
      }
    }

    // Serve garment image from Cloudflare R2 with CDN cache headers
    if (url.pathname.startsWith('/api/media/') && request.method === 'GET') {
      if (!env.MEDIA_BUCKET) {
        return jsonResponse({ error: 'R2 storage is not enabled yet.' }, 503);
      }
      const key = decodeURIComponent(url.pathname.slice('/api/media/'.length));
      if (!key || key.includes('..')) {
        return jsonResponse({ error: 'Invalid media key.' }, 400);
      }

      const object = await env.MEDIA_BUCKET.get(key);
      if (!object || !object.body) {
        return jsonResponse({ error: 'Image not found.' }, 404);
      }

      const headers = new Headers();
      headers.set(
        'Content-Type',
        object.httpMetadata?.contentType || 'image/webp'
      );
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      headers.set('Access-Control-Allow-Origin', '*');
      if (object.etag) {
        headers.set('ETag', object.etag);
      }

      return new Response(object.body, { headers });
    }

    // Delete garment image from R2
    if (url.pathname.startsWith('/api/media/') && request.method === 'DELETE') {
      if (!env.MEDIA_BUCKET) {
        return jsonResponse({ error: 'R2 storage is not enabled yet.' }, 503);
      }
      const key = decodeURIComponent(url.pathname.slice('/api/media/'.length));
      if (!key || key.includes('..')) {
        return jsonResponse({ error: 'Invalid media key.' }, 400);
      }
      await env.MEDIA_BUCKET.delete(key);
      return jsonResponse({ deleted: true, key });
    }

    // Serve Closet Up static web / PWA bundle with SPA routing
    return env.ASSETS.fetch(request);
  },
};
