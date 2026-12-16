import {
  CabinetSection,
  ClothingCategory,
  defaultCabinetSectionForCategory,
} from '@/types/wardrobe';

export interface DetectedGarmentPlacement {
  category: ClothingCategory;
  cabinetSection: CabinetSection;
}

const BOTTOMS_PATTERN =
  /\b(pants?|jeans?|trousers?|sweatpants?|joggers?|shorts?|skirts?|leggings?|chinos?|cargos?|slacks?|culottes?|bottoms?|denim)\b/i;

const OUTERWEAR_PATTERN =
  /\b(jackets?|blazers?|coats?|trench|parkas?|bombers?|cardigans?|vests?|overshirts?|shackets?|windbreakers?|puffers?)\b/i;

const TOPS_PATTERN =
  /\b(shirts?|tees?|t-?shirts?|blouses?|tops?|polos?|hoodies?|sweatshirts?|pullovers?|sweaters?|knits?|henleys?|tanks?|camisoles?|jerseys?|longsleeves?)\b/i;

const DRESS_PATTERN = /\b(dress|dresses|gowns?|jumpsuits?|rompers?)\b/i;

const SHOES_PATTERN =
  /\b(shoes?|sneakers?|loafers?|boots?|heels?|sandals?|flats?|mules?|slippers?|trainers?|kicks|slides?|clogs?)\b/i;

const BAGS_PATTERN =
  /\b(bags?|totes?|purses?|handbags?|backpacks?|clutches?|crossbody|satchels?|pouches?)\b/i;

const ACCESSORIES_PATTERN =
  /\b(belts?|hats?|caps?|beanies?|scarf|scarves|glasses|sunglasses|watches?|necklaces?|rings?|earrings?|bracelets?|gloves?|ties?)\b/i;

export function detectGarmentFromName(
  name: string
): DetectedGarmentPlacement | null {
  const trimmed = name.trim();
  if (trimmed.length < 3) return null;

  if (BOTTOMS_PATTERN.test(trimmed)) {
    return { category: 'Bottoms', cabinetSection: 'shelves' };
  }
  if (OUTERWEAR_PATTERN.test(trimmed)) {
    return { category: 'Outerwear', cabinetSection: 'hanging' };
  }
  if (DRESS_PATTERN.test(trimmed)) {
    return { category: 'Dresses', cabinetSection: 'hanging' };
  }
  if (TOPS_PATTERN.test(trimmed)) {
    return { category: 'Tops', cabinetSection: 'hanging' };
  }
  if (SHOES_PATTERN.test(trimmed)) {
    return { category: 'Shoes', cabinetSection: 'shoes' };
  }
  if (BAGS_PATTERN.test(trimmed)) {
    return { category: 'Bags', cabinetSection: 'drawer' };
  }
  if (ACCESSORIES_PATTERN.test(trimmed)) {
    return { category: 'Accessories', cabinetSection: 'drawer' };
  }

  return null;
}

function loadImage(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    if (!uri.startsWith('data:') && !uri.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = uri;
  });
}

/**
 * Analyzes a transparent garment cutout silhouette on canvas to automatically
 * distinguish Pants/Bottoms (tall silhouette with center leg gap) from
 * Shirts/Tops (wider upper shoulders/sleeves with solid center torso) and
 * Pairs of Shoes (full-height center gap between left & right shoe).
 */
export async function detectGarmentFromCutout(
  cutoutUri: string
): Promise<DetectedGarmentPlacement | null> {
  if (
    !cutoutUri ||
    typeof window === 'undefined' ||
    typeof document === 'undefined'
  ) {
    return null;
  }

  try {
    const img = await loadImage(cutoutUri);
    const nw = img.naturalWidth || img.width;
    const nh = img.naturalHeight || img.height;
    if (!nw || !nh) return null;

    const maxDim = 180;
    const scale = Math.min(1, maxDim / Math.max(nw, nh));
    const w = Math.max(1, Math.round(nw * scale));
    const h = Math.max(1, Math.round(nh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);

    const data = ctx.getImageData(0, 0, w, h).data;

    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    let opaqueCount = 0;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 60) {
          opaqueCount++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    if (opaqueCount < 80 || bw < 16 || bh < 16) return null;

    const aspectRatio = bw / bh;
    const cx = minX + bw * 0.5;

    const rowHasCenterGap = (y: number): boolean => {
      let hasLeft = false;
      let hasRight = false;
      let centerOpaque = 0;
      let centerTotal = 0;

      const leftEnd = Math.floor(cx - bw * 0.08);
      const rightStart = Math.ceil(cx + bw * 0.08);
      const centerStart = Math.floor(cx - bw * 0.045);
      const centerEnd = Math.ceil(cx + bw * 0.045);

      for (let x = minX; x <= maxX; x++) {
        const isOpaque = data[(y * w + x) * 4 + 3] > 60;
        if (x < leftEnd && isOpaque) hasLeft = true;
        if (x > rightStart && isOpaque) hasRight = true;
        if (x >= centerStart && x <= centerEnd) {
          centerTotal++;
          if (isOpaque) centerOpaque++;
        }
      }

      return (
        hasLeft &&
        hasRight &&
        centerTotal > 0 &&
        centerOpaque / centerTotal < 0.25
      );
    };

    const measureSpanWidth = (yStartFrac: number, yEndFrac: number): number => {
      const y0 = minY + Math.floor(bh * yStartFrac);
      const y1 = minY + Math.floor(bh * yEndFrac);
      let sum = 0;
      let rows = 0;
      for (let y = y0; y <= y1; y++) {
        let rMin = maxX;
        let rMax = minX;
        let found = false;
        for (let x = minX; x <= maxX; x++) {
          if (data[(y * w + x) * 4 + 3] > 60) {
            if (!found) {
              rMin = x;
              found = true;
            }
            rMax = x;
          }
        }
        if (found) {
          sum += (rMax - rMin + 1) / bw;
          rows++;
        }
      }
      return rows > 0 ? sum / rows : 0;
    };

    // Check center gap in upper half (pair of shoes) vs lower half (two pant legs)
    let upperGapRows = 0;
    let upperRows = 0;
    const uy0 = minY + Math.floor(bh * 0.18);
    const uy1 = minY + Math.floor(bh * 0.48);
    for (let y = uy0; y <= uy1; y++) {
      upperRows++;
      if (rowHasCenterGap(y)) upperGapRows++;
    }

    let lowerGapRows = 0;
    let lowerRows = 0;
    const ly0 = minY + Math.floor(bh * 0.56);
    const ly1 = minY + Math.floor(bh * 0.92);
    for (let y = ly0; y <= ly1; y++) {
      lowerRows++;
      if (rowHasCenterGap(y)) lowerGapRows++;
    }

    const upperGapRatio = upperRows > 0 ? upperGapRows / upperRows : 0;
    const lowerGapRatio = lowerRows > 0 ? lowerGapRows / lowerRows : 0;

    // 1. Pair of shoes side-by-side (full-height split down the center)
    if (upperGapRatio >= 0.42 && lowerGapRatio >= 0.42) {
      return { category: 'Shoes', cabinetSection: 'shoes' };
    }

    // 2. Pants / Trousers / Jeans / Shorts (solid waist at top + two distinct legs in lower half)
    if (lowerGapRatio >= 0.32 && upperGapRatio < 0.25 && aspectRatio <= 0.92) {
      return { category: 'Bottoms', cabinetSection: 'shelves' };
    }

    // 3. Shirts / Tees / Hoodies / Jackets (wider shoulders/sleeves + solid center torso)
    const upperWidth = measureSpanWidth(0.22, 0.46);
    const lowerWidth = measureSpanWidth(0.62, 0.88);
    if (
      (upperWidth > lowerWidth * 1.1 && lowerGapRatio < 0.2) ||
      (aspectRatio >= 0.78 && lowerGapRatio < 0.2)
    ) {
      return { category: 'Tops', cabinetSection: 'hanging' };
    }

    return null;
  } catch {
    return null;
  }
}

export function getRailForCategory(category: ClothingCategory): CabinetSection {
  return defaultCabinetSectionForCategory(category);
}
