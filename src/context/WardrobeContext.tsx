import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  DEFAULT_PREFERENCES,
  deleteClothingItemRecord,
  deleteOutfitRecord,
  generateItemId,
  generateOutfitId,
  insertClothingItem,
  insertOutfit,
  listClothingItems,
  listOutfits,
  loadPreferences,
  reorderClothingItemsByIds,
  reorderClothingItemsInSection,
  savePreferences,
  updateClothingItemRecord,
  updateOutfitRecord,
} from '@/storage/database';
import {
  deleteClothingImage,
  getWardrobeStorageBytes,
  persistClothingImage,
} from '@/storage/imageStorage';
import {
  CabinetSection,
  ClothingItem,
  CreateClothingItemInput,
  CreateOutfitInput,
  Outfit,
  UpdateClothingItemInput,
  UpdateOutfitInput,
  UserPreferences,
} from '@/types/wardrobe';

interface WardrobeContextValue {
  items: ClothingItem[];
  outfits: Outfit[];
  preferences: UserPreferences;
  storageBytes: number;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  addItem: (input: CreateClothingItemInput) => Promise<ClothingItem>;
  addItemsBatch: (inputs: CreateClothingItemInput[]) => Promise<ClothingItem[]>;
  updateItem: (
    id: string,
    patch: UpdateClothingItemInput
  ) => Promise<ClothingItem | null>;
  removeItem: (id: string) => Promise<void>;
  reorderSectionItems: (
    section: CabinetSection,
    orderedIds: string[]
  ) => Promise<void>;
  reorderItemsByIds: (orderedIds: string[]) => Promise<void>;
  moveItemToCompartment: (
    itemId: string,
    compartmentId: string
  ) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  addOutfit: (input: CreateOutfitInput) => Promise<Outfit>;
  updateOutfit: (
    id: string,
    patch: UpdateOutfitInput
  ) => Promise<Outfit | null>;
  removeOutfit: (id: string) => Promise<void>;
  toggleOutfitFavorite: (id: string) => Promise<void>;
  logOutfitWear: (id: string) => Promise<void>;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
}

const WardrobeContext = createContext<WardrobeContextValue | null>(null);

export function WardrobeProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ClothingItem[]>([]);
  const [outfits, setOutfits] = useState<Outfit[]>([]);
  const [preferences, setPreferences] =
    useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [storageBytes, setStorageBytes] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refreshStorage = useCallback(async () => {
    const bytes = await getWardrobeStorageBytes();
    setStorageBytes(bytes);
  }, []);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const [loadedItems, loadedOutfits, loadedPrefs, bytes] =
        await Promise.all([
          listClothingItems(),
          listOutfits(),
          loadPreferences(),
          getWardrobeStorageBytes(),
        ]);
      setItems(loadedItems);
      setOutfits(loadedOutfits);
      setPreferences(loadedPrefs);
      setStorageBytes(bytes);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load your wardrobe.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      try {
        const [loadedItems, loadedOutfits, loadedPrefs, bytes] =
          await Promise.all([
            listClothingItems(),
            listOutfits(),
            loadPreferences(),
            getWardrobeStorageBytes(),
          ]);
        if (!cancelled) {
          setItems(loadedItems);
          setOutfits(loadedOutfits);
          setPreferences(loadedPrefs);
          setStorageBytes(bytes);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : 'Unable to load your wardrobe.';
          setError(message);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const addItem = useCallback(
    async (input: CreateClothingItemInput): Promise<ClothingItem> => {
      const id = generateItemId();
      const persistedUri = await persistClothingImage(input.imageUri, id);
      const persistedOriginal =
        input.originalImageUri && input.originalImageUri !== input.imageUri
          ? await persistClothingImage(input.originalImageUri, `${id}_orig`)
          : persistedUri;
      const persistedCutout = input.cutoutImageUri
        ? input.cutoutImageUri === input.imageUri
          ? persistedUri
          : await persistClothingImage(input.cutoutImageUri, `${id}_cut`)
        : undefined;
      const persistedTransparent = input.transparentCutoutUri
        ? input.transparentCutoutUri === input.imageUri
          ? persistedUri
          : await persistClothingImage(input.transparentCutoutUri, `${id}_tr`)
        : undefined;

      const created = await insertClothingItem(id, {
        ...input,
        imageUri: persistedUri,
        originalImageUri: persistedOriginal,
        cutoutImageUri: persistedCutout,
        transparentCutoutUri: persistedTransparent,
      });
      setItems((prev) => [created, ...prev]);
      void refreshStorage();
      return created;
    },
    [refreshStorage]
  );

  const addItemsBatch = useCallback(
    async (inputs: CreateClothingItemInput[]): Promise<ClothingItem[]> => {
      const createdItems: ClothingItem[] = [];
      for (const input of inputs) {
        const id = generateItemId();
        const persistedUri = await persistClothingImage(input.imageUri, id);
        const persistedOriginal =
          input.originalImageUri && input.originalImageUri !== input.imageUri
            ? await persistClothingImage(input.originalImageUri, `${id}_orig`)
            : persistedUri;
        const persistedCutout = input.cutoutImageUri
          ? input.cutoutImageUri === input.imageUri
            ? persistedUri
            : await persistClothingImage(input.cutoutImageUri, `${id}_cut`)
          : undefined;
        const persistedTransparent = input.transparentCutoutUri
          ? input.transparentCutoutUri === input.imageUri
            ? persistedUri
            : await persistClothingImage(input.transparentCutoutUri, `${id}_tr`)
          : undefined;

        const created = await insertClothingItem(id, {
          ...input,
          imageUri: persistedUri,
          originalImageUri: persistedOriginal,
          cutoutImageUri: persistedCutout,
          transparentCutoutUri: persistedTransparent,
        });
        createdItems.push(created);
      }
      setItems((prev) => [...createdItems.reverse(), ...prev]);
      void refreshStorage();
      return createdItems;
    },
    [refreshStorage]
  );

  const updateItem = useCallback(
    async (
      id: string,
      patch: UpdateClothingItemInput
    ): Promise<ClothingItem | null> => {
      const updated = await updateClothingItemRecord(id, patch);
      if (updated) {
        setItems((prev) =>
          prev.map((item) => (item.id === id ? updated : item))
        );
      }
      return updated;
    },
    []
  );

  const removeItem = useCallback(
    async (id: string): Promise<void> => {
      const target = items.find((item) => item.id === id);
      await deleteClothingItemRecord(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      if (target) {
        await deleteClothingImage(target.imageUri);
        void refreshStorage();
      }
    },
    [items, refreshStorage]
  );

  const reorderSectionItems = useCallback(
    async (section: CabinetSection, orderedIds: string[]): Promise<void> => {
      const orderMap = new Map<string, number>();
      orderedIds.forEach((id, index) => {
        orderMap.set(id, index);
      });

      setItems((prev) => {
        const updated = prev.map((item) => {
          if (item.cabinetSection !== section) return item;
          const nextOrder = orderMap.get(item.id);
          if (nextOrder === undefined) return item;
          return { ...item, sortOrder: nextOrder };
        });

        return [...updated].sort((a, b) => {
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
      });

      await reorderClothingItemsInSection(section, orderedIds);
    },
    []
  );

  const reorderItemsByIds = useCallback(
    async (orderedIds: string[]): Promise<void> => {
      const orderMap = new Map<string, number>();
      orderedIds.forEach((id, index) => {
        orderMap.set(id, index);
      });

      setItems((prev) => {
        const updated = prev.map((item) => {
          const nextOrder = orderMap.get(item.id);
          if (nextOrder === undefined) return item;
          return { ...item, sortOrder: nextOrder };
        });

        return [...updated].sort((a, b) => {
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
      });

      await reorderClothingItemsByIds(orderedIds);
    },
    []
  );

  const moveItemToCompartment = useCallback(
    async (itemId: string, compartmentId: string): Promise<void> => {
      setItems((prev) =>
        prev.map((item) =>
          item.id === itemId ? { ...item, compartmentId } : item
        )
      );
      await updateClothingItemRecord(itemId, { compartmentId });
    },
    []
  );

  const toggleFavorite = useCallback(
    async (id: string): Promise<void> => {
      const target = items.find((item) => item.id === id);
      if (!target) {
        return;
      }
      await updateItem(id, { isFavorite: !target.isFavorite });
    },
    [items, updateItem]
  );

  const addOutfit = useCallback(
    async (input: CreateOutfitInput): Promise<Outfit> => {
      const id = generateOutfitId();
      const created = await insertOutfit(id, input);
      setOutfits((prev) => [created, ...prev]);
      return created;
    },
    []
  );

  const updateOutfit = useCallback(
    async (id: string, patch: UpdateOutfitInput): Promise<Outfit | null> => {
      const updated = await updateOutfitRecord(id, patch);
      if (updated) {
        setOutfits((prev) => prev.map((o) => (o.id === id ? updated : o)));
      }
      return updated;
    },
    []
  );

  const removeOutfit = useCallback(async (id: string): Promise<void> => {
    await deleteOutfitRecord(id);
    setOutfits((prev) => prev.filter((o) => o.id !== id));
  }, []);

  const toggleOutfitFavorite = useCallback(
    async (id: string): Promise<void> => {
      const target = outfits.find((o) => o.id === id);
      if (!target) return;
      await updateOutfit(id, { isFavorite: !target.isFavorite });
    },
    [outfits, updateOutfit]
  );

  const logOutfitWear = useCallback(
    async (id: string): Promise<void> => {
      const target = outfits.find((o) => o.id === id);
      if (!target) return;
      await updateOutfit(id, { wornCount: target.wornCount + 1 });
    },
    [outfits, updateOutfit]
  );

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>): Promise<void> => {
      const next: UserPreferences = {
        ...preferences,
        ...patch,
      };
      setPreferences(next);
      await savePreferences(next);
    },
    [preferences]
  );

  const value = useMemo<WardrobeContextValue>(
    () => ({
      items,
      outfits,
      preferences,
      storageBytes,
      isLoading,
      error,
      refresh,
      addItem,
      addItemsBatch,
      updateItem,
      removeItem,
      reorderSectionItems,
      reorderItemsByIds,
      moveItemToCompartment,
      toggleFavorite,
      addOutfit,
      updateOutfit,
      removeOutfit,
      toggleOutfitFavorite,
      logOutfitWear,
      updatePreferences,
    }),
    [
      items,
      outfits,
      preferences,
      storageBytes,
      isLoading,
      error,
      refresh,
      addItem,
      addItemsBatch,
      updateItem,
      removeItem,
      reorderSectionItems,
      reorderItemsByIds,
      moveItemToCompartment,
      toggleFavorite,
      addOutfit,
      updateOutfit,
      removeOutfit,
      toggleOutfitFavorite,
      logOutfitWear,
      updatePreferences,
    ]
  );

  return (
    <WardrobeContext.Provider value={value}>
      {children}
    </WardrobeContext.Provider>
  );
}

export function useWardrobe(): WardrobeContextValue {
  const ctx = useContext(WardrobeContext);
  if (!ctx) {
    throw new Error('useWardrobe must be used inside a WardrobeProvider');
  }
  return ctx;
}
