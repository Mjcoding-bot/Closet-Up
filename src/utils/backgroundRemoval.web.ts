export interface BackgroundRemovalOptions {
  fillBackgroundColor?: string;
  /** When true, crops snugly to the garment silhouette (ideal for Mannequin layering) */
  tightCrop?: boolean;
}

export interface BackgroundRemovalResult {
  uri: string;
  removed: boolean;
}

const MAX_CUTOUT_DIM = 900;

function maxChannelDiff(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  return Math.max(Math.abs(r1 - r2), Math.abs(g1 - g2), Math.abs(b1 - b2));
}

function rgbDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Computes a fast per-pixel edge magnitude map (0..255) so flood-fill stops cleanly
 * at subtle garment seams/shadows even for white clothing on white/light-grey backdrops.
 */
function buildEdgeBarrier(
  data: Uint8ClampedArray,
  w: number,
  h: number
): Uint8Array {
  const edges = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const pL = (idx - 1) * 4;
      const pR = (idx + 1) * 4;
      const pU = (idx - w) * 4;
      const pD = (idx + w) * 4;

      const gx =
        Math.abs(data[pR] - data[pL]) +
        Math.abs(data[pR + 1] - data[pL + 1]) +
        Math.abs(data[pR + 2] - data[pL + 2]);
      const gy =
        Math.abs(data[pD] - data[pU]) +
        Math.abs(data[pD + 1] - data[pU + 1]) +
        Math.abs(data[pD + 2] - data[pU + 2]);

      edges[idx] = Math.min(255, Math.round((gx + gy) / 6));
    }
  }
  return edges;
}

function runEdgeFloodFill(
  data: Uint8ClampedArray,
  edges: Uint8Array,
  w: number,
  h: number,
  bgSeeds: [number, number, number][],
  seedR: number,
  seedG: number,
  seedB: number,
  globalTol: number,
  maxChTol: number,
  localStepTol: number,
  edgeStopThreshold: number
): { isBg: Uint8Array; bgCount: number } {
  const totalPixels = w * h;
  const visited = new Uint8Array(totalPixels);
  const isBg = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let qHead = 0;
  let qTail = 0;

  const matchesSeed = (idx: number) => {
    const p = idx * 4;
    if (data[p + 3] < 128) return true;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];

    if (
      rgbDist(r, g, b, seedR, seedG, seedB) <= globalTol &&
      maxChannelDiff(r, g, b, seedR, seedG, seedB) <= maxChTol
    ) {
      return true;
    }

    for (const [sr, sg, sb] of bgSeeds) {
      if (
        rgbDist(r, g, b, sr, sg, sb) <= globalTol * 0.85 &&
        maxChannelDiff(r, g, b, sr, sg, sb) <= maxChTol * 0.85
      ) {
        return true;
      }
    }
    return false;
  };

  const enqueueEdge = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    if (matchesSeed(idx)) {
      visited[idx] = 1;
      isBg[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueueEdge(x, 0);
    enqueueEdge(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueueEdge(0, y);
    enqueueEdge(w - 1, y);
  }

  let bgCount = qTail;
  const dx = [1, -1, 0, 0];
  const dy = [0, 0, 1, -1];

  while (qHead < qTail) {
    const cur = queue[qHead++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    const cp = cur * 4;
    const cr = data[cp];
    const cg = data[cp + 1];
    const cb = data[cp + 2];

    for (let dir = 0; dir < 4; dir++) {
      const nx = cx + dx[dir];
      const ny = cy + dy[dir];
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const nIdx = ny * w + nx;
      if (visited[nIdx]) continue;

      // Stop cleanly at strong garment boundary edges (protects white garments on white bg)
      if (edges[nIdx] >= edgeStopThreshold) continue;

      const np = nIdx * 4;
      const nr = data[np];
      const ng = data[np + 1];
      const nb = data[np + 2];

      const stepOk =
        maxChannelDiff(nr, ng, nb, cr, cg, cb) <= localStepTol &&
        rgbDist(nr, ng, nb, seedR, seedG, seedB) <= globalTol * 1.25 &&
        maxChannelDiff(nr, ng, nb, seedR, seedG, seedB) <= maxChTol * 1.25;

      if (matchesSeed(nIdx) || stepOk) {
        visited[nIdx] = 1;
        isBg[nIdx] = 1;
        bgCount += 1;
        queue[qTail++] = nIdx;
      }
    }
  }

  return { isBg, bgCount };
}

/**
 * Detects and clears enclosed interior background pockets (such as V-neck
 * lapel openings on buttoned blazers/cardigans or arm-to-torso gaps on jackets)
 * that an outer-border flood fill cannot reach.
 *
 * Strictly protected by a surrounding-ring contrast check (`avgBorderContrast >= 24`)
 * so solid white or cream shirts are never punctured.
 */
function clearInteriorBackgroundOpenings(
  data: Uint8ClampedArray,
  isBg: Uint8Array,
  w: number,
  h: number,
  bgSeeds: [number, number, number][],
  seedR: number,
  seedG: number,
  seedB: number
): void {
  const totalPixels = w * h;
  const seen = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  const component: number[] = [];

  const matchesStudioBg = (idx: number): boolean => {
    const p = idx * 4;
    if (data[p + 3] < 200) return false;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const dAvg = rgbDist(r, g, b, seedR, seedG, seedB);
    const mAvg = maxChannelDiff(r, g, b, seedR, seedG, seedB);
    if (dAvg <= 15 && mAvg <= 11) return true;
    for (let s = 0; s < bgSeeds.length; s++) {
      const [sr, sg, sb] = bgSeeds[s];
      if (rgbDist(r, g, b, sr, sg, sb) <= 13 && maxChannelDiff(r, g, b, sr, sg, sb) <= 10) {
        return true;
      }
    }
    return false;
  };

  for (let startIdx = 0; startIdx < totalPixels; startIdx++) {
    if (isBg[startIdx] || seen[startIdx]) continue;
    if (!matchesStudioBg(startIdx)) continue;

    let qHead = 0;
    let qTail = 0;
    component.length = 0;
    seen[startIdx] = 1;
    queue[qTail++] = startIdx;

    let borderContrastSum = 0;
    let borderCount = 0;

    while (qHead < qTail) {
      const idx = queue[qHead++];
      component.push(idx);
      const x = idx % w;
      const y = (idx - x) / w;

      const neighbors = [
        x > 0 ? idx - 1 : -1,
        x < w - 1 ? idx + 1 : -1,
        y > 0 ? idx - w : -1,
        y < h - 1 ? idx + w : -1,
      ];

      for (let k = 0; k < 4; k++) {
        const nIdx = neighbors[k];
        if (nIdx < 0 || isBg[nIdx] || seen[nIdx]) continue;

        if (matchesStudioBg(nIdx)) {
          seen[nIdx] = 1;
          queue[qTail++] = nIdx;
        } else {
          const np = nIdx * 4;
          borderContrastSum += rgbDist(
            data[np],
            data[np + 1],
            data[np + 2],
            seedR,
            seedG,
            seedB
          );
          borderCount += 1;
        }
      }
    }

    const avgBorderContrast =
      borderCount > 0 ? borderContrastSum / borderCount : 0;

    // Only clear genuine interior background openings surrounded by higher-contrast garment edges
    if (
      component.length >= 28 &&
      component.length <= totalPixels * 0.22 &&
      avgBorderContrast >= 24
    ) {
      for (let i = 0; i < component.length; i++) {
        isBg[component[i]] = 1;
      }
    }
  }
}

function finalizeOutputCanvas(
  sourceCanvas: HTMLCanvasElement,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  fillBg: string | undefined,
  tightCrop: boolean
): string {
  const cropW = Math.max(1, maxX - minX + 1);
  const cropH = Math.max(1, maxY - minY + 1);

  const outCanvas = document.createElement('canvas');

  if (tightCrop) {
    const pad = Math.max(4, Math.round(Math.max(cropW, cropH) * 0.02));
    outCanvas.width = cropW + pad * 2;
    outCanvas.height = cropH + pad * 2;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) {
      return sourceCanvas.toDataURL('image/png');
    }
    if (fillBg) {
      outCtx.fillStyle = fillBg;
      outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
    }
    outCtx.drawImage(sourceCanvas, minX, minY, cropW, cropH, pad, pad, cropW, cropH);
  } else {
    // Uniform 3:4 studio card frame (600x800) with centered 78%x72% garment safe zone
    const frameW = 600;
    const frameH = 800;
    const fitScale = Math.min((frameW * 0.78) / cropW, (frameH * 0.72) / cropH);
    const drawW = Math.round(cropW * fitScale);
    const drawH = Math.round(cropH * fitScale);
    const offsetX = Math.round((frameW - drawW) / 2);
    const offsetY = Math.round((frameH - drawH) / 2);

    outCanvas.width = frameW;
    outCanvas.height = frameH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) {
      return sourceCanvas.toDataURL('image/png');
    }
    if (fillBg) {
      outCtx.fillStyle = fillBg;
      outCtx.fillRect(0, 0, frameW, frameH);
    }
    outCtx.drawImage(
      sourceCanvas,
      minX,
      minY,
      cropW,
      cropH,
      offsetX,
      offsetY,
      drawW,
      drawH
    );
  }

  const webpUrl = outCanvas.toDataURL('image/webp', 0.9);
  if (webpUrl.startsWith('data:image/webp')) {
    return webpUrl;
  }
  return fillBg
    ? outCanvas.toDataURL('image/jpeg', 0.9)
    : outCanvas.toDataURL('image/png');
}

/**
 * Adaptive client-side edge-seeded flood-fill background removal with edge-gradient
 * protection so both high-contrast and light/white garments keep intact silhouettes
 * and export with true transparent alpha channels.
 */
function loadSingleCorsImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        resolve(null);
        return;
      }
      // Verify the image does not taint canvas (CORS check)
      try {
        const probe = document.createElement('canvas');
        probe.width = 1;
        probe.height = 1;
        const pCtx = probe.getContext('2d');
        if (pCtx) {
          pCtx.drawImage(img, 0, 0, 1, 1);
          pCtx.getImageData(0, 0, 1, 1);
        }
        resolve(img);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

async function loadCorsSafeImage(
  sourceUri: string
): Promise<HTMLImageElement | null> {
  const candidates: string[] = [sourceUri];

  if (/^https?:\/\//i.test(sourceUri)) {
    const host = window.location?.hostname ?? '';
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    if (!isLocal && window.location?.origin) {
      candidates.push(
        `${window.location.origin}/api/image-proxy?url=${encodeURIComponent(sourceUri)}`
      );
    }
    candidates.push(
      `https://wsrv.nl/?url=${encodeURIComponent(sourceUri)}&output=png`
    );
  }

  for (const candidate of candidates) {
    const loaded = await loadSingleCorsImage(candidate);
    if (loaded) return loaded;
  }
  return null;
}

export async function removeGarmentBackground(
  sourceUri: string,
  options?: BackgroundRemovalOptions
): Promise<BackgroundRemovalResult> {
  const fillBg = options?.fillBackgroundColor;
  const tightCrop = Boolean(options?.tightCrop);

  if (
    !sourceUri ||
    typeof document === 'undefined' ||
    typeof window === 'undefined'
  ) {
    return { uri: sourceUri, removed: false };
  }

  const img = await loadCorsSafeImage(sourceUri);
  if (!img) {
    return { uri: sourceUri, removed: false };
  }

  return new Promise((resolve) => {
    try {
      const { naturalWidth, naturalHeight } = img;
      if (!naturalWidth || !naturalHeight) {
        resolve({ uri: sourceUri, removed: false });
        return;
      }

        const scale = Math.min(
          1,
          MAX_CUTOUT_DIM / Math.max(naturalWidth, naturalHeight)
        );
        const w = Math.max(1, Math.round(naturalWidth * scale));
        const h = Math.max(1, Math.round(naturalHeight * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve({ uri: sourceUri, removed: false });
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;
        const totalPixels = w * h;

        // 1. Sample 8 border anchors to detect background color & uniformity
        const sampleCoords = [
          [1, 1],
          [w - 2, 1],
          [1, h - 2],
          [w - 2, h - 2],
          [Math.floor(w / 2), 1],
          [Math.floor(w / 2), h - 2],
          [1, Math.floor(h / 2)],
          [w - 2, Math.floor(h / 2)],
        ];

        let transparentCorners = 0;
        const bgSeeds: [number, number, number][] = [];
        for (const [sx, sy] of sampleCoords) {
          const cx = Math.max(0, Math.min(w - 1, sx));
          const cy = Math.max(0, Math.min(h - 1, sy));
          const i = (cy * w + cx) * 4;
          if (data[i + 3] < 128) {
            transparentCorners += 1;
          } else {
            bgSeeds.push([data[i], data[i + 1], data[i + 2]]);
          }
        }

        // Already a transparent cutout PNG/WebP — tight-crop opaque pixels cleanly
        if (transparentCorners >= 5) {
          let tMinX = w;
          let tMinY = h;
          let tMaxX = 0;
          let tMaxY = 0;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              if (data[(y * w + x) * 4 + 3] >= 32) {
                if (x < tMinX) tMinX = x;
                if (x > tMaxX) tMaxX = x;
                if (y < tMinY) tMinY = y;
                if (y > tMaxY) tMaxY = y;
              }
            }
          }
          if (tMaxX > tMinX && tMaxY > tMinY) {
            resolve({
              uri: finalizeOutputCanvas(
                canvas,
                tMinX,
                tMinY,
                tMaxX,
                tMaxY,
                fillBg,
                tightCrop
              ),
              removed: true,
            });
            return;
          }
          resolve({ uri: sourceUri, removed: true });
          return;
        }

        if (bgSeeds.length === 0) {
          resolve({ uri: sourceUri, removed: false });
          return;
        }

        const seedR =
          bgSeeds.reduce((acc, s) => acc + s[0], 0) / bgSeeds.length;
        const seedG =
          bgSeeds.reduce((acc, s) => acc + s[1], 0) / bgSeeds.length;
        const seedB =
          bgSeeds.reduce((acc, s) => acc + s[2], 0) / bgSeeds.length;

        const borderSpread =
          bgSeeds.reduce(
            (acc, [r, g, b]) => acc + rgbDist(r, g, b, seedR, seedG, seedB),
            0
          ) / bgSeeds.length;

        const edges = buildEdgeBarrier(data, w, h);

        // Adaptive passes from suited tolerance down to ultra-tight (for white-on-white studio shots)
        const candidateTols =
          borderSpread < 6
            ? [
                { globalTol: 10, maxChTol: 7, localStepTol: 4, edgeStop: 6 },
                { globalTol: 6, maxChTol: 5, localStepTol: 3, edgeStop: 5 },
                { globalTol: 4, maxChTol: 3, localStepTol: 2, edgeStop: 4 },
              ]
            : borderSpread < 18
              ? [
                  { globalTol: 26, maxChTol: 20, localStepTol: 12, edgeStop: 14 },
                  { globalTol: 15, maxChTol: 11, localStepTol: 7, edgeStop: 10 },
                  { globalTol: 8, maxChTol: 6, localStepTol: 4, edgeStop: 7 },
                ]
              : [
                  { globalTol: 40, maxChTol: 32, localStepTol: 16, edgeStop: 18 },
                  { globalTol: 24, maxChTol: 18, localStepTol: 10, edgeStop: 14 },
                  { globalTol: 12, maxChTol: 9, localStepTol: 6, edgeStop: 9 },
                ];

        let chosen: { isBg: Uint8Array; bgCount: number } | null = null;
        for (const pass of candidateTols) {
          const attempt = runEdgeFloodFill(
            data,
            edges,
            w,
            h,
            bgSeeds,
            seedR,
            seedG,
            seedB,
            pass.globalTol,
            pass.maxChTol,
            pass.localStepTol,
            pass.edgeStop
          );
          const ratio = attempt.bgCount / totalPixels;
          if (ratio >= 0.03 && ratio <= 0.96) {
            chosen = attempt;
            break;
          }
        }

        if (!chosen) {
          resolve({ uri: sourceUri, removed: false });
          return;
        }

        const { isBg } = chosen;

        // 2. Apply true transparent alpha + 1px anti-aliased edge feathering
        let minX = w;
        let minY = h;
        let maxX = 0;
        let maxY = 0;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = y * w + x;
            const p = idx * 4;
            if (isBg[idx]) {
              data[p + 3] = 0;
            } else {
              let bgNeighbors = 0;
              if (x > 0 && isBg[idx - 1]) bgNeighbors++;
              if (x < w - 1 && isBg[idx + 1]) bgNeighbors++;
              if (y > 0 && isBg[idx - w]) bgNeighbors++;
              if (y < h - 1 && isBg[idx + w]) bgNeighbors++;

              if (bgNeighbors >= 2) {
                data[p + 3] = Math.round(data[p + 3] * 0.42);
              } else if (bgNeighbors === 1) {
                data[p + 3] = Math.round(data[p + 3] * 0.8);
              }

              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }

        ctx.putImageData(imgData, 0, 0);

        resolve({
          uri: finalizeOutputCanvas(
            canvas,
            minX,
            minY,
            maxX,
            maxY,
            fillBg,
            tightCrop
          ),
          removed: true,
        });
      } catch {
        resolve({ uri: sourceUri, removed: false });
      }
  });
}

export async function generateTransparentCutout(
  sourceUri: string
): Promise<BackgroundRemovalResult> {
  return removeGarmentBackground(sourceUri, { tightCrop: true });
}
