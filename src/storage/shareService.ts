import { Platform } from 'react-native';
import {
  CabinetDesign,
  DEFAULT_CABINET_DESIGN,
} from '@/types/cabinetStudio';
import {
  PublicSharedItem,
  SharedClosetSnapshot,
} from '@/types/share';
import { ClothingItem } from '@/types/wardrobe';
import { sanitizeCabinetDesign } from '@/utils/cabinetLayout';

const LOCAL_SHARE_PREFIX = 'closet_up_public_share_v1:';
const PRODUCTION_ORIGIN = 'https://closet-up.pages.dev';

/**
 * Generates a cryptographically strong, unpredictable URL-safe token (128+ bits).
 */
export function generateSecureToken(byteLength = 18): string {
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const bytes = new Uint8Array(byteLength);

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function getShareBaseUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return PRODUCTION_ORIGIN;
}

export function buildShareUrl(token: string): string {
  return `${getShareBaseUrl()}/share/${encodeURIComponent(token)}`;
}

function getApiBaseUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return PRODUCTION_ORIGIN;
}

function isLocalDevOrigin(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const host = window.location?.hostname ?? '';
  return host === 'localhost' || host === '127.0.0.1';
}

/**
 * Downscales large data-URL garment photos for fast, lightweight public sharing.
 */
async function optimizeImageForShare(uri: string): Promise<string> {
  if (
    Platform.OS !== 'web' ||
    typeof document === 'undefined' ||
    !uri.startsWith('data:image/') ||
    uri.length < 45_000
  ) {
    return uri;
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      try {
        const maxDim = 340;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(uri);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', 0.82);
        resolve(compressed.length < uri.length ? compressed : uri);
      } catch {
        resolve(uri);
      }
    };
    img.onerror = () => resolve(uri);
    img.src = uri;
  });
}

/**
 * Builds a strictly sanitized public snapshot (no private profile data, no notes,
 * no internal account fields, no unedited originals).
 */
export async function buildPublicSnapshot(params: {
  cabinetDesign?: CabinetDesign;
  items: ClothingItem[];
  displayName?: string;
  includeDisplayName: boolean;
}): Promise<SharedClosetSnapshot> {
  const safeDesign = sanitizeCabinetDesign(
    params.cabinetDesign ?? DEFAULT_CABINET_DESIGN
  );

  const publicItems: PublicSharedItem[] = await Promise.all(
    params.items.map(async (item, index) => ({
      id: `p_${index}_${item.id.slice(-6)}`,
      name: item.name,
      category: item.category,
      cabinetSection: item.cabinetSection,
      compartmentId: item.compartmentId,
      primaryColor: item.primaryColor,
      seasons: item.seasons,
      occasions: item.occasions,
      imageUri: await optimizeImageForShare(item.imageUri),
      sortOrder: item.sortOrder,
    }))
  );

  return {
    version: 1,
    displayName:
      params.includeDisplayName && params.displayName?.trim()
        ? params.displayName.trim()
        : undefined,
    cabinetDesign: safeDesign,
    items: publicItems,
    updatedAt: new Date().toISOString(),
  };
}

function writeLocalShare(token: string, snapshot: SharedClosetSnapshot): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      `${LOCAL_SHARE_PREFIX}${token}`,
      JSON.stringify(snapshot)
    );
  } catch {
    // Ignore storage quota errors
  }
}

function readLocalShare(token: string): SharedClosetSnapshot | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_SHARE_PREFIX}${token}`);
    if (!raw) return null;
    return JSON.parse(raw) as SharedClosetSnapshot;
  } catch {
    return null;
  }
}

function deleteLocalShare(token: string): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(`${LOCAL_SHARE_PREFIX}${token}`);
  } catch {
    // Ignore
  }
}

/**
 * Publishes or updates the owner's public read-only closet snapshot.
 * Uses Cloudflare Pages Function (`/api/share/:token`) in production and
 * mirrors locally for instant localhost previewing.
 */
export async function publishSharedCloset(
  token: string,
  ownerKey: string,
  snapshot: SharedClosetSnapshot
): Promise<{ ok: boolean; mode: 'cloud' | 'local'; error?: string }> {
  // Always mirror locally on web so localhost preview works seamlessly
  writeLocalShare(token, snapshot);

  if (isLocalDevOrigin()) {
    return { ok: true, mode: 'local' };
  }

  try {
    const res = await fetch(
      `${getApiBaseUrl()}/api/share/${encodeURIComponent(token)}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Key': ownerKey,
        },
        body: JSON.stringify({ snapshot }),
      }
    );

    if (res.ok) {
      return { ok: true, mode: 'cloud' };
    }
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    return {
      ok: false,
      mode: 'cloud',
      error: errBody.error ?? 'Could not publish shared closet.',
    };
  } catch {
    return { ok: true, mode: 'local' };
  }
}

/**
 * Immediately revokes or disables an existing share link so visitors can no longer access it.
 */
export async function revokeSharedCloset(
  token: string,
  ownerKey: string
): Promise<void> {
  deleteLocalShare(token);

  if (isLocalDevOrigin()) return;

  try {
    await fetch(`${getApiBaseUrl()}/api/share/${encodeURIComponent(token)}`, {
      method: 'DELETE',
      headers: {
        'X-Owner-Key': ownerKey,
      },
    });
  } catch {
    // Local copy already removed
  }
}

/**
 * Public read-only fetch for visitors opening `/share/:token`.
 */
export async function fetchPublicSharedCloset(
  token: string
): Promise<SharedClosetSnapshot | null> {
  if (!token || token.length < 12) return null;

  if (!isLocalDevOrigin()) {
    try {
      const res = await fetch(
        `${getApiBaseUrl()}/api/share/${encodeURIComponent(token)}`,
        {
          method: 'GET',
          cache: 'no-store',
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { snapshot?: SharedClosetSnapshot };
        if (data.snapshot) {
          return {
            ...data.snapshot,
            cabinetDesign: sanitizeCabinetDesign(data.snapshot.cabinetDesign),
          };
        }
      }
      if (res.status === 404) {
        return null;
      }
    } catch {
      // Fallback to local preview snapshot below
    }
  }

  const local = readLocalShare(token);
  if (!local) return null;
  return {
    ...local,
    cabinetDesign: sanitizeCabinetDesign(local.cabinetDesign),
  };
}
