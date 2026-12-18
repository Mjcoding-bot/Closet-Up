import * as SQLite from 'expo-sqlite';
import {
  CabinetSection,
  ClothingCategory,
  ClothingItem,
  CreateClothingItemInput,
  CreateOutfitInput,
  defaultCabinetSectionForCategory,
  Outfit,
  OutfitLayer,
  OutfitOccasion,
  UpdateClothingItemInput,
  UpdateOutfitInput,
  UserPreferences,
} from '@/types/wardrobe';

const DB_NAME = 'closet-up.db';

interface ClothingItemRow {
  id: string;
  name: string;
  category: string;
  cabinet_section: string;
  compartment_id?: string | null;
  garment_type: string;
  primary_color: string;
  seasons_json: string;
  occasions_json: string;
  image_uri: string;
  original_image_uri?: string | null;
  cutout_image_uri?: string | null;
  transparent_cutout_uri?: string | null;
  notes: string;
  is_favorite: number;
  sort_order?: number | null;
  created_at: string;
  updated_at: string;
}

interface PreferenceRow {
  key: string;
  value: string;
}

interface OutfitRow {
  id: string;
  name: string;
  description: string;
  occasion: string;
  canvas_background: string;
  layers_json: string;
  is_favorite: number;
  worn_count: number;
  created_at: string;
  updated_at: string;
}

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

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS clothing_items (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          category TEXT NOT NULL,
          cabinet_section TEXT NOT NULL,
          garment_type TEXT NOT NULL DEFAULT '',
          primary_color TEXT NOT NULL DEFAULT '',
          seasons_json TEXT NOT NULL DEFAULT '[]',
          occasions_json TEXT NOT NULL DEFAULT '[]',
          image_uri TEXT NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          is_favorite INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_clothing_items_created_at
          ON clothing_items (created_at DESC);

        CREATE INDEX IF NOT EXISTS idx_clothing_items_section
          ON clothing_items (cabinet_section);

        CREATE TABLE IF NOT EXISTS app_preferences (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS outfits (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          occasion TEXT NOT NULL DEFAULT 'Everyday',
          canvas_background TEXT NOT NULL DEFAULT '#FFFFFF',
          layers_json TEXT NOT NULL DEFAULT '[]',
          is_favorite INTEGER NOT NULL DEFAULT 0,
          worn_count INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_outfits_created_at
          ON outfits (created_at DESC);
      `);
      // Safe schema migrations for existing SQLite databases
      try {
        await db.execAsync(
          'ALTER TABLE clothing_items ADD COLUMN original_image_uri TEXT;'
        );
      } catch {
        // Column already exists
      }
      try {
        await db.execAsync(
          'ALTER TABLE clothing_items ADD COLUMN cutout_image_uri TEXT;'
        );
      } catch {
        // Column already exists
      }
      try {
        await db.execAsync(
          'ALTER TABLE clothing_items ADD COLUMN transparent_cutout_uri TEXT;'
        );
      } catch {
        // Column already exists
      }
      try {
        await db.execAsync(
          'ALTER TABLE clothing_items ADD COLUMN sort_order INTEGER;'
        );
      } catch {
        // Column already exists
      }
      try {
        await db.execAsync(
          'ALTER TABLE clothing_items ADD COLUMN compartment_id TEXT;'
        );
      } catch {
        // Column already exists
      }
      return db;
    })();
  }
  return dbPromise;
}

function safeParseStringArray(json: string): string[] {
  try {
    const parsed: unknown = JSON.parse(json);
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is string => typeof v === 'string');
    }
    return [];
  } catch {
    return [];
  }
}

function mapRowToClothingItem(row: ClothingItemRow): ClothingItem {
  return {
    id: row.id,
    name: row.name,
    category: row.category as ClothingCategory,
    cabinetSection: row.cabinet_section as CabinetSection,
    compartmentId: row.compartment_id ?? undefined,
    garmentType: row.garment_type,
    primaryColor: row.primary_color,
    seasons: safeParseStringArray(row.seasons_json),
    occasions: safeParseStringArray(row.occasions_json),
    imageUri: row.image_uri,
    originalImageUri: row.original_image_uri ?? undefined,
    cutoutImageUri: row.cutout_image_uri ?? undefined,
    transparentCutoutUri: row.transparent_cutout_uri ?? undefined,
    notes: row.notes,
    isFavorite: row.is_favorite === 1,
    sortOrder:
      typeof row.sort_order === 'number' ? row.sort_order : undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function generateItemId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `item_${Date.now()}_${rand}`;
}

export async function listClothingItems(): Promise<ClothingItem[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ClothingItemRow>(
    'SELECT * FROM clothing_items ORDER BY CASE WHEN sort_order IS NULL THEN 1 ELSE 0 END, sort_order ASC, created_at DESC'
  );
  return rows.map(mapRowToClothingItem);
}

export async function getClothingItemById(
  id: string
): Promise<ClothingItem | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<ClothingItemRow>(
    'SELECT * FROM clothing_items WHERE id = ?',
    [id]
  );
  return row ? mapRowToClothingItem(row) : null;
}

export async function insertClothingItem(
  id: string,
  input: CreateClothingItemInput
): Promise<ClothingItem> {
  const db = await getDb();
  const now = new Date().toISOString();
  const section =
    input.cabinetSection ?? defaultCabinetSectionForCategory(input.category);

  const originalUri = input.originalImageUri ?? input.imageUri;
  const cutoutUri = input.cutoutImageUri ?? null;
  const transparentUri = input.transparentCutoutUri ?? null;

  await db.runAsync(
    `INSERT INTO clothing_items (
      id, name, category, cabinet_section, garment_type, primary_color,
      seasons_json, occasions_json, image_uri, original_image_uri,
      cutout_image_uri, transparent_cutout_uri,
      notes, is_favorite, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    [
      id,
      input.name.trim(),
      input.category,
      section,
      (input.garmentType ?? input.category).trim(),
      input.primaryColor.trim(),
      JSON.stringify(input.seasons),
      JSON.stringify(input.occasions),
      input.imageUri,
      originalUri,
      cutoutUri,
      transparentUri,
      (input.notes ?? '').trim(),
      now,
      now,
    ]
  );

  return {
    id,
    name: input.name.trim(),
    category: input.category,
    cabinetSection: section,
    garmentType: (input.garmentType ?? input.category).trim(),
    primaryColor: input.primaryColor.trim(),
    seasons: input.seasons,
    occasions: input.occasions,
    imageUri: input.imageUri,
    originalImageUri: originalUri,
    cutoutImageUri: cutoutUri ?? undefined,
    transparentCutoutUri: transparentUri ?? undefined,
    notes: (input.notes ?? '').trim(),
    isFavorite: false,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateClothingItemRecord(
  id: string,
  patch: UpdateClothingItemInput
): Promise<ClothingItem | null> {
  const existing = await getClothingItemById(id);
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

  const db = await getDb();
  await db.runAsync(
    `UPDATE clothing_items
     SET name = ?, category = ?, cabinet_section = ?, compartment_id = ?, garment_type = ?,
         primary_color = ?, seasons_json = ?, occasions_json = ?,
         image_uri = ?, original_image_uri = ?, cutout_image_uri = ?,
         transparent_cutout_uri = ?, notes = ?, is_favorite = ?, sort_order = ?, updated_at = ?
     WHERE id = ?`,
    [
      updated.name,
      updated.category,
      updated.cabinetSection,
      updated.compartmentId ?? null,
      updated.garmentType,
      updated.primaryColor,
      JSON.stringify(updated.seasons),
      JSON.stringify(updated.occasions),
      updated.imageUri,
      updated.originalImageUri ?? null,
      updated.cutoutImageUri ?? null,
      updated.transparentCutoutUri ?? null,
      updated.notes,
      updated.isFavorite ? 1 : 0,
      updated.sortOrder ?? null,
      updated.updatedAt,
      id,
    ]
  );

  return updated;
}

export async function reorderClothingItemsByIds(
  orderedIds: string[]
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  for (let i = 0; i < orderedIds.length; i += 1) {
    await db.runAsync(
      'UPDATE clothing_items SET sort_order = ?, updated_at = ? WHERE id = ?',
      [i, now, orderedIds[i]]
    );
  }
}

export async function reorderClothingItemsInSection(
  section: CabinetSection,
  orderedIds: string[]
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  for (let i = 0; i < orderedIds.length; i += 1) {
    await db.runAsync(
      'UPDATE clothing_items SET sort_order = ?, updated_at = ? WHERE id = ? AND cabinet_section = ?',
      [i, now, orderedIds[i], section]
    );
  }
}

export async function deleteClothingItemRecord(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM clothing_items WHERE id = ?', [id]);
}

export async function loadPreferences(): Promise<UserPreferences> {
  const db = await getDb();
  const row = await db.getFirstAsync<PreferenceRow>(
    'SELECT key, value FROM app_preferences WHERE key = ?',
    ['user_preferences']
  );

  if (!row) {
    return DEFAULT_PREFERENCES;
  }

  try {
    const parsed = JSON.parse(row.value) as Partial<UserPreferences>;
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
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO app_preferences (key, value)
     VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    ['user_preferences', JSON.stringify(prefs)]
  );
  return prefs;
}

function safeParseLayers(json: string): OutfitLayer[] {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? (parsed as OutfitLayer[]) : [];
  } catch {
    return [];
  }
}

function mapRowToOutfit(row: OutfitRow): Outfit {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    occasion: (row.occasion || 'Everyday') as OutfitOccasion,
    canvasBackground: row.canvas_background || '#FFFFFF',
    layers: safeParseLayers(row.layers_json),
    isFavorite: row.is_favorite === 1,
    wornCount: row.worn_count ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function generateOutfitId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `outfit_${Date.now()}_${rand}`;
}

export async function listOutfits(): Promise<Outfit[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<OutfitRow>(
    'SELECT * FROM outfits ORDER BY created_at DESC'
  );
  return rows.map(mapRowToOutfit);
}

export async function insertOutfit(
  id: string,
  input: CreateOutfitInput
): Promise<Outfit> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.runAsync(
    `INSERT INTO outfits (
      id, name, description, occasion, canvas_background,
      layers_json, is_favorite, worn_count, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?)`,
    [
      id,
      input.name.trim(),
      (input.description ?? '').trim(),
      input.occasion,
      input.canvasBackground,
      JSON.stringify(input.layers),
      now,
      now,
    ]
  );

  return {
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
}

export async function updateOutfitRecord(
  id: string,
  patch: UpdateOutfitInput
): Promise<Outfit | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<OutfitRow>(
    'SELECT * FROM outfits WHERE id = ?',
    [id]
  );
  if (!row) return null;
  const existing = mapRowToOutfit(row);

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

  await db.runAsync(
    `UPDATE outfits
     SET name = ?, description = ?, occasion = ?, canvas_background = ?,
         layers_json = ?, is_favorite = ?, worn_count = ?, updated_at = ?
     WHERE id = ?`,
    [
      updated.name,
      updated.description,
      updated.occasion,
      updated.canvasBackground,
      JSON.stringify(updated.layers),
      updated.isFavorite ? 1 : 0,
      updated.wornCount,
      updated.updatedAt,
      id,
    ]
  );

  return updated;
}

export async function deleteOutfitRecord(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM outfits WHERE id = ?', [id]);
}
