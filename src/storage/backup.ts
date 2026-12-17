import { ClothingItem, Outfit, UserPreferences } from '@/types/wardrobe';

export interface BackupImportResult {
  importedItems: number;
  importedOutfits: number;
  cancelled?: boolean;
}

export async function exportWardrobeBackup(
  _items: ClothingItem[],
  _outfits: Outfit[],
  _preferences: UserPreferences
): Promise<boolean> {
  return false;
}

export async function pickAndImportWardrobeBackup(): Promise<BackupImportResult> {
  return { importedItems: 0, importedOutfits: 0, cancelled: true };
}
