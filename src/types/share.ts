import type { CabinetDesign } from '@/types/cabinetStudio';
import type { CabinetSection, ClothingCategory } from '@/types/wardrobe';

/**
 * Strictly sanitized public garment item — never includes private notes,
 * original unedited images, or internal account metadata.
 */
export interface PublicSharedItem {
  id: string;
  name: string;
  category: ClothingCategory;
  cabinetSection: CabinetSection;
  compartmentId?: string;
  primaryColor: string;
  seasons: string[];
  occasions: string[];
  imageUri: string;
  sortOrder?: number;
}

/**
 * Public read-only wardrobe snapshot served to visitors.
 */
export interface SharedClosetSnapshot {
  version: 1;
  displayName?: string;
  cabinetDesign: CabinetDesign;
  items: PublicSharedItem[];
  updatedAt: string;
}

/**
 * Owner's local sharing configuration stored in preferences.
 */
export interface ShareClosetState {
  enabled: boolean;
  token: string;
  /** Private owner-only secret required to update or revoke the public link */
  ownerKey: string;
  includeDisplayName: boolean;
  lastSyncedAt?: string;
}
