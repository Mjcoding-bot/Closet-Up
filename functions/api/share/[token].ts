interface KVNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

interface PagesEnv {
  CLOSET_SHARES?: KVNamespaceLike;
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
  params: { token?: string };
}

interface StoredShareRecord {
  ownerKey: string;
  snapshot: Record<string, unknown>;
  updatedAt: string;
}

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
const MAX_PAYLOAD_BYTES = 8 * 1024 * 1024; // 8 MB safety ceiling

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function getValidatedToken(ctx: PagesContext): string | null {
  const token = ctx.params?.token?.trim() ?? '';
  return TOKEN_PATTERN.test(token) ? token : null;
}

/**
 * Public read-only endpoint: GET /api/share/:token
 * Never exposes ownerKey or private account/database details.
 */
export async function onRequestGet(ctx: PagesContext): Promise<Response> {
  const token = getValidatedToken(ctx);
  if (!token) {
    return jsonResponse({ error: 'Invalid share link.' }, 400);
  }

  const kv = ctx.env.CLOSET_SHARES;
  if (!kv) {
    return jsonResponse(
      { error: 'Public sharing storage is not configured yet.' },
      503
    );
  }

  const raw = await kv.get(`share:${token}`);
  if (!raw) {
    return jsonResponse(
      { error: 'This wardrobe is private or no longer shared.' },
      404
    );
  }

  try {
    const parsed = JSON.parse(raw) as StoredShareRecord;
    return jsonResponse({ snapshot: parsed.snapshot }, 200);
  } catch {
    return jsonResponse({ error: 'Shared wardrobe data is unavailable.' }, 404);
  }
}

/**
 * Owner-authenticated publish/update: PUT /api/share/:token
 */
export async function onRequestPut(ctx: PagesContext): Promise<Response> {
  const token = getValidatedToken(ctx);
  if (!token) {
    return jsonResponse({ error: 'Invalid share token.' }, 400);
  }

  const ownerKey = ctx.request.headers.get('X-Owner-Key')?.trim() ?? '';
  if (!TOKEN_PATTERN.test(ownerKey)) {
    return jsonResponse({ error: 'Unauthorized.' }, 401);
  }

  const kv = ctx.env.CLOSET_SHARES;
  if (!kv) {
    return jsonResponse(
      { error: 'Public sharing storage is not configured yet.' },
      503
    );
  }

  const text = await ctx.request.text();
  if (text.length > MAX_PAYLOAD_BYTES) {
    return jsonResponse({ error: 'Shared wardrobe exceeds size limit.' }, 413);
  }

  let body: { snapshot?: Record<string, unknown> };
  try {
    body = JSON.parse(text) as { snapshot?: Record<string, unknown> };
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
  }

  if (!body.snapshot || typeof body.snapshot !== 'object') {
    return jsonResponse({ error: 'Missing wardrobe snapshot.' }, 400);
  }

  const key = `share:${token}`;
  const existingRaw = await kv.get(key);
  if (existingRaw) {
    try {
      const existing = JSON.parse(existingRaw) as StoredShareRecord;
      if (!timingSafeEqual(existing.ownerKey, ownerKey)) {
        return jsonResponse({ error: 'Forbidden.' }, 403);
      }
    } catch {
      return jsonResponse({ error: 'Forbidden.' }, 403);
    }
  }

  const record: StoredShareRecord = {
    ownerKey,
    snapshot: body.snapshot,
    updatedAt: new Date().toISOString(),
  };

  await kv.put(key, JSON.stringify(record));
  return jsonResponse({ ok: true, updatedAt: record.updatedAt }, 200);
}

/**
 * Owner-authenticated revoke/disable: DELETE /api/share/:token
 */
export async function onRequestDelete(ctx: PagesContext): Promise<Response> {
  const token = getValidatedToken(ctx);
  if (!token) {
    return jsonResponse({ error: 'Invalid share token.' }, 400);
  }

  const ownerKey = ctx.request.headers.get('X-Owner-Key')?.trim() ?? '';
  if (!TOKEN_PATTERN.test(ownerKey)) {
    return jsonResponse({ error: 'Unauthorized.' }, 401);
  }

  const kv = ctx.env.CLOSET_SHARES;
  if (!kv) {
    return jsonResponse({ ok: true }, 200);
  }

  const key = `share:${token}`;
  const existingRaw = await kv.get(key);
  if (existingRaw) {
    try {
      const existing = JSON.parse(existingRaw) as StoredShareRecord;
      if (!timingSafeEqual(existing.ownerKey, ownerKey)) {
        return jsonResponse({ error: 'Forbidden.' }, 403);
      }
    } catch {
      return jsonResponse({ error: 'Forbidden.' }, 403);
    }
    await kv.delete(key);
  }

  return jsonResponse({ ok: true }, 200);
}
