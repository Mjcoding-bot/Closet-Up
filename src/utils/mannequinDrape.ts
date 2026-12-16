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

/**
 * Native fallback: returns the transparent cutout URI directly.
 * Web implements full 2.5D cylindrical shading and anatomical silhouette drape
 * in `mannequinDrape.web.ts`.
 */
export async function generateDrapedMannequinCutout(
  transparentCutoutUri: string,
  _slot: DrapeSlot,
  _options?: DrapeOptions
): Promise<string> {
  return transparentCutoutUri;
}
