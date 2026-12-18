import {
  CabinetSection,
  ClothingItem,
  CreateClothingItemInput,
  CreateOutfitInput,
  defaultCabinetSectionForCategory,
  Outfit,
  UpdateClothingItemInput,
  UpdateOutfitInput,
  UserPreferences,
} from '@/types/wardrobe';

const ITEMS_KEY = 'closet_up_items_v1';
const OUTFITS_KEY = 'closet_up_outfits_v1';
const PREFS_KEY = 'closet_up_prefs_v1';

export const DEFAULT_PREFERENCES: UserPreferences = {
  displayName: 'Your Wardrobe',
  handle: '@closet.atelier',
  location: 'Personal Archive',
  activeSeason: 'All-Season',
  autoBackgroundRemoval: true,
  uniformWhiteBackground: true,
  aiCategoryTags: true,
  defaultCanvasSurface: 'Warm Ivory',
  closetGridDensity: 4,
  outfitReminders: false,
};

function readItems(): ClothingItem[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(ITEMS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ClothingItem[]) : [];
  } catch {
    return [];
  }
}

function writeItems(items: ClothingItem[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(ITEMS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors on web preview.
  }
}

export function generateItemId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `item_${Date.now()}_${rand}`;
}

function sortClothingItemsList(items: ClothingItem[]): ClothingItem[] {
  return [...items].sort((a, b) => {
    const aHas = typeof a.sortOrder === 'number';
    const bHas = typeof b.sortOrder === 'number';
    if (aHas && bHas && a.sortOrder !== b.sortOrder) {
      return (a.sortOrder as number) - (b.sortOrder as number);
    }
    if (aHas !== bHas) {
      return aHas ? -1 : 1;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export async function listClothingItems(): Promise<ClothingItem[]> {
  return sortClothingItemsList(readItems());
}

export async function getClothingItemById(
  id: string
): Promise<ClothingItem | null> {
  return readItems().find((item) => item.id === id) ?? null;
}

export async function insertClothingItem(
  id: string,
  input: CreateClothingItemInput
): Promise<ClothingItem> {
  const now = new Date().toISOString();
  const section =
    input.cabinetSection ?? defaultCabinetSectionForCategory(input.category);

  const items = readItems();
  const sectionOrders = items
    .filter((i) => i.cabinetSection === section && typeof i.sortOrder === 'number')
    .map((i) => i.sortOrder as number);
  const nextSortOrder =
    sectionOrders.length > 0 ? Math.min(...sectionOrders) - 1 : undefined;

  const created: ClothingItem = {
    id,
    name: input.name.trim(),
    category: input.category,
    cabinetSection: section,
    compartmentId: input.compartmentId,
    garmentType: (input.garmentType ?? input.category).trim(),
    primaryColor: input.primaryColor.trim(),
    seasons: input.seasons,
    occasions: input.occasions,
    imageUri: input.imageUri,
    originalImageUri: input.originalImageUri ?? input.imageUri,
    cutoutImageUri: input.cutoutImageUri,
    transparentCutoutUri: input.transparentCutoutUri,
    notes: (input.notes ?? '').trim(),
    isFavorite: false,
    sortOrder: nextSortOrder,
    createdAt: now,
    updatedAt: now,
  };

  writeItems([created, ...items]);
  return created;
}

export async function updateClothingItemRecord(
  id: string,
  patch: UpdateClothingItemInput
): Promise<ClothingItem | null> {
  const items = readItems();
  const existing = items.find((item) => item.id === id);
  if (!existing) {
    return null;
  }

  const nextCategory = patch.category ?? existing.category;
  const nextSection =
    patch.cabinetSection ??
    (patch.category
      ? defaultCabinetSectionForCategory(patch.category)
      : existing.cabinetSection);

  const updated: ClothingItem = {
    ...existing,
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    category: nextCategory,
    cabinetSection: nextSection,
    compartmentId:
      patch.compartmentId !== undefined
        ? patch.compartmentId
        : existing.compartmentId,
    garmentType:
      patch.garmentType !== undefined
        ? patch.garmentType.trim()
        : existing.garmentType,
    primaryColor:
      patch.primaryColor !== undefined
        ? patch.primaryColor.trim()
        : existing.primaryColor,
    seasons: patch.seasons ?? existing.seasons,
    occasions: patch.occasions ?? existing.occasions,
    imageUri: patch.imageUri ?? existing.imageUri,
    originalImageUri: patch.originalImageUri ?? existing.originalImageUri,
    cutoutImageUri: patch.cutoutImageUri ?? existing.cutoutImageUri,
    transparentCutoutUri:
      patch.transparentCutoutUri ?? existing.transparentCutoutUri,
    notes: patch.notes !== undefined ? patch.notes.trim() : existing.notes,
    isFavorite: patch.isFavorite ?? existing.isFavorite,
    sortOrder: patch.sortOrder !== undefined ? patch.sortOrder : existing.sortOrder,
    updatedAt: new Date().toISOString(),
  };

  writeItems(items.map((item) => (item.id === id ? updated : item)));
  return updated;
}

export async function reorderClothingItemsByIds(
  orderedIds: string[]
): Promise<void> {
  const items = readItems();
  const orderMap = new Map<string, number>();
  orderedIds.forEach((id, index) => {
    orderMap.set(id, index);
  });
  const now = new Date().toISOString();
  const updated = items.map((item) => {
    const nextOrder = orderMap.get(item.id);
    if (nextOrder === undefined) return item;
    return { ...item, sortOrder: nextOrder, updatedAt: now };
  });
  writeItems(updated);
}

export async function reorderClothingItemsInSection(
  section: CabinetSection,
  orderedIds: string[]
): Promise<void> {
  const items = readItems();
  const orderMap = new Map<string, number>();
  orderedIds.forEach((id, index) => {
    orderMap.set(id, index);
  });
  const now = new Date().toISOString();
  const updated = items.map((item) => {
    if (item.cabinetSection !== section) return item;
    const nextOrder = orderMap.get(item.id);
    if (nextOrder === undefined) return item;
    return { ...item, sortOrder: nextOrder, updatedAt: now };
  });
  writeItems(updated);
}

export async function deleteClothingItemRecord(id: string): Promise<void> {
  const items = readItems();
  writeItems(items.filter((item) => item.id !== id));
}

export async function loadPreferences(): Promise<UserPreferences> {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_PREFERENCES;
  }
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export async function savePreferences(
  prefs: UserPreferences
): Promise<UserPreferences> {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors on web preview.
    }
  }
  return prefs;
}

function readOutfits(): Outfit[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(OUTFITS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Outfit[]) : [];
  } catch {
    return [];
  }
}

function writeOutfits(outfits: Outfit[]): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(OUTFITS_KEY, JSON.stringify(outfits));
  } catch {
    // Ignore storage quota errors on web preview.
  }
}

export function generateOutfitId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `outfit_${Date.now()}_${rand}`;
}

export async function listOutfits(): Promise<Outfit[]> {
  return readOutfits().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function insertOutfit(
  id: string,
  input: CreateOutfitInput
): Promise<Outfit> {
  const now = new Date().toISOString();
  const created: Outfit = {
    id,
    name: input.name.trim(),
    description: (input.description ?? '').trim(),
    occasion: input.occasion,
    canvasBackground: input.canvasBackground,
    layers: input.layers,
    isFavorite: false,
    wornCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  const outfits = readOutfits();
  writeOutfits([created, ...outfits]);
  return created;
}

export async function updateOutfitRecord(
  id: string,
  patch: UpdateOutfitInput
): Promise<Outfit | null> {
  const outfits = readOutfits();
  const existing = outfits.find((o) => o.id === id);
  if (!existing) return null;

  const updated: Outfit = {
    ...existing,
    name: patch.name !== undefined ? patch.name.trim() : existing.name,
    description:
      patch.description !== undefined
        ? patch.description.trim()
        : existing.description,
    occasion: patch.occasion ?? existing.occasion,
    canvasBackground: patch.canvasBackground ?? existing.canvasBackground,
    layers: patch.layers ?? existing.layers,
    isFavorite: patch.isFavorite ?? existing.isFavorite,
    wornCount: patch.wornCount ?? existing.wornCount,
    updatedAt: new Date().toISOString(),
  };

  writeOutfits(outfits.map((o) => (o.id === id ? updated : o)));
  return updated;
}

export async function deleteOutfitRecord(id: string): Promise<void> {
  const outfits = readOutfits();
  writeOutfits(outfits.filter((o) => o.id !== id));
}
