export type DrapeSlot =
  | 'top'
  | 'hoodie'
  | 'outerwear'
  | 'dress'
  | 'bottom'
  | 'shoes'
  | 'accessory';

export interface DrapeOptions {
  /** True when innerwear is worn underneath outerwear (tucks protruding flat-lay sleeves) */
  isUnderOuterwear?: boolean;
  /** Preserves open-front / V-neck openings and adds subtle inner-lapel edge shading */
  preserveInnerOpening?: boolean;
  /** Editorial ghost-mannequin center split ('left' | 'right' | 'none') */
  splitClip?: 'none' | 'left' | 'right';
}

const drapeCache = new Map<string, string>();

function makeCacheKey(
  uri: string,
  slot: DrapeSlot,
  options?: DrapeOptions
): string {
  const head = uri.slice(0, 64);
  const tail = uri.slice(-32);
  const flags = `${options?.isUnderOuterwear ? 'u' : ''}${options?.preserveInnerOpening ? 'o' : ''}:${options?.splitClip ?? 'none'}`;
  return `gm3:${slot}:${flags}:${uri.length}:${head}:${tail}`;
}

/**
 * Removes residual soft light-grey/white studio drop-shadow halos around
 * medium/dark garment cutouts (e.g. black jeans, navy tees) without touching
 * genuinely white or cream garments.
 */
function defringeLightEdgeHalo(
  data: Uint8ClampedArray,
  w: number,
  h: number
): void {
  const total = w * h;
  let interiorLumaSum = 0;
  let interiorCount = 0;

  // Estimate core garment luminance from interior opaque pixels
  for (let y = 10; y < h - 10; y += 2) {
    for (let x = 10; x < w - 10; x += 2) {
      const p = (y * w + x) * 4;
      if (data[p + 3] > 235) {
        const luma = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
        interiorLumaSum += luma;
        interiorCount += 1;
      }
    }
  }

  if (interiorCount < 40) return;
  const meanInteriorLuma = interiorLumaSum / interiorCount;
  // Never touch genuinely white/cream garments or white sneakers
  if (meanInteriorLuma >= 178) return;

  // Iterative erosion of very bright, low-saturation halo pixels touching transparency (up to 10px)
  const MAX_HALO_PASSES = 10;
  const toClear = new Uint8Array(total);

  for (let pass = 0; pass < MAX_HALO_PASSES; pass++) {
    let clearedAny = false;
    toClear.fill(0);

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const p = idx * 4;
        if (data[p + 3] < 8) continue;

        // Only inspect pixels directly bordering transparent space
        const touchesBg =
          data[(idx - 1) * 4 + 3] < 40 ||
          data[(idx + 1) * 4 + 3] < 40 ||
          data[(idx - w) * 4 + 3] < 40 ||
          data[(idx + w) * 4 + 3] < 40;
        if (!touchesBg) continue;

        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);

        // Pale neutral studio shadow / white halo bordering a darker garment
        if (luma >= 218 && sat <= 18) {
          toClear[idx] = 1;
          clearedAny = true;
        }
      }
    }

    if (!clearedAny) break;
    for (let i = 0; i < total; i++) {
      if (toClear[i]) {
        data[i * 4 + 3] = 0;
      }
    }
  }
}

function loadImageElement(uri: string): Promise<HTMLImageElement> {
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
 * Bilinear sample from an RGBA Uint8ClampedArray.
 */
function sampleBilinear(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  sx: number,
  sy: number,
  out: [number, number, number, number]
): void {
  if (sx < 0 || sy < 0 || sx >= w - 1 || sy >= h - 1) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    out[3] = 0;
    return;
  }
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const fx = sx - x0;
  const fy = sy - y0;

  const i00 = (y0 * w + x0) * 4;
  const i10 = i00 + 4;
  const i01 = i00 + w * 4;
  const i11 = i01 + 4;

  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  const a00 = data[i00 + 3];
  const a10 = data[i10 + 3];
  const a01 = data[i01 + 3];
  const a11 = data[i11 + 3];

  const a = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
  if (a < 1) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    out[3] = 0;
    return;
  }

  // Premultiplied interpolation avoids dark/white fringes along cutout edges
  const pa00 = a00 * w00;
  const pa10 = a10 * w10;
  const pa01 = a01 * w01;
  const pa11 = a11 * w11;
  const invA = 1 / a;

  out[0] = (data[i00] * pa00 + data[i10] * pa10 + data[i01] * pa01 + data[i11] * pa11) * invA;
  out[1] = (data[i00 + 1] * pa00 + data[i10 + 1] * pa10 + data[i01 + 1] * pa01 + data[i11 + 1] * pa11) * invA;
  out[2] = (data[i00 + 2] * pa00 + data[i10 + 2] * pa10 + data[i01 + 2] * pa01 + data[i11 + 2] * pa11) * invA;
  out[3] = a;
}

/**
 * 2.5D Anatomical Garment Drape & Studio Shading Processor (Web).
 *
 * Takes a transparent clothing cutout and applies:
 * 1. Subtle anatomical silhouette warping (gravity sleeve drape, torso waist
 *    contour, natural curved hem bow, and waist-ellipse alignment for bottoms).
 * 2. Cylindrical 3D studio lighting & edge ambient occlusion so garments
 *    read as draped fabric wrapped around a 3D form instead of flat stickers,
 *    while preserving 100% of the user's actual fabric textures, prints, and colors.
 *
 * Results are cached in memory per session so each garment is processed once.
 */
export async function generateDrapedMannequinCutout(
  transparentCutoutUri: string,
  slot: DrapeSlot,
  options?: DrapeOptions
): Promise<string> {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !transparentCutoutUri
  ) {
    return transparentCutoutUri;
  }

  const cacheKey = makeCacheKey(transparentCutoutUri, slot, options);
  const cached = drapeCache.get(cacheKey);
  if (cached) return cached;

  try {
    const img = await loadImageElement(transparentCutoutUri);
    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) return transparentCutoutUri;

    const maxDim = 520;
    const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
    const sw = Math.max(1, Math.round(naturalW * scale));
    const sh = Math.max(1, Math.round(naturalH * scale));

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = sw;
    srcCanvas.height = sh;
    const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (!srcCtx) return transparentCutoutUri;
    srcCtx.drawImage(img, 0, 0, sw, sh);

    const srcImgData = srcCtx.getImageData(0, 0, sw, sh);
    const srcData = srcImgData.data;

    // Clean any pale studio shadow halo around medium/dark garments (preserves white garments)
    defringeLightEdgeHalo(srcData, sw, sh);

    // Measure tight non-transparent garment bounds
    let minX = sw;
    let maxX = 0;
    let minY = sh;
    let maxY = 0;
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        if (srcData[(y * sw + x) * 4 + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX <= minX || maxY <= minY) {
      return transparentCutoutUri;
    }

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const cx = minX + bw * 0.5;

    // Extra vertical padding at bottom to accommodate natural curved hem / sleeve gravity
    const extraBottom =
      slot === 'top' ||
      slot === 'hoodie' ||
      slot === 'outerwear' ||
      slot === 'dress'
        ? Math.round(bh * 0.08)
        : Math.round(bh * 0.03);
    const outW = sw;
    const outH = sh + extraBottom;

    const dstCanvas = document.createElement('canvas');
    dstCanvas.width = outW;
    dstCanvas.height = outH;
    const dstCtx = dstCanvas.getContext('2d');
    if (!dstCtx) return transparentCutoutUri;

    const dstImg = dstCtx.createImageData(outW, outH);
    const dst = dstImg.data;
    const rgba: [number, number, number, number] = [0, 0, 0, 0];

    for (let y = 0; y < outH; y++) {
      const ny = (y - minY) / bh; // 0 = garment top, 1 = garment bottom
      for (let x = 0; x < outW; x++) {
        const nx = (x - cx) / (bw * 0.5); // -1 = left edge, 0 = center, +1 = right edge
        const absNx = Math.abs(nx);

        let sx = x;
        let sy = y;

        if (slot === 'hoodie') {
          // Hood preservation zone (ny < 0.24): zero geometric warp so the hood keeps
          // its exact original shape around the mannequin neck.
          // Center torso preservation (|nx| < 0.56): preserves drawstrings, graphics, and kangaroo pocket.
          if (ny >= 0.22) {
            // 1. Natural sleeve alignment: gently pull outstretched sleeves downward along arm line
            const sleeveZone = Math.max(0, absNx - 0.56) / 0.44;
            if (sleeveZone > 0 && ny < 0.88) {
              const armDrop = bh * 0.06 * Math.pow(sleeveZone, 1.5);
              sy -= armDrop;
            }
            // 2. Subtle curved ribbed hem bow at bottom so hem sits naturally over trouser waist
            if (ny > 0.72) {
              const hemFactor = Math.min(1, (ny - 0.72) / 0.28);
              const centerBow = Math.max(0, 1 - absNx * absNx * 1.1);
              sy -= bh * 0.02 * hemFactor * centerBow;
            }
          }
        } else if (slot === 'top' || slot === 'outerwear') {
          // 1. Gravity sleeve drape: gently pull outstretched flat-lay sleeves downward
          const sleeveZone = Math.max(0, absNx - 0.54) / 0.46;
          if (sleeveZone > 0 && ny < 0.78) {
            const sleeveDrop =
              bh * (slot === 'outerwear' ? 0.055 : 0.075) * Math.pow(sleeveZone, 1.55);
            sy -= sleeveDrop;
          }

          // 2. Subtle waist contour taper in the lower torso (keeps sleeves natural)
          if (ny > 0.42 && absNx < 0.65) {
            const waistProgress = Math.min(1, (ny - 0.42) / 0.58);
            const taper = 1 + 0.045 * Math.sin(waistProgress * Math.PI * 0.85);
            sx = cx + (x - cx) * taper;
          }

          // 3. Natural curved hem bow (center hangs slightly lower over rounded torso)
          if (ny > 0.3) {
            const hemFactor = Math.min(1, (ny - 0.3) / 0.7);
            const centerBow = Math.max(0, 1 - absNx * absNx * 1.15);
            sy -= bh * 0.026 * hemFactor * centerBow;
          }
        } else if (slot === 'dress') {
          // Gentle sleeve drape + waist cinch + curved hem
          const sleeveZone = Math.max(0, absNx - 0.55) / 0.45;
          if (sleeveZone > 0 && ny < 0.38) {
            sy -= bh * 0.04 * Math.pow(sleeveZone, 1.5);
          }
          const waistBell = Math.exp(-Math.pow((ny - 0.34) / 0.14, 2));
          sx = cx + (x - cx) * (1 + 0.055 * waistBell);
          if (ny > 0.5) {
            const hemFactor = (ny - 0.5) / 0.5;
            const centerBow = Math.max(0, 1 - absNx * absNx);
            sy -= bh * 0.022 * hemFactor * centerBow;
          }
        } else if (slot === 'bottom') {
          // 1. Subtle curved waistband matching the 3D ellipse of the mannequin's waist
          if (ny < 0.25) {
            const topFactor = 1 - ny / 0.25;
            const centerDip = Math.max(0, 1 - absNx * absNx);
            sy -= bh * 0.014 * topFactor * centerDip;
          }
          // 2. Gentle cylindrical leg contour toward ankles
          if (ny > 0.25) {
            const legFactor = (ny - 0.25) / 0.75;
            sx = cx + (x - cx) * (1 + 0.025 * legFactor);
          }
        }

        sampleBilinear(srcData, sw, sh, sx, sy, rgba);
        if (rgba[3] < 2) continue;

        // Cylindrical 3D studio lighting (subtle key light from upper-left-front,
        // soft side falloff on left/right edges, gentle waist/hem ambient occlusion)
        let shade = 1.0;

        if (
          slot === 'top' ||
          slot === 'hoodie' ||
          slot === 'outerwear' ||
          slot === 'dress'
        ) {
          const clampedNx = Math.max(-1, Math.min(1, nx));
          // Cylindrical surface normal facing key light at (-0.18, 0.98)
          const nz = Math.sqrt(Math.max(0.08, 1 - clampedNx * clampedNx * 0.82));
          const keyDot = Math.max(0, -0.16 * clampedNx + 0.98 * nz);
          // Map to gentle studio contrast [0.89 .. 1.035]
          shade = 0.885 + 0.15 * keyDot;

          // Subtle soft occlusion at very top neckline & very bottom hem
          if (ny > 0.88) {
            shade *= 1 - ((ny - 0.88) / 0.12) * 0.05;
          }
        } else if (slot === 'bottom') {
          // Two-cylinder leg shading (left leg center ~ -0.45, right leg center ~ +0.45)
          const legCenter = nx < 0 ? -0.44 : 0.44;
          const localNx = Math.max(-1, Math.min(1, (nx - legCenter) / 0.56));
          const nz = Math.sqrt(Math.max(0.12, 1 - localNx * localNx * 0.78));
          const keyDot = Math.max(0, -0.14 * localNx + 0.98 * nz);
          shade = 0.9 + 0.125 * keyDot;

          // Subtle cast shadow under the shirt hem at the top waistband
          if (ny < 0.14) {
            const waistShadow = 1 - ny / 0.14;
            shade *= 1 - waistShadow * 0.14;
          }
        } else {
          // Shoes / accessories: very subtle edge depth
          const clampedNx = Math.max(-1, Math.min(1, nx));
          shade = 0.94 + 0.07 * (1 - clampedNx * clampedNx * 0.5);
        }

        const idx = (y * outW + x) * 4;
        const finalAlpha = rgba[3];

        dst[idx] = Math.min(255, Math.max(0, Math.round(rgba[0] * shade)));
        dst[idx + 1] = Math.min(255, Math.max(0, Math.round(rgba[1] * shade)));
        dst[idx + 2] = Math.min(255, Math.max(0, Math.round(rgba[2] * shade)));
        dst[idx + 3] = Math.round(finalAlpha);
      }
    }

    // Subtle inner-lapel edge shading on open outerwear so inner garments read naturally behind the opening
    if (options?.preserveInnerOpening && slot === 'outerwear') {
      for (let y = 2; y < outH - 2; y++) {
        for (let x = 2; x < outW - 2; x++) {
          const idx = (y * outW + x) * 4;
          if (dst[idx + 3] < 160) continue;
          const nx = (x - cx) / (bw * 0.5);
          if (Math.abs(nx) > 0.48) continue;

          // Check if adjacent to a transparent center opening
          const leftA = dst[idx - 8 + 3];
          const rightA = dst[idx + 8 + 3];
          if (leftA < 30 || rightA < 30) {
            dst[idx] = Math.round(dst[idx] * 0.9);
            dst[idx + 1] = Math.round(dst[idx + 1] * 0.9);
            dst[idx + 2] = Math.round(dst[idx + 2] * 0.9);
          }
        }
      }
    }

    dstCtx.putImageData(dstImg, 0, 0);

    let outputUri = dstCanvas.toDataURL('image/webp', 0.92);
    if (!outputUri.startsWith('data:image/webp')) {
      outputUri = dstCanvas.toDataURL('image/png');
    }

    drapeCache.set(cacheKey, outputUri);
    return outputUri;
  } catch {
    return transparentCutoutUri;
  }
}
