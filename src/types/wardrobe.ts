import type { CabinetDesign } from '@/types/cabinetStudio';
import type { ShareClosetState } from '@/types/share';

export type ClothingCategory =
  | 'Tops'
  | 'Outerwear'
  | 'Bottoms'
  | 'Dresses'
  | 'Knitwear'
  | 'Shoes'
  | 'Bags'
  | 'Accessories';

export type CabinetSection = 'hanging' | 'shelves' | 'shoes' | 'drawer';

export interface ClothingItem {
  id: string;
  name: string;
  category: ClothingCategory;
  cabinetSection: CabinetSection;
  /** Optional ID of the specific Cabinet Studio compartment this item is placed in */
  compartmentId?: string;
  garmentType: string;
  primaryColor: string;
  seasons: string[];
  occasions: string[];
  imageUri: string;
  originalImageUri?: string;
  cutoutImageUri?: string;
  transparentCutoutUri?: string;
  notes: string;
  isFavorite: boolean;
  sortOrder?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateClothingItemInput {
  name: string;
  category: ClothingCategory;
  cabinetSection?: CabinetSection;
  compartmentId?: string;
  garmentType?: string;
  primaryColor: string;
  seasons: string[];
  occasions: string[];
  imageUri: string;
  originalImageUri?: string;
  cutoutImageUri?: string;
  transparentCutoutUri?: string;
  notes?: string;
}

export interface UpdateClothingItemInput {
  name?: string;
  category?: ClothingCategory;
  cabinetSection?: CabinetSection;
  compartmentId?: string;
  garmentType?: string;
  primaryColor?: string;
  seasons?: string[];
  occasions?: string[];
  imageUri?: string;
  originalImageUri?: string;
  cutoutImageUri?: string;
  transparentCutoutUri?: string;
  notes?: string;
  isFavorite?: boolean;
  sortOrder?: number;
}

export interface UserPreferences {
  displayName: string;
  handle: string;
  location: string;
  activeSeason: string;
  autoBackgroundRemoval: boolean;
  uniformWhiteBackground: boolean;
  aiCategoryTags: boolean;
  defaultCanvasSurface: string;
  closetGridDensity: 3 | 4;
  outfitReminders: boolean;
  cabinetDesign?: CabinetDesign;
  shareCloset?: ShareClosetState;
}

export const CLOTHING_CATEGORIES: ClothingCategory[] = [
  'Tops',
  'Outerwear',
  'Bottoms',
  'Dresses',
  'Knitwear',
  'Shoes',
  'Bags',
  'Accessories',
];

export const CABINET_SECTION_META: Record<
  CabinetSection,
  { label: string; subtitle: string }
> = {
  hanging: {
    label: 'Tops Rail',
    subtitle: 'Coats, Shirts & Knits',
  },
  shelves: {
    label: 'Bottoms Rail',
    subtitle: 'Trousers & Knitwear',
  },
  shoes: {
    label: 'Shoes Rack',
    subtitle: 'Angled Display Tier',
  },
  drawer: {
    label: 'Accessories Drawer',
    subtitle: 'Bags, eyewear & accents',
  },
};

export const SEASON_OPTIONS = [
  'All-Season',
  'Spring / Summer',
  'Autumn / Winter',
  'Transitional',
] as const;

export const OCCASION_OPTIONS = [
  'Everyday',
  'Work & Gallery',
  'Evening',
  'Weekend',
  'Travel',
] as const;

export const COLOR_PRESETS = [
  'Warm Ivory',
  'Espresso',
  'Charcoal',
  'Camel',
  'Oatmeal',
  'Muted Olive',
  'Cognac',
  'Noir',
  'Slate Denim',
  'Taupe',
] as const;

export function defaultCabinetSectionForCategory(
  category: ClothingCategory
): CabinetSection {
  switch (category) {
    case 'Tops':
    case 'Outerwear':
    case 'Dresses':
      return 'hanging';
    case 'Bottoms':
    case 'Knitwear':
      return 'shelves';
    case 'Shoes':
      return 'shoes';
    case 'Bags':
    case 'Accessories':
      return 'drawer';
  }
}

export const OUTFIT_OCCASIONS = [
  'Work',
  'Evening',
  'Weekend',
  'Everyday',
  'Travel',
] as const;

export type OutfitOccasion = (typeof OUTFIT_OCCASIONS)[number];

export const CANVAS_SURFACES = [
  { id: 'white', label: 'Studio White', color: '#FFFFFF' },
  { id: 'cream', label: 'Warm Cream', color: '#FAF8F4' },
  { id: 'mist', label: 'Studio Mist', color: '#EFEFEF' },
  { id: 'blush', label: 'Soft Blush', color: '#FFEDEA' },
] as const;

export const CARD_SURFACE_COLORS = [
  { id: 'white', label: 'White', color: '#FFFFFF' },
  { id: 'cream', label: 'Warm Cream', color: '#FAF8F4' },
  { id: 'mist', label: 'Studio Mist', color: '#EFEFEF' },
  { id: 'blush', label: 'Soft Blush', color: '#FFEDEA' },
  { id: 'stone', label: 'Warm Stone', color: '#E5E1D8' },
  { id: 'charcoal', label: 'Charcoal', color: '#24201C' },
] as const;

export interface OutfitLayer {
  layerId: string;
  itemId: string;
  /** Normalized center X (0..1) relative to canvas width */
  x: number;
  /** Normalized center Y (0..1) relative to canvas height */
  y: number;
  scale: number;
  rotation: number;
  zIndex: number;
  /** Optional background color for this garment card in Flat Lay mode */
  cardColor?: string;
  /** Optional user-adjusted horizontal offset (px) in Mannequin mode */
  mannequinOffsetX?: number;
  /** Optional user-adjusted vertical offset (px) in Mannequin mode */
  mannequinOffsetY?: number;
  /** Optional user-adjusted scale multiplier in Mannequin mode */
  mannequinScale?: number;
}

export interface Outfit {
  id: string;
  name: string;
  description: string;
  occasion: OutfitOccasion;
  canvasBackground: string;
  layers: OutfitLayer[];
  isFavorite: boolean;
  wornCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateOutfitInput {
  name: string;
  description?: string;
  occasion: OutfitOccasion;
  canvasBackground: string;
  layers: OutfitLayer[];
}

export interface UpdateOutfitInput {
  name?: string;
  description?: string;
  occasion?: OutfitOccasion;
  canvasBackground?: string;
  layers?: OutfitLayer[];
  isFavorite?: boolean;
  wornCount?: number;
}
