interface PagesContext {
  request: Request;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  // Block private IPv4 ranges
  if (
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host)
  ) {
    return true;
  }
  return false;
}

/**
 * Lightweight CORS-enabled image proxy so pasted garment URLs can be
 * processed cleanly in HTML5 canvas for background removal & color detection.
 */
export async function onRequestGet(ctx: PagesContext): Promise<Response> {
  const reqUrl = new URL(ctx.request.url);
  const rawTarget = reqUrl.searchParams.get('url')?.trim() ?? '';

  let target: URL;
  try {
    target = new URL(rawTarget);
  } catch {
    return new Response('Invalid image URL', { status: 400 });
  }

  if (target.protocol !== 'https:' && target.protocol !== 'http:') {
    return new Response('Unsupported protocol', { status: 400 });
  }
  if (isBlockedHost(target.hostname)) {
    return new Response('Blocked host', { status: 403 });
  }

  try {
    const upstream = await fetch(target.toString(), {
      headers: {
        Accept: 'image/avif,image/webp,image/png,image/jpeg,image/*,*/*;q=0.8',
        'User-Agent': 'ClosetUpImageProcessor/1.0',
      },
      redirect: 'follow',
    });

    if (!upstream.ok) {
      return new Response('Could not fetch upstream image', { status: 502 });
    }

    const contentType = upstream.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().startsWith('image/')) {
      return new Response('URL did not return an image', { status: 415 });
    }

    const contentLength = Number(upstream.headers.get('content-length') ?? '0');
    if (contentLength > MAX_IMAGE_BYTES) {
      return new Response('Image too large', { status: 413 });
    }

    const buffer = await upstream.arrayBuffer();
    if (buffer.byteLength > MAX_IMAGE_BYTES) {
      return new Response('Image too large', { status: 413 });
    }

    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Image fetch failed', { status: 502 });
  }
}
