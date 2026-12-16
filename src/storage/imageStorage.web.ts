const MAX_DIMENSION = 960;
const COMPRESSION_QUALITY = 0.84;

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image data.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image blob.'));
    reader.readAsDataURL(blob);
  });
}

function compressImageDataUrl(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      resolve(dataUrl);
      return;
    }

    const img = new window.Image();
    img.onload = () => {
      const { naturalWidth, naturalHeight } = img;
      if (!naturalWidth || !naturalHeight) {
        resolve(dataUrl);
        return;
      }

      const scale = Math.min(
        1,
        MAX_DIMENSION / Math.max(naturalWidth, naturalHeight)
      );
      const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
      const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

      // Prefer WebP (preserves transparency with small file size), fall back to PNG for cutouts or JPEG
      const webpUrl = canvas.toDataURL('image/webp', COMPRESSION_QUALITY);
      if (webpUrl.startsWith('data:image/webp')) {
        resolve(webpUrl);
        return;
      }

      if (dataUrl.startsWith('data:image/png')) {
        resolve(canvas.toDataURL('image/png'));
        return;
      }

      resolve(canvas.toDataURL('image/jpeg', COMPRESSION_QUALITY));
    };

    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function persistClothingImage(
  sourceUri: string,
  _itemId: string
): Promise<string> {
  if (!sourceUri) {
    return sourceUri;
  }

  // Already a persistent data URL — still compress if very large
  if (sourceUri.startsWith('data:image/')) {
    return compressImageDataUrl(sourceUri);
  }

  // Convert ephemeral blob: (or fetchable) URLs into persistent data URLs
  try {
    const response = await fetch(sourceUri);
    const blob = await response.blob();
    const rawDataUrl = await readBlobAsDataUrl(blob);
    return await compressImageDataUrl(rawDataUrl);
  } catch {
    return sourceUri;
  }
}

export async function deleteClothingImage(_imageUri: string): Promise<void> {
  // Stored inline with wardrobe records in browser storage; deleted when item is removed.
}

export async function getWardrobeStorageBytes(): Promise<number> {
  if (typeof window === 'undefined' || !window.localStorage) {
    return 0;
  }
  const raw = window.localStorage.getItem('closet_up_items_v1') ?? '';
  return raw.length * 2;
}

export function formatStorageBytes(bytes: number): string {
  if (bytes <= 0) {
    return '0 KB';
  }
  const mb = bytes / (1024 * 1024);
  if (mb < 0.1) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${mb.toFixed(1)} MB`;
}
