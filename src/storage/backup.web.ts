import { ClothingItem, Outfit, UserPreferences } from '@/types/wardrobe';

const ITEMS_KEY = 'closet_up_items_v1';
const OUTFITS_KEY = 'closet_up_outfits_v1';
const PREFS_KEY = 'closet_up_prefs_v1';

interface WardrobeBackupPayload {
  app: 'Closet Up';
  version: number;
  exportedAt: string;
  items: ClothingItem[];
  outfits: Outfit[];
  preferences?: Partial<UserPreferences>;
}

export interface BackupImportResult {
  importedItems: number;
  importedOutfits: number;
  cancelled?: boolean;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function exportWardrobeBackup(
  items: ClothingItem[],
  outfits: Outfit[],
  preferences: UserPreferences
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  const payload: WardrobeBackupPayload = {
    app: 'Closet Up',
    version: 1,
    exportedAt: new Date().toISOString(),
    items,
    outfits,
    preferences,
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `closet-up-backup-${dateStamp}.json`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export function pickAndImportWardrobeBackup(): Promise<BackupImportResult> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve({ importedItems: 0, importedOutfits: 0, cancelled: true });
      return;
    }

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve({ importedItems: 0, importedOutfits: 0, cancelled: true });
        return;
      }

      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as Partial<WardrobeBackupPayload>;

        if (
          !parsed ||
          (!Array.isArray(parsed.items) && !Array.isArray(parsed.outfits))
        ) {
          reject(new Error('Invalid Closet Up backup file.'));
          return;
        }

        const incomingItems = Array.isArray(parsed.items) ? parsed.items : [];
        const incomingOutfits = Array.isArray(parsed.outfits)
          ? parsed.outfits
          : [];

        // Merge cleanly by id so existing pieces are preserved and matching IDs update
        const existingItems = readJson<ClothingItem[]>(ITEMS_KEY, []);
        const itemMap = new Map<string, ClothingItem>();
        for (const item of existingItems) {
          itemMap.set(item.id, item);
        }
        for (const item of incomingItems) {
          if (item && typeof item.id === 'string' && typeof item.name === 'string') {
            itemMap.set(item.id, item);
          }
        }
        window.localStorage.setItem(
          ITEMS_KEY,
          JSON.stringify(Array.from(itemMap.values()))
        );

        const existingOutfits = readJson<Outfit[]>(OUTFITS_KEY, []);
        const outfitMap = new Map<string, Outfit>();
        for (const outfit of existingOutfits) {
          outfitMap.set(outfit.id, outfit);
        }
        for (const outfit of incomingOutfits) {
          if (
            outfit &&
            typeof outfit.id === 'string' &&
            typeof outfit.name === 'string'
          ) {
            outfitMap.set(outfit.id, outfit);
          }
        }
        window.localStorage.setItem(
          OUTFITS_KEY,
          JSON.stringify(Array.from(outfitMap.values()))
        );

        if (parsed.preferences && typeof parsed.preferences === 'object') {
          const existingPrefs = readJson<Partial<UserPreferences>>(
            PREFS_KEY,
            {}
          );
          window.localStorage.setItem(
            PREFS_KEY,
            JSON.stringify({ ...existingPrefs, ...parsed.preferences })
          );
        }

        resolve({
          importedItems: incomingItems.length,
          importedOutfits: incomingOutfits.length,
        });
      } catch (err) {
        reject(
          err instanceof Error
            ? err
            : new Error('Could not read the selected backup file.')
        );
      }
    };

    input.oncancel = () => {
      resolve({ importedItems: 0, importedOutfits: 0, cancelled: true });
    };

    input.click();
  });
}
