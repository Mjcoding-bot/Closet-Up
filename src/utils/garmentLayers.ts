import { ClothingItem } from '@/types/wardrobe';

export type GarmentLayerRole =
  | 'bottoms'
  | 'innerwear'
  | 'midlayer'
  | 'outerwear'
  | 'accessories'
  | 'footwear';

export type MannequinAnchorName = 'shoulder' | 'waist' | 'hip' | 'ankle';

export type GarmentCoverage =
  | 'lower-body'
  | 'torso'
  | 'full-torso'
  | 'mid-torso'
  | 'outer-torso'
  | 'side-hip'
  | 'feet';

export type LayerSplitClip = 'none' | 'left' | 'right';

/**
 * Invisible ghost-mannequin anchor coordinates on the 340×400 studio stage.
 * All garments align to these shared vertical & horizontal reference lines so
 * the outfit forms one cohesive catalog silhouette without visible body parts.
 */
export const MANNEQUIN_ANCHORS = {
  stageWidth: 340,
  stageHeight: 400,
  centerX: 170,
  neckY: 42,
  shoulderY: 56,
  shoulderWidth: 100,
  waistY: 158,
  waistWidth: 74,
  hipY: 204,
  hipWidth: 84,
  ankleY: 346,
  floorY: 386,
} as const;

/**
 * Configurable rendering order for ghost-mannequin composition:
 *   Bottoms -> Innerwear (Tee/Shirt) -> Midlayer (Hoodie/Sweater) -> Outerwear (Jacket/Coat/Blazer) -> Accessories (Hip Bag) -> Footwear
 */
export const DEFAULT_GARMENT_LAYER_ORDER: readonly GarmentLayerRole[] = [
  'bottoms',
  'innerwear',
  'midlayer',
  'outerwear',
  'accessories',
  'footwear',
] as const;

export interface GarmentPlacementSpec {
  role: GarmentLayerRole;
  anchor: MannequinAnchorName;
  coverage: GarmentCoverage;
  /** Offset from stage centerX (px) */
  xOffset: number;
  /** Top position on the 340×400 studio stage (px) */
  top: number;
  width: number;
  height: number;
  scale: number;
  rotationDeg: number;
  shoulderAlignment: number;
  waistAlignment: number;
  layerOrder: number;
  /** Editorial ghost-mannequin split mode when outerwear layers over innerwear */
  splitClip: LayerSplitClip;
  /** Preserves open-front / V-neck openings on outerwear */
  preserveInnerOpening: boolean;
}

export interface ResolvedMannequinLayer {
  item: ClothingItem;
  role: GarmentLayerRole;
  placement: GarmentPlacementSpec;
  isDress: boolean;
  hasHood: boolean;
  isUnderUpperLayer: boolean;
}

const OUTERWEAR_NAME_PATTERN =
  /\b(cardigan|blazer|jacket|coat|trench|parka|bomber|overshirt|shacket|vest|gilet|bolero|shrug|kimono|zip[\s-]?up)\b/i;

const HOODIE_NAME_PATTERN = /\b(hoodie|hooded|anorak)\b/i;

const MIDLAYER_NAME_PATTERN =
  /\b(hoodie|hooded|sweatshirt|pullover|crewneck|fleece|sweater|jumper|knit)\b/i;

export function isHoodieGarment(item: ClothingItem): boolean {
  return HOODIE_NAME_PATTERN.test(item.name);
}

export function resolveGarmentLayerRole(item: ClothingItem): GarmentLayerRole {
  switch (item.category) {
    case 'Bottoms':
      return 'bottoms';
    case 'Outerwear':
      return 'outerwear';
    case 'Knitwear':
      return OUTERWEAR_NAME_PATTERN.test(item.name) ? 'outerwear' : 'midlayer';
    case 'Tops':
      if (OUTERWEAR_NAME_PATTERN.test(item.name)) return 'outerwear';
      if (MIDLAYER_NAME_PATTERN.test(item.name)) return 'midlayer';
      return 'innerwear';
    case 'Dresses':
      return 'innerwear';
    case 'Bags':
    case 'Accessories':
      return 'accessories';
    case 'Shoes':
      return 'footwear';
  }
}

export function getLayerRoleLabel(role: GarmentLayerRole): string {
  switch (role) {
    case 'bottoms':
      return 'Bottoms';
    case 'innerwear':
      return 'Innerwear';
    case 'midlayer':
      return 'Mid Layer';
    case 'outerwear':
      return 'Outerwear';
    case 'accessories':
      return 'Accessory';
    case 'footwear':
      return 'Footwear';
  }
}

export function getLayerRoleShortBadge(
  role: GarmentLayerRole,
  item?: ClothingItem
): string {
  switch (role) {
    case 'bottoms':
      return 'Bottom';
    case 'innerwear':
      return 'Inner';
    case 'midlayer':
      return item && isHoodieGarment(item) ? 'Hoodie' : 'Mid';
    case 'outerwear':
      return 'Outer';
    case 'accessories':
      return 'Acc';
    case 'footwear':
      return 'Shoes';
  }
}

export function getDropHintForItem(item: ClothingItem): string {
  const role = resolveGarmentLayerRole(item);
  switch (role) {
    case 'outerwear':
      return 'Drop to layer Outerwear';
    case 'midlayer':
      return isHoodieGarment(item)
        ? 'Drop to layer Hoodie'
        : 'Drop to layer Mid Layer';
    case 'innerwear':
      return item.category === 'Dresses'
        ? 'Drop to add Dress'
        : 'Drop to wear as Innerwear';
    case 'bottoms':
      return 'Drop to replace Bottoms';
    case 'footwear':
      return 'Drop to replace Footwear';
    case 'accessories':
      return 'Drop to add Accessory';
  }
}

function getBasePlacement(
  role: GarmentLayerRole,
  isDress: boolean,
  hasHood: boolean,
  isUnderUpperLayer: boolean,
  splitClip: LayerSplitClip,
  layerOrder: number
): GarmentPlacementSpec {
  if (role === 'innerwear' && isDress) {
    return {
      role,
      anchor: 'shoulder',
      coverage: 'full-torso',
      xOffset: 0,
      top: MANNEQUIN_ANCHORS.neckY,
      width: 164,
      height: 266,
      scale: 1,
      rotationDeg: 0,
      shoulderAlignment: MANNEQUIN_ANCHORS.shoulderY,
      waistAlignment: MANNEQUIN_ANCHORS.waistY,
      layerOrder,
      splitClip,
      preserveInnerOpening: false,
    };
  }

  switch (role) {
    case 'bottoms':
      return {
        role,
        anchor: 'waist',
        coverage: 'lower-body',
        xOffset: 0,
        top: MANNEQUIN_ANCHORS.waistY,
        width: 144,
        height: 204,
        scale: 1,
        rotationDeg: 0,
        shoulderAlignment: MANNEQUIN_ANCHORS.shoulderY,
        waistAlignment: MANNEQUIN_ANCHORS.waistY,
        layerOrder,
        splitClip: 'none',
        preserveInnerOpening: false,
      };
    case 'innerwear':
      return {
        role,
        anchor: 'shoulder',
        coverage: 'torso',
        xOffset: splitClip === 'right' ? 3 : 0,
        top: MANNEQUIN_ANCHORS.neckY,
        width: 164,
        height: 136,
        scale: 1,
        rotationDeg: 0,
        shoulderAlignment: MANNEQUIN_ANCHORS.shoulderY,
        waistAlignment: MANNEQUIN_ANCHORS.waistY,
        layerOrder,
        splitClip,
        preserveInnerOpening: false,
      };
    case 'midlayer':
      if (hasHood) {
        return {
          role,
          anchor: 'shoulder',
          coverage: 'mid-torso',
          xOffset: splitClip === 'right' ? 3 : 0,
          top: MANNEQUIN_ANCHORS.neckY - 14,
          width: 176,
          height: 156,
          scale: 1,
          rotationDeg: 0,
          shoulderAlignment: MANNEQUIN_ANCHORS.shoulderY,
          waistAlignment: MANNEQUIN_ANCHORS.waistY,
          layerOrder,
          splitClip,
          preserveInnerOpening: false,
        };
      }
      return {
        role,
        anchor: 'shoulder',
        coverage: 'mid-torso',
        xOffset: splitClip === 'right' ? 3 : 0,
        top: MANNEQUIN_ANCHORS.neckY - 2,
        width: 168,
        height: 140,
        scale: 1,
        rotationDeg: 0,
        shoulderAlignment: MANNEQUIN_ANCHORS.shoulderY,
        waistAlignment: MANNEQUIN_ANCHORS.waistY,
        layerOrder,
        splitClip,
        preserveInnerOpening: false,
      };
    case 'outerwear':
      return {
        role,
        anchor: 'shoulder',
        coverage: 'outer-torso',
        xOffset: splitClip === 'left' ? -3 : 0,
        top: MANNEQUIN_ANCHORS.neckY - 8,
        width: 180,
        height: 168,
        scale: 1,
        rotationDeg: 0,
        shoulderAlignment: MANNEQUIN_ANCHORS.shoulderY,
        waistAlignment: MANNEQUIN_ANCHORS.waistY,
        layerOrder,
        splitClip,
        preserveInnerOpening: splitClip === 'none',
      };
    case 'accessories':
      // Styled naturally at the right hip overlapping the waist/trousers (Reference 2)
      return {
        role,
        anchor: 'hip',
        coverage: 'side-hip',
        xOffset: 44,
        top: MANNEQUIN_ANCHORS.waistY - 6,
        width: 82,
        height: 88,
        scale: 1,
        rotationDeg: 0,
        shoulderAlignment: MANNEQUIN_ANCHORS.shoulderY,
        waistAlignment: MANNEQUIN_ANCHORS.waistY,
        layerOrder,
        splitClip: 'none',
        preserveInnerOpening: false,
      };
    case 'footwear':
      // Anchored right across the bottom trouser hems with zero gap (Reference 2)
      return {
        role,
        anchor: 'ankle',
        coverage: 'feet',
        xOffset: 0,
        top: MANNEQUIN_ANCHORS.ankleY - 12,
        width: 92,
        height: 54,
        scale: 1,
        rotationDeg: 0,
        shoulderAlignment: MANNEQUIN_ANCHORS.shoulderY,
        waistAlignment: MANNEQUIN_ANCHORS.waistY,
        layerOrder,
        splitClip: 'none',
        preserveInnerOpening: false,
      };
  }
}

/**
 * Resolves the active wardrobe items into a cohesive ghost-mannequin silhouette.
 * When outerwear is combined with an inner shirt or hoodie/midlayer, uses the
 * signature editorial split-layer presentation (outerwear left, innerwear right)
 * so both garments remain clearly visible and true to the user's real photos.
 */
export function buildMannequinLayers(
  items: ClothingItem[],
  layerOrder: readonly GarmentLayerRole[] = DEFAULT_GARMENT_LAYER_ORDER
): ResolvedMannequinLayer[] {
  const byRole = new Map<GarmentLayerRole, ClothingItem>();

  for (const item of items) {
    const role = resolveGarmentLayerRole(item);
    byRole.set(role, item);
  }

  const hasOuterwear = byRole.has('outerwear');
  const hasMidlayer = byRole.has('midlayer');
  const innerItem = byRole.get('innerwear');
  const isDress = innerItem?.category === 'Dresses';

  const resolved: ResolvedMannequinLayer[] = [];

  layerOrder.forEach((role, idx) => {
    const item = byRole.get(role);
    if (!item) return;
    if (role === 'bottoms' && isDress) return;

    const zOrder = (idx + 1) * 10;
    const isUnderUpperLayer =
      (role === 'innerwear' && (hasMidlayer || hasOuterwear)) ||
      (role === 'midlayer' && hasOuterwear);
    const hasHood = isHoodieGarment(item);

    // Always render every garment in full (no half-splitting)
    const splitClip: LayerSplitClip = 'none';

    const placement = getBasePlacement(
      role,
      role === 'innerwear' && isDress,
      hasHood,
      isUnderUpperLayer,
      splitClip,
      zOrder
    );

    resolved.push({
      item,
      role,
      placement,
      isDress: role === 'innerwear' && isDress,
      hasHood,
      isUnderUpperLayer,
    });
  });

  return resolved;
}
