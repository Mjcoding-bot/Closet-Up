import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

const WARDROBE_DIR_NAME = 'wardrobe-images';

function getWardrobeDirectory(): Directory {
  return new Directory(Paths.document, WARDROBE_DIR_NAME);
}

function ensureWardrobeDirectory(): Directory {
  const dir = getWardrobeDirectory();
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function extractExtension(uri: string): string {
  const cleanUri = uri.split('?')[0] ?? uri;
  const match = cleanUri.match(/\.([a-zA-Z0-9]+)$/);
  const ext = match?.[1]?.toLowerCase();
  if (ext && ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(ext)) {
    return ext === 'jpeg' ? 'jpg' : ext;
  }
  return 'jpg';
}

/**
 * Copies a temporary camera or gallery image into app-managed persistent storage.
 * On web, returns the original URI directly.
 */
export async function persistClothingImage(
  sourceUri: string,
  itemId: string
): Promise<string> {
  if (Platform.OS === 'web') {
    return sourceUri;
  }

  try {
    const dir = ensureWardrobeDirectory();
    const ext = extractExtension(sourceUri);
    const destination = new File(dir, `${itemId}.${ext}`);
    const source = new File(sourceUri);

    if (destination.exists) {
      destination.delete();
    }

    source.copy(destination);
    return destination.uri;
  } catch {
    // If the URI is already managed or cannot be copied, preserve the original URI.
    return sourceUri;
  }
}

/**
 * Deletes an app-managed clothing image file if it exists.
 */
export async function deleteClothingImage(imageUri: string): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  try {
    const dir = getWardrobeDirectory();
    if (!imageUri.startsWith(dir.uri)) {
      return;
    }
    const file = new File(imageUri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore cleanup errors for missing files.
  }
}

/**
 * Computes total bytes stored in the app-managed wardrobe image directory.
 */
export async function getWardrobeStorageBytes(): Promise<number> {
  if (Platform.OS === 'web') {
    return 0;
  }

  try {
    const dir = getWardrobeDirectory();
    if (!dir.exists) {
      return 0;
    }
    const entries = dir.list();
    let total = 0;
    for (const entry of entries) {
      if (entry instanceof File && typeof entry.size === 'number') {
        total += entry.size;
      }
    }
    return total;
  } catch {
    return 0;
  }
}

export function formatStorageBytes(bytes: number): string {
  if (bytes <= 0) {
    return '0 MB';
  }
  const mb = bytes / (1024 * 1024);
  if (mb < 0.1) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${mb.toFixed(1)} MB`;
}
