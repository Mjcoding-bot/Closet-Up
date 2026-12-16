export interface DetectedColor {
  name: string;
  hex: string;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHsl({ r, g, b }: RGB): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;

  if (d === 0) {
    return { h: 0, s: 0, l: l * 100 };
  }

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }

  return { h: h * 60, s: s * 100, l: l * 100 };
}

function colorDistance(a: RGB, b: RGB): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function classifyFashionColor(rgb: RGB): string {
  const { h, s, l } = rgbToHsl(rgb);

  // Very dark tones (Black / Charcoal / Deep Navy)
  if (l < 13) {
    if (s > 28 && h >= 200 && h <= 255) return 'Navy Blue';
    return 'Black';
  }
  if (l < 24 && s < 16) {
    return 'Charcoal';
  }

  // Low saturation / neutrals
  if (s < 12) {
    if (l < 35) return 'Charcoal';
    if (l < 56) return 'Slate Grey';
    if (l < 76) return 'Heather Grey';
    if (l < 91) {
      // Subtle warm tint vs cool white
      return rgb.r - rgb.b >= 5 ? 'Warm Ivory' : 'Off-White';
    }
    return 'White';
  }

  // Very light tints
  if (l > 88) {
    if (h >= 25 && h <= 60) return 'Warm Ivory';
    if (h >= 320 || h < 20) return 'Blush Pink';
    if (h >= 190 && h <= 245) return 'Ice Blue';
    return 'White';
  }

  // Warm browns, beiges, creams & oatmeal (hue 18..52)
  if (h >= 18 && h <= 52) {
    if (l < 28) return 'Espresso';
    if (l < 44 && s >= 25) return h < 30 ? 'Rust' : 'Chocolate Brown';
    if (l < 58 && s < 35) return 'Taupe';
    if (l < 64) return s >= 35 ? 'Camel' : 'Warm Taupe';
    if (l < 78) return s >= 28 ? 'Tan' : 'Oatmeal';
    return 'Cream';
  }

  // Reds & pinks
  if (h < 18 || h >= 340) {
    if (l < 30) return 'Burgundy';
    if (l > 68) return 'Blush Pink';
    if (h >= 10 && h < 18 && l < 55) return 'Terracotta';
    return s > 45 ? 'Crimson' : 'Rose';
  }

  // Yellows & golds
  if (h > 52 && h < 72) {
    if (l < 42) return 'Muted Olive';
    if (l < 65) return s > 40 ? 'Mustard' : 'Sand';
    return 'Butter Yellow';
  }

  // Greens & olives
  if (h >= 72 && h < 165) {
    if (l < 26) return 'Forest Green';
    if (h < 105 && s < 40) return 'Muted Olive';
    if (l > 58 && s < 35) return 'Sage';
    return 'Emerald';
  }

  // Teals & cyans
  if (h >= 165 && h < 198) {
    return l < 35 ? 'Deep Teal' : 'Teal';
  }

  // Blues & navys
  if (h >= 198 && h < 258) {
    if (l < 28) return 'Navy Blue';
    if (l > 66) return 'Sky Blue';
    if (s < 32) return 'Slate Blue';
    return l < 48 ? 'Denim Blue' : 'Cobalt Blue';
  }

  // Purples & plums
  if (h >= 258 && h < 310) {
    if (l < 32) return 'Eggplant';
    if (l > 66) return 'Lavender';
    return 'Plum';
  }

  // Magentas / berries
  if (l < 35) return 'Berry';
  return l > 66 ? 'Dusty Pink' : 'Mauve';
}

function findDominantCluster(pixels: RGB[]): RGB | null {
  if (pixels.length === 0) return null;

  const buckets = new Map<
    string,
    { count: number; rSum: number; gSum: number; bSum: number }
  >();

  const step = 24;
  for (const px of pixels) {
    const kr = Math.round(px.r / step) * step;
    const kg = Math.round(px.g / step) * step;
    const kb = Math.round(px.b / step) * step;
    const key = `${kr},${kg},${kb}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
      existing.rSum += px.r;
      existing.gSum += px.g;
      existing.bSum += px.b;
    } else {
      buckets.set(key, { count: 1, rSum: px.r, gSum: px.g, bSum: px.b });
    }
  }

  let best: { count: number; rSum: number; gSum: number; bSum: number } | null =
    null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.count > best.count) {
      best = bucket;
    }
  }

  if (!best) return null;
  return {
    r: best.rSum / best.count,
    g: best.gSum / best.count,
    b: best.bSum / best.count,
  };
}

export async function detectDominantGarmentColor(
  imageUri: string
): Promise<DetectedColor | null> {
  if (
    !imageUri ||
    typeof document === 'undefined' ||
    typeof window === 'undefined'
  ) {
    return null;
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(null);
          return;
        }

        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // 1. Inspect outer border to estimate studio/solid background color
        const borderPixels: RGB[] = [];
        let borderTotal = 0;
        let borderTransparent = 0;

        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const isBorder = x < 3 || x >= size - 3 || y < 3 || y >= size - 3;
            if (!isBorder) continue;
            borderTotal += 1;
            const idx = (y * size + x) * 4;
            if (data[idx + 3] < 128) {
              borderTransparent += 1;
            } else {
              borderPixels.push({
                r: data[idx],
                g: data[idx + 1],
                b: data[idx + 2],
              });
            }
          }
        }

        const hasTransparentBg = borderTransparent / Math.max(1, borderTotal) > 0.4;
        const bgColor = !hasTransparentBg
          ? findDominantCluster(borderPixels)
          : null;

        // 2. Sample center garment region (18%..82%) excluding background
        const start = Math.floor(size * 0.18);
        const end = Math.ceil(size * 0.82);
        const foregroundPixels: RGB[] = [];
        const allCenterPixels: RGB[] = [];

        for (let y = start; y < end; y++) {
          for (let x = start; x < end; x++) {
            const idx = (y * size + x) * 4;
            if (data[idx + 3] < 128) continue;
            const px: RGB = {
              r: data[idx],
              g: data[idx + 1],
              b: data[idx + 2],
            };
            allCenterPixels.push(px);
            if (!bgColor || colorDistance(px, bgColor) >= 28) {
              foregroundPixels.push(px);
            }
          }
        }

        // If the garment matches the background (e.g., white shirt on white bg),
        // fall back to all opaque center pixels.
        const samplePool =
          foregroundPixels.length >= allCenterPixels.length * 0.12
            ? foregroundPixels
            : allCenterPixels;

        const dominant = findDominantCluster(samplePool);
        if (!dominant) {
          resolve(null);
          return;
        }

        resolve({
          name: classifyFashionColor(dominant),
          hex: rgbToHex(dominant),
        });
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => resolve(null);
    img.src = imageUri;
  });
}
