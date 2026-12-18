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
  /\b(shoes?|sneakers?|loafers?|boots?|heels?|sandals?|flats?|mules?|slippers?|trainers?|kicks|slides?|clogs?|runners?|footwear|derby|oxfords?|new\s*balance|nb\s*\d+|jordans?|dunks?|sambas?|gazelles?|converse|vans|crocs|birkenstocks?|af1)\b/i;

const BAGS_PATTERN =
  /\b(bags?|totes?|purses?|handbags?|backpacks?|clutches?|crossbody|satchels?|pouches?|duffels?|duffles?|messengers?|slings?|briefcases?|weekenders?|wallets?|cardholders?)\b/i;

const ACCESSORIES_PATTERN =
  /\b(belts?|hats?|caps?|beanies?|scarf|scarves|glasses|sunglasses|eyewear|shades|watches?|necklaces?|chains?|pendants?|rings?|earrings?|bracelets?|gloves?|ties?|bandanas?|rolex|seiko|casio|omega|tissot|g-?shock)\b/i;

/**
 * Infers garment category and cabinet rail (e.g., Pants -> Bottoms Rail,
 * Shirts/Hoodies/Jackets -> Tops Rail, Shoes -> Shoes Rack) from the piece name.
 */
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

/**
 * Native fallback for silhouette detection. Web implements canvas-based
 * silhouette analysis in `garmentDetection.web.ts`.
 */
export async function detectGarmentFromCutout(
  _cutoutUri: string
): Promise<DetectedGarmentPlacement | null> {
  return null;
}

export function getRailForCategory(category: ClothingCategory): CabinetSection {
  return defaultCabinetSectionForCategory(category);
}
