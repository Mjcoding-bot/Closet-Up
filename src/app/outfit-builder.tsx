import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  GestureResponderEvent,
  LayoutChangeEvent,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FilterChip } from '@/components/FilterChip';
import {
  MannequinLayerTransform,
  MannequinPreview,
} from '@/components/MannequinPreview';
import { OutfitCanvasPreview } from '@/components/OutfitCanvasPreview';
import { useWardrobe } from '@/context/WardrobeContext';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import {
  CabinetSection,
  CANVAS_SURFACES,
  CARD_SURFACE_COLORS,
  ClothingItem,
  OUTFIT_OCCASIONS,
  OutfitLayer,
  OutfitOccasion,
} from '@/types/wardrobe';
import { generateTransparentCutout } from '@/utils/backgroundRemoval';
import {
  getDropHintForItem,
  resolveGarmentLayerRole,
} from '@/utils/garmentLayers';

type BuilderMode = 'flatlay' | 'mannequin';

type WardrobeTabId = 'all' | CabinetSection;

const CABINET_TABS: { id: WardrobeTabId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'hanging', label: 'Tops' },
  { id: 'shelves', label: 'Bottoms' },
  { id: 'shoes', label: 'Shoes' },
  { id: 'drawer', label: 'Drawer' },
];

interface BuilderSnapshot {
  layers: OutfitLayer[];
  canvasBackground: string;
}

interface ActiveWardrobeDrag {
  item: ClothingItem;
  x: number;
  y: number;
  isOverDropZone: boolean;
}

function getSmartPosition(
  item: ClothingItem,
  existingLayers: OutfitLayer[]
): { x: number; y: number } {
  const count = existingLayers.length;
  const jitterX = ((count % 3) - 1) * 0.04;
  const jitterY = (Math.floor(count / 3) % 2) * 0.04;

  switch (item.category) {
    case 'Outerwear':
      return { x: 0.28 + jitterX, y: 0.3 + jitterY };
    case 'Tops':
    case 'Knitwear':
    case 'Dresses': {
      const hasUpperLeft = existingLayers.some((l) => l.x < 0.45 && l.y < 0.48);
      return hasUpperLeft
        ? { x: 0.72 + jitterX, y: 0.3 + jitterY }
        : { x: 0.3 + jitterX, y: 0.3 + jitterY };
    }
    case 'Bottoms':
      return { x: 0.3 + jitterX, y: 0.72 + jitterY };
    case 'Shoes':
      return { x: 0.73 + jitterX, y: 0.76 + jitterY };
    case 'Bags':
    case 'Accessories':
      return { x: 0.74 + jitterX, y: 0.56 + jitterY };
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getReplacementSlot(
  item: ClothingItem
): 'top' | 'bottoms' | 'footwear' | 'accessories' {
  const role = resolveGarmentLayerRole(item);
  switch (role) {
    case 'innerwear':
    case 'midlayer':
    case 'outerwear':
      return 'top';
    case 'bottoms':
      return 'bottoms';
    case 'footwear':
      return 'footwear';
    case 'accessories':
      return 'accessories';
  }
}

function createLayerId(): string {
  return `layer_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export default function OutfitBuilderScreen() {
  const params = useLocalSearchParams<{ outfitId?: string }>();
  const { items, outfits, updateItem, addOutfit, updateOutfit, removeOutfit } =
    useWardrobe();

  const existingOutfit = useMemo(
    () =>
      params.outfitId
        ? outfits.find((o) => o.id === params.outfitId) ?? null
        : null,
    [outfits, params.outfitId]
  );

  const [builderMode, setBuilderMode] = useState<BuilderMode>('mannequin');
  const [layers, setLayers] = useState<OutfitLayer[]>(
    () => existingOutfit?.layers ?? []
  );
  const [canvasBackground, setCanvasBackground] = useState<string>(
    () => existingOutfit?.canvasBackground ?? CANVAS_SURFACES[0].color
  );
  const [history, setHistory] = useState<BuilderSnapshot[]>([]);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    () => existingOutfit?.layers?.[0]?.layerId ?? null
  );
  const [lastUpdatedItemId, setLastUpdatedItemId] = useState<string | null>(
    null
  );
  const [activeCabinetTab, setActiveCabinetTab] =
    useState<WardrobeTabId>('all');
  const [canvasSize, setCanvasSize] = useState({ width: 340, height: 400 });
  const [isDraggingLayer, setIsDraggingLayer] = useState(false);

  // Wardrobe -> Preview drag-and-drop state
  const [wardrobeDrag, setWardrobeDrag] = useState<ActiveWardrobeDrag | null>(
    null
  );
  const rootContainerRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const previewStageRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const rootOffsetRef = useRef({ x: 0, y: 0 });
  const dropZoneRectRef = useRef({ x: 0, y: 0, width: 0, height: 0 });

  // Save / Edit Outfit modal state
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [outfitName, setOutfitName] = useState(existingOutfit?.name ?? '');
  const [outfitDescription, setOutfitDescription] = useState(
    existingOutfit?.description ?? ''
  );
  const [outfitOccasion, setOutfitOccasion] = useState<OutfitOccasion>(
    existingOutfit?.occasion ?? 'Work'
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isFullViewOpen, setIsFullViewOpen] = useState(false);

  const itemsById = useMemo(() => {
    const map: Record<string, ClothingItem> = {};
    for (const item of items) {
      map[item.id] = item;
    }
    return map;
  }, [items]);

  const cabinetItems = useMemo(
    () =>
      activeCabinetTab === 'all'
        ? items
        : items.filter((i) => i.cabinetSection === activeCabinetTab),
    [items, activeCabinetTab]
  );

  const selectedLayer = useMemo(
    () => layers.find((l) => l.layerId === selectedLayerId) ?? null,
    [layers, selectedLayerId]
  );

  const selectedItem = selectedLayer ? itemsById[selectedLayer.itemId] : null;

  const placedItems = useMemo(
    () =>
      layers
        .map((l) => itemsById[l.itemId])
        .filter((i): i is ClothingItem => Boolean(i)),
    [layers, itemsById]
  );

  const placedItemIds = useMemo(
    () => new Set(layers.map((l) => l.itemId)),
    [layers]
  );

  const mannequinTransformsByItemId = useMemo(() => {
    const map: Record<string, MannequinLayerTransform> = {};
    for (const layer of layers) {
      map[layer.itemId] = {
        offsetX: layer.mannequinOffsetX ?? 0,
        offsetY: layer.mannequinOffsetY ?? 0,
        scale: layer.mannequinScale ?? 1,
      };
    }
    return map;
  }, [layers]);

  // Lazily generate & permanently cache transparent cutouts for existing wardrobe
  // items that were imported before transparentCutoutUri existed.
  const [transparentUrisById, setTransparentUrisById] = useState<
    Record<string, string>
  >({});
  const pendingCutoutIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    let cancelled = false;
    const itemsNeedingCutout = placedItems.filter(
      (item) =>
        !item.transparentCutoutUri &&
        !pendingCutoutIdsRef.current.has(item.id)
    );

    itemsNeedingCutout.forEach((item) => {
      pendingCutoutIdsRef.current.add(item.id);
      const sourceUri = item.originalImageUri ?? item.imageUri;
      void generateTransparentCutout(sourceUri).then((result) => {
        if (cancelled) return;
        if (result.removed && result.uri) {
          setTransparentUrisById((prev) => ({
            ...prev,
            [item.id]: result.uri,
          }));
          void updateItem(item.id, { transparentCutoutUri: result.uri });
        }
      });
    });

    return () => {
      cancelled = true;
    };
  }, [placedItems, updateItem]);

  const navigateBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/outfits');
    }
  };

  const pushHistory = () => {
    setHistory((prev) => [...prev.slice(-24), { layers, canvasBackground }]);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setLayers(previous.layers);
    setCanvasBackground(previous.canvasBackground);
    if (
      selectedLayerId &&
      !previous.layers.some((l) => l.layerId === selectedLayerId)
    ) {
      setSelectedLayerId(previous.layers[0]?.layerId ?? null);
    }
  };

  const handleSelectSurface = (color: string) => {
    if (color === canvasBackground) return;
    pushHistory();
    setCanvasBackground(color);
  };

  /**
   * Smart category-aware placement / replacement:
   * - If the exact item is already placed, selects it.
   * - If a garment in the same anatomical slot (e.g. Top, Bottoms, Shoes, Outerwear, Accessory)
   *   is already in the outfit (or if the user tapped a Selected tray slot of the same category),
   *   replaces that garment cleanly while preserving Flat Lay position.
   * - Otherwise adds it as a new layer.
   */
  const applyGarmentToOutfit = (
    item: ClothingItem,
    preferSelectedSlotReplacement: boolean
  ) => {
    const alreadyPlaced = layers.find((l) => l.itemId === item.id);
    if (alreadyPlaced) {
      setSelectedLayerId(alreadyPlaced.layerId);
      setLastUpdatedItemId(item.id);
      return;
    }

    const incomingSlot = getReplacementSlot(item);

    // Replace within the same anatomical body slot (e.g. swapping a tee for a hoodie replaces the top)
    let layerToReplace: OutfitLayer | undefined;
    if (preferSelectedSlotReplacement && selectedLayer && selectedItem) {
      if (getReplacementSlot(selectedItem) === incomingSlot) {
        layerToReplace = selectedLayer;
      }
    }

    if (!layerToReplace) {
      layerToReplace = layers.find((l) => {
        const existingItem = itemsById[l.itemId];
        if (!existingItem) return false;
        return getReplacementSlot(existingItem) === incomingSlot;
      });
    }

    pushHistory();
    setLastUpdatedItemId(item.id);

    if (layerToReplace) {
      const nextLayerId = layerToReplace.layerId;
      setLayers((prev) =>
        prev.map((l) =>
          l.layerId === nextLayerId
            ? {
                ...l,
                itemId: item.id,
                mannequinOffsetX: 0,
                mannequinOffsetY: 0,
                mannequinScale: 1,
              }
            : l
        )
      );
      setSelectedLayerId(nextLayerId);
      return;
    }

    const pos = getSmartPosition(item, layers);
    const maxZ = layers.reduce((acc, l) => Math.max(acc, l.zIndex), 0);
    const newLayer: OutfitLayer = {
      layerId: createLayerId(),
      itemId: item.id,
      x: pos.x,
      y: pos.y,
      scale: 1,
      rotation: 0,
      zIndex: maxZ + 1,
    };
    setLayers((prev) => [...prev, newLayer]);
    setSelectedLayerId(newLayer.layerId);
  };

  const handleSelectTrayLayer = (layer: OutfitLayer, item: ClothingItem) => {
    setSelectedLayerId(layer.layerId);
    // Switch wardrobe panel to the matching cabinet section for instant 1-tap swapping
    setActiveCabinetTab(item.cabinetSection);
  };

  const handleRemoveLayerById = (layerId: string) => {
    pushHistory();
    setLayers((prev) => {
      const next = prev.filter((l) => l.layerId !== layerId);
      if (selectedLayerId === layerId) {
        setSelectedLayerId(next[0]?.layerId ?? null);
      }
      return next;
    });
  };

  const handleScaleSelected = (delta: number) => {
    if (!selectedLayerId) return;
    pushHistory();
    setLayers((prev) =>
      prev.map((l) =>
        l.layerId === selectedLayerId
          ? {
              ...l,
              scale: clamp(Number((l.scale + delta).toFixed(2)), 0.55, 1.6),
            }
          : l
      )
    );
  };

  const handleRotateSelected = () => {
    if (!selectedLayerId) return;
    pushHistory();
    setLayers((prev) =>
      prev.map((l) =>
        l.layerId === selectedLayerId
          ? { ...l, rotation: (l.rotation + 10) % 360 }
          : l
      )
    );
  };

  const handleBringToFront = () => {
    if (!selectedLayerId) return;
    const maxZ = layers.reduce((acc, l) => Math.max(acc, l.zIndex), 0);
    pushHistory();
    setLayers((prev) =>
      prev.map((l) =>
        l.layerId === selectedLayerId ? { ...l, zIndex: maxZ + 1 } : l
      )
    );
  };

  const handleSelectCardColor = (color: string) => {
    if (!selectedLayerId) return;
    pushHistory();
    setLayers((prev) =>
      prev.map((l) =>
        l.layerId === selectedLayerId ? { ...l, cardColor: color } : l
      )
    );
  };

  // Flat-Lay 60fps gesture commit (commits once on release / wheel settle)
  const handleCommitFlatLayTransform = useCallback(
    (layerId: string, next: { x: number; y: number; scale: number }) => {
      setLayers((prev) => {
        setHistory((h) => [...h.slice(-24), { layers: prev, canvasBackground }]);
        return prev.map((l) =>
          l.layerId === layerId
            ? {
                ...l,
                x: clamp(next.x, 0.1, 0.9),
                y: clamp(next.y, 0.1, 0.9),
                scale: clamp(Number(next.scale.toFixed(2)), 0.55, 1.65),
              }
            : l
        );
      });
    },
    [canvasBackground]
  );

  // Mannequin 60fps gesture commit (commits once on release / wheel settle for zero lag)
  const handleSelectMannequinGarment = useCallback((itemId: string) => {
    setLayers((prev) => {
      const target = prev.find((l) => l.itemId === itemId);
      if (target) {
        setSelectedLayerId(target.layerId);
      }
      return prev;
    });
  }, []);

  const handleCommitMannequinTransform = useCallback(
    (itemId: string, transform: MannequinLayerTransform) => {
      setLayers((prev) => {
        setHistory((h) => [...h.slice(-24), { layers: prev, canvasBackground }]);
        return prev.map((l) =>
          l.itemId === itemId
            ? {
                ...l,
                mannequinOffsetX: transform.offsetX,
                mannequinOffsetY: transform.offsetY,
                mannequinScale: transform.scale,
              }
            : l
        );
      });
    },
    [canvasBackground]
  );

  // Wardrobe -> Preview drag-and-drop handlers
  const isPointInDropZone = (pageX: number, pageY: number): boolean => {
    const rect = dropZoneRectRef.current;
    if (rect.width <= 0 || rect.height <= 0) return false;
    // Generous 24px vertical forgiveness around the preview stage
    return (
      pageX >= rect.x - 12 &&
      pageX <= rect.x + rect.width + 12 &&
      pageY >= rect.y - 16 &&
      pageY <= rect.y + rect.height + 28
    );
  };

  const handleWardrobeDragStart = (
    item: ClothingItem,
    pageX: number,
    pageY: number
  ) => {
    rootContainerRef.current?.measureInWindow((rx, ry) => {
      rootOffsetRef.current = { x: rx, y: ry };
    });
    previewStageRef.current?.measureInWindow((px, py, pw, ph) => {
      dropZoneRectRef.current = { x: px, y: py, width: pw, height: ph };
    });

    setWardrobeDrag({
      item,
      x: pageX - rootOffsetRef.current.x,
      y: pageY - rootOffsetRef.current.y,
      isOverDropZone: isPointInDropZone(pageX, pageY),
    });
  };

  const handleWardrobeDragMove = (
    item: ClothingItem,
    pageX: number,
    pageY: number
  ) => {
    setWardrobeDrag({
      item,
      x: pageX - rootOffsetRef.current.x,
      y: pageY - rootOffsetRef.current.y,
      isOverDropZone: isPointInDropZone(pageX, pageY),
    });
  };

  const handleWardrobeDragEnd = (
    item: ClothingItem,
    pageX: number,
    pageY: number
  ) => {
    const droppedOnStage = isPointInDropZone(pageX, pageY);
    setWardrobeDrag(null);
    if (droppedOnStage) {
      applyGarmentToOutfit(item, false);
    }
  };

  const handleCanvasLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setCanvasSize({ width, height });
    }
  };

  const openSaveModal = () => {
    if (layers.length === 0) {
      setSaveError('Add at least one piece from your wardrobe first.');
      setIsSaveModalOpen(true);
      return;
    }
    setSaveError(null);
    setIsSaveModalOpen(true);
  };

  const handleConfirmSave = async () => {
    if (isSaving) return;
    if (layers.length === 0) {
      setSaveError('Add at least one piece from your wardrobe first.');
      return;
    }
    const trimmedName = outfitName.trim();
    if (!trimmedName) {
      setSaveError('Please enter a name for this outfit.');
      return;
    }

    try {
      setIsSaving(true);
      setSaveError(null);
      if (existingOutfit) {
        await updateOutfit(existingOutfit.id, {
          name: trimmedName,
          description: outfitDescription.trim(),
          occasion: outfitOccasion,
          canvasBackground,
          layers,
        });
      } else {
        await addOutfit({
          name: trimmedName,
          description: outfitDescription.trim(),
          occasion: outfitOccasion,
          canvasBackground,
          layers,
        });
      }
      setIsSaveModalOpen(false);
      navigateBack();
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteExistingOutfit = async () => {
    if (!existingOutfit) return;
    await removeOutfit(existingOutfit.id);
    setIsDeleteConfirmOpen(false);
    setIsSaveModalOpen(false);
    navigateBack();
  };

  const sortedLayers = useMemo(
    () => [...layers].sort((a, b) => a.zIndex - b.zIndex),
    [layers]
  );

  const isAnyDragActive = isDraggingLayer || wardrobeDrag !== null;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View ref={rootContainerRef} style={styles.rootWrap}>
        {/* Editorial Top Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Pressable
              onPress={navigateBack}
              accessibilityLabel="Back to Outfits"
              style={({ pressed }) => [
                styles.iconCircle,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name="arrow-left"
                size={19}
                color={colors.onSurface}
              />
            </Pressable>
            <Text style={styles.headerTitle}>Outfit Builder</Text>
          </View>

          <View style={styles.headerRight}>
            <Pressable
              onPress={handleUndo}
              disabled={history.length === 0}
              accessibilityLabel="Undo last change"
              style={({ pressed }) => [
                styles.iconCircle,
                history.length === 0 && styles.disabledCircle,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name="undo"
                size={18}
                color={history.length === 0 ? colors.oakWood : colors.onSurface}
              />
            </Pressable>

            <Pressable
              onPress={openSaveModal}
              style={({ pressed }) => [
                styles.savePill,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.savePillText}>
                {existingOutfit ? 'Update' : 'Save Outfit'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Scrollable Outfit Builder Body */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!isAnyDragActive}
        >
          {/* Mode Switcher (Flat Lay / Mannequin) + Angle Controls (Front / Side / Back) */}
          <View style={styles.modeBar}>
            <View style={styles.modeTabsLeft}>
              <Pressable
                onPress={() => setBuilderMode('flatlay')}
                style={[
                  styles.underlineTab,
                  builderMode === 'flatlay' && styles.underlineTabActive,
                ]}
              >
                <Text
                  style={[
                    styles.underlineTabText,
                    builderMode === 'flatlay' && styles.underlineTabTextActive,
                  ]}
                >
                  Flat Lay
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setBuilderMode('mannequin')}
                style={[
                  styles.underlineTab,
                  builderMode === 'mannequin' && styles.underlineTabActive,
                ]}
              >
                <Text
                  style={[
                    styles.underlineTabText,
                    builderMode === 'mannequin' &&
                      styles.underlineTabTextActive,
                  ]}
                >
                  Mannequin
                </Text>
              </Pressable>
            </View>

            {builderMode === 'flatlay' && (
              <View style={styles.swatchRow}>
                {CANVAS_SURFACES.map((surface) => {
                  const active = canvasBackground === surface.color;
                  return (
                    <Pressable
                      key={surface.id}
                      onPress={() => handleSelectSurface(surface.color)}
                      accessibilityLabel={`Canvas background ${surface.label}`}
                      style={[
                        styles.swatchButton,
                        { backgroundColor: surface.color },
                        active && styles.swatchButtonActive,
                      ]}
                    />
                  );
                })}
              </View>
            )}
          </View>

          {/* Main Outfit Preview Stage (Mannequin OR Flat Lay) */}
          <View ref={previewStageRef} style={styles.stageContainer}>
            {builderMode === 'mannequin' ? (
              <MannequinPreview
                items={placedItems}
                transformsByItemId={mannequinTransformsByItemId}
                angle="front"
                selectedItemId={selectedItem?.id ?? null}
                isDropTargetActive={Boolean(wardrobeDrag)}
                dropHintLabel={
                  wardrobeDrag ? getDropHintForItem(wardrobeDrag.item) : null
                }
                lastUpdatedItemId={lastUpdatedItemId}
                transparentUrisById={transparentUrisById}
                onOpenFullView={() => setIsFullViewOpen(true)}
                onSelectGarment={handleSelectMannequinGarment}
                onGestureActiveChange={setIsDraggingLayer}
                onCommitGarmentTransform={handleCommitMannequinTransform}
              />
            ) : (
              <View
                onLayout={handleCanvasLayout}
                style={[
                  styles.canvasBox,
                  { backgroundColor: canvasBackground },
                  wardrobeDrag && styles.canvasBoxDropActive,
                ]}
              >
                {/* Background tap target behind cards so clicking cards never deselects them */}
                <Pressable
                  onPress={() => setSelectedLayerId(null)}
                  style={StyleSheet.absoluteFill}
                  accessibilityLabel="Deselect piece"
                />

                {sortedLayers.length === 0 ? (
                  <View style={styles.emptyCanvasState} pointerEvents="none">
                    <View style={styles.emptyCanvasIcon}>
                      <MaterialCommunityIcons
                        name="layers-outline"
                        size={24}
                        color={colors.onSurfaceVariant}
                      />
                    </View>
                    <Text style={styles.emptyCanvasTitle}>
                      Compose Your Flat-Lay
                    </Text>
                    <Text style={styles.emptyCanvasSub}>
                      Tap or drag garments from your wardrobe below, then
                      reposition and resize them.
                    </Text>
                  </View>
                ) : (
                  sortedLayers.map((layer) => {
                    const item = itemsById[layer.itemId];
                    if (!item) return null;
                    return (
                      <DraggableGarmentLayer
                        key={layer.layerId}
                        layer={layer}
                        item={item}
                        transparentUri={
                          transparentUrisById[item.id] ??
                          item.transparentCutoutUri
                        }
                        canvasSize={canvasSize}
                        isSelected={layer.layerId === selectedLayerId}
                        onSelect={() => setSelectedLayerId(layer.layerId)}
                        onGestureActiveChange={setIsDraggingLayer}
                        onCommitTransform={(next) =>
                          handleCommitFlatLayTransform(layer.layerId, next)
                        }
                      />
                    );
                  })
                )}

                {!wardrobeDrag && (
                  <Pressable
                    onPress={() => setIsFullViewOpen(true)}
                    accessibilityLabel="Open full view"
                    style={({ pressed }) => [
                      styles.flatLayFullViewBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="arrow-expand"
                      size={16}
                      color={colors.onSurface}
                    />
                  </Pressable>
                )}

                {wardrobeDrag && (
                  <View style={styles.flatLayDropHint} pointerEvents="none">
                    <Text style={styles.flatLayDropHintText}>
                      {getDropHintForItem(wardrobeDrag.item)}
                    </Text>
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Interactive Selected Clothing Items Tray */}
          <View style={styles.selectedSection}>
            <View style={styles.selectedHeaderRow}>
              <Text style={styles.selectedTitle} numberOfLines={1}>
                {selectedItem
                  ? `Selected: ${selectedItem.name}`
                  : 'Selected Pieces'}
              </Text>
              {builderMode === 'flatlay' && selectedItem ? (
                <View style={styles.flatLayMiniControls}>
                  <Pressable
                    onPress={() => handleScaleSelected(-0.12)}
                    accessibilityLabel="Decrease size"
                    style={styles.miniControlCircle}
                  >
                    <MaterialCommunityIcons
                      name="minus"
                      size={14}
                      color={colors.onSurface}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => handleScaleSelected(0.12)}
                    accessibilityLabel="Increase size"
                    style={styles.miniControlCircle}
                  >
                    <MaterialCommunityIcons
                      name="plus"
                      size={14}
                      color={colors.onSurface}
                    />
                  </Pressable>
                  <Pressable
                    onPress={handleRotateSelected}
                    accessibilityLabel="Rotate piece"
                    style={styles.miniControlCircle}
                  >
                    <MaterialCommunityIcons
                      name="rotate-right"
                      size={14}
                      color={colors.onSurface}
                    />
                  </Pressable>
                  <Pressable
                    onPress={handleBringToFront}
                    accessibilityLabel="Bring to front"
                    style={styles.miniControlCircle}
                  >
                    <MaterialCommunityIcons
                      name="arrange-bring-forward"
                      size={14}
                      color={colors.onSurface}
                    />
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.swapHintText}>Tap piece to swap</Text>
              )}
            </View>

            {/* Per-Card Color Swatches in Flat Lay Mode */}
            {builderMode === 'flatlay' && selectedLayer && selectedItem && (
              <View style={styles.cardColorBar}>
                <Text style={styles.cardColorLabel}>Card Color</Text>
                <View style={styles.swatchRow}>
                  {CARD_SURFACE_COLORS.map((swatch) => {
                    const currentCardColor =
                      selectedLayer.cardColor ?? colors.surfaceContainer;
                    const active = currentCardColor === swatch.color;
                    return (
                      <Pressable
                        key={swatch.id}
                        onPress={() => handleSelectCardColor(swatch.color)}
                        accessibilityLabel={`Set ${selectedItem.name} card color to ${swatch.label}`}
                        style={[
                          styles.swatchButton,
                          { backgroundColor: swatch.color },
                          active && styles.swatchButtonActive,
                        ]}
                      />
                    );
                  })}
                </View>
              </View>
            )}

            {layers.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.selectedCardsRow}
              >
                {layers.map((layer) => {
                  const item = itemsById[layer.itemId];
                  if (!item) return null;
                  const isSelected = layer.layerId === selectedLayerId;

                  return (
                    <Pressable
                      key={layer.layerId}
                      onPress={() => handleSelectTrayLayer(layer, item)}
                      style={({ pressed }) => [
                        styles.selectedPieceCard,
                        isSelected && styles.selectedPieceCardActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.selectedPieceThumbWrap}>
                        <Image
                          source={{ uri: item.imageUri }}
                          style={styles.selectedPieceImg}
                          contentFit="cover"
                        />
                        {isSelected && (
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              handleRemoveLayerById(layer.layerId);
                            }}
                            accessibilityLabel={`Remove ${item.name} from outfit`}
                            style={styles.selectedRemoveBadge}
                            hitSlop={6}
                          >
                            <MaterialCommunityIcons
                              name="close"
                              size={11}
                              color={colors.onPrimary}
                            />
                          </Pressable>
                        )}
                      </View>
                      <Text
                        style={[
                          styles.selectedPieceName,
                          isSelected && styles.selectedPieceNameActive,
                        ]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <View style={styles.emptySelectedTray}>
                <Text style={styles.emptySelectedTrayText}>
                  No garments selected yet — tap or drag pieces from your
                  wardrobe below.
                </Text>
              </View>
            )}
          </View>

          {/* WARDROBE Selection Panel (Tap or Drag-and-Drop to Preview) */}
          <View style={styles.wardrobePanel}>
            <View style={styles.wardrobeHeader}>
              <Text style={styles.wardrobeHeading}>WARDROBE</Text>
              <View style={styles.wardrobeTabsRow}>
                {CABINET_TABS.map((tab) => {
                  const active = activeCabinetTab === tab.id;
                  return (
                    <Pressable
                      key={tab.id}
                      onPress={() => setActiveCabinetTab(tab.id)}
                      style={[
                        styles.wardrobeTab,
                        active && styles.wardrobeTabActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.wardrobeTabText,
                          active && styles.wardrobeTabTextActive,
                        ]}
                      >
                        {tab.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {cabinetItems.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                scrollEnabled={wardrobeDrag === null}
                contentContainerStyle={styles.wardrobeItemsRow}
              >
                {cabinetItems.map((item) => {
                  const isPlaced = placedItemIds.has(item.id);
                  const isBeingDragged = wardrobeDrag?.item.id === item.id;
                  return (
                    <DraggableWardrobeTile
                      key={item.id}
                      item={item}
                      isPlaced={isPlaced}
                      isBeingDragged={isBeingDragged}
                      onTap={() => applyGarmentToOutfit(item, true)}
                      onDragStart={(px, py) =>
                        handleWardrobeDragStart(item, px, py)
                      }
                      onDragMove={(px, py) =>
                        handleWardrobeDragMove(item, px, py)
                      }
                      onDragEnd={(px, py) =>
                        handleWardrobeDragEnd(item, px, py)
                      }
                    />
                  );
                })}
              </ScrollView>
            ) : (
              <View style={styles.wardrobeEmptyBox}>
                <Text style={styles.wardrobeEmptyText}>
                  No pieces in this section yet.
                </Text>
                <Pressable
                  onPress={() => router.push('/add-item')}
                  style={styles.wardrobeEmptyBtn}
                >
                  <Text style={styles.wardrobeEmptyBtnText}>
                    + Add Clothing
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        </ScrollView>

        {/* Floating Drag-and-Drop Garment Ghost */}
        {wardrobeDrag && (
          <View
            pointerEvents="none"
            style={[
              styles.dragGhostCard,
              wardrobeDrag.isOverDropZone && styles.dragGhostCardReady,
              {
                left: wardrobeDrag.x - 44,
                top: wardrobeDrag.y - 54,
              },
            ]}
          >
            <Image
              source={{ uri: wardrobeDrag.item.imageUri }}
              style={styles.dragGhostImage}
              contentFit="cover"
            />
          </View>
        )}
      </View>

      {/* In-App Editorial Save Outfit Modal */}
      <Modal
        visible={isSaveModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsSaveModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => {
            if (!isSaving) setIsSaveModalOpen(false);
          }}
        >
          <Pressable
            style={styles.modalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.modalTitle}>
              {existingOutfit ? 'Update Outfit' : 'Save Outfit'}
            </Text>
            <Text style={styles.modalSub}>
              {layers.length} {layers.length === 1 ? 'piece' : 'pieces'} in look
            </Text>

            <View style={styles.modalField}>
              <Text style={styles.modalLabel}>
                Outfit Name <Text style={styles.requiredMark}>*</Text>
              </Text>
              <TextInput
                value={outfitName}
                onChangeText={(text) => {
                  if (saveError && text.trim()) setSaveError(null);
                  setOutfitName(text);
                }}
                placeholder="e.g., Autumn Gallery Morning"
                placeholderTextColor={colors.warmTaupe}
                style={styles.modalInput}
              />
            </View>

            <View style={styles.modalField}>
              <Text style={styles.modalLabel}>Occasion</Text>
              <View style={styles.modalChipRow}>
                {OUTFIT_OCCASIONS.map((occ) => (
                  <FilterChip
                    key={occ}
                    label={occ}
                    selected={outfitOccasion === occ}
                    onPress={() => setOutfitOccasion(occ)}
                  />
                ))}
              </View>
            </View>

            <View style={styles.modalField}>
              <Text style={styles.modalLabel}>Style Note (Optional)</Text>
              <TextInput
                value={outfitDescription}
                onChangeText={setOutfitDescription}
                placeholder="e.g., Oatmeal blazer layered over ivory silk."
                placeholderTextColor={colors.warmTaupe}
                style={styles.modalInput}
              />
            </View>

            {saveError ? (
              <Text style={styles.modalError}>{saveError}</Text>
            ) : null}

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setIsSaveModalOpen(false)}
                disabled={isSaving}
                style={styles.modalCancelBtn}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleConfirmSave()}
                disabled={isSaving}
                style={styles.modalPrimaryBtn}
              >
                <Text style={styles.modalPrimaryText}>
                  {isSaving
                    ? 'Saving…'
                    : existingOutfit
                      ? 'Save Changes'
                      : 'Save Look'}
                </Text>
              </Pressable>
            </View>

            {existingOutfit && (
              <Pressable
                onPress={() => setIsDeleteConfirmOpen(true)}
                style={styles.modalDeleteLink}
              >
                <MaterialCommunityIcons
                  name="trash-can-outline"
                  size={15}
                  color={colors.secondary}
                />
                <Text style={styles.modalDeleteLinkText}>Delete Outfit</Text>
              </Pressable>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Confirm Delete Existing Outfit Modal */}
      <Modal
        visible={isDeleteConfirmOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsDeleteConfirmOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setIsDeleteConfirmOpen(false)}
        >
          <Pressable
            style={styles.confirmCard}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.modalTitle}>Delete Outfit?</Text>
            <Text style={styles.confirmBody}>
              This removes the saved look. Your individual clothes stay safe in
              My Closet.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setIsDeleteConfirmOpen(false)}
                style={styles.modalCancelBtn}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleDeleteExistingOutfit()}
                style={styles.modalDangerBtn}
              >
                <Text style={styles.modalPrimaryText}>Delete</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Distraction-Free Full View Outfit Modal */}
      <Modal
        visible={isFullViewOpen}
        animationType="fade"
        onRequestClose={() => setIsFullViewOpen(false)}
      >
        <SafeAreaView style={styles.fullViewSafe} edges={['top', 'bottom']}>
          <View style={styles.fullViewHeader}>
            <Pressable
              onPress={() => setIsFullViewOpen(false)}
              accessibilityLabel="Close full view"
              style={({ pressed }) => [
                styles.iconCircle,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name="close"
                size={19}
                color={colors.onSurface}
              />
            </Pressable>

            <Text style={styles.fullViewTitle}>
              {outfitName.trim() || 'Full Look'}
            </Text>

            <View style={styles.fullViewHeaderSpacer} />
          </View>

          <View style={styles.fullViewStage}>
            {builderMode === 'mannequin' ? (
              <MannequinPreview
                items={placedItems}
                transformsByItemId={mannequinTransformsByItemId}
                transparentUrisById={transparentUrisById}
                angle="front"
                selectedItemId={null}
                isDropTargetActive={false}
                fullScreen
              />
            ) : (
              <View style={styles.fullViewFlatLayWrap}>
                <OutfitCanvasPreview
                  layers={layers}
                  itemsById={itemsById}
                  backgroundColor={canvasBackground}
                  aspectRatio={4 / 5}
                />
              </View>
            )}
          </View>

          {placedItems.length > 0 && (
            <View style={styles.fullViewFooter}>
              <Text style={styles.fullViewPiecesText} numberOfLines={2}>
                {placedItems.map((i) => i.name).join('  ·  ')}
              </Text>
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

/**
 * Wardrobe item tile supporting both crisp single-tap selection AND
 * smooth upward drag-and-drop onto the Mannequin / Flat Lay stage
 * without interfering with horizontal scrolling on iOS/Android touchscreens.
 */
function DraggableWardrobeTile({
  item,
  isPlaced,
  isBeingDragged,
  onTap,
  onDragStart,
  onDragMove,
  onDragEnd,
}: {
  item: ClothingItem;
  isPlaced: boolean;
  isBeingDragged: boolean;
  onTap: () => void;
  onDragStart: (pageX: number, pageY: number) => void;
  onDragMove: (pageX: number, pageY: number) => void;
  onDragEnd: (pageX: number, pageY: number) => void;
}) {
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) =>
          // Capture upward vertical drags toward the preview stage; leave horizontal swipes to ScrollView
          gesture.dy < -10 && Math.abs(gesture.dy) > Math.abs(gesture.dx) * 0.9,
        onPanResponderGrant: (evt) => {
          onDragStart(evt.nativeEvent.pageX, evt.nativeEvent.pageY);
        },
        onPanResponderMove: (evt) => {
          onDragMove(evt.nativeEvent.pageX, evt.nativeEvent.pageY);
        },
        onPanResponderRelease: (evt) => {
          onDragEnd(evt.nativeEvent.pageX, evt.nativeEvent.pageY);
        },
        onPanResponderTerminate: (evt) => {
          onDragEnd(evt.nativeEvent.pageX, evt.nativeEvent.pageY);
        },
      }),
    [onDragStart, onDragMove, onDragEnd]
  );

  return (
    <View
      {...panResponder.panHandlers}
      style={[
        styles.wardrobeTileWrap,
        isBeingDragged && styles.wardrobeTileDragging,
      ]}
    >
      <Pressable
        onPress={onTap}
        style={({ pressed }) => [
          styles.wardrobeTilePressable,
          pressed && styles.pressed,
        ]}
      >
        <View
          style={[
            styles.wardrobeThumbFrame,
            isPlaced && styles.wardrobeThumbFramePlaced,
          ]}
        >
          <Image
            source={{ uri: item.imageUri }}
            style={styles.wardrobeThumbImg}
            contentFit="cover"
            transition={150}
          />
          {isPlaced && (
            <View style={styles.placedDotBadge}>
              <MaterialCommunityIcons
                name="check"
                size={10}
                color={colors.onPrimary}
              />
            </View>
          )}
        </View>
        <Text
          style={[
            styles.wardrobeItemName,
            isPlaced && styles.wardrobeItemNamePlaced,
          ]}
          numberOfLines={1}
        >
          {item.name}
        </Text>
      </Pressable>
    </View>
  );
}

function getFlatLayTouchDistance(
  touches: readonly { pageX: number; pageY: number }[]
): number {
  if (touches.length < 2) return 0;
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.sqrt(dx * dx + dy * dy);
}

interface DraggableGarmentLayerProps {
  layer: OutfitLayer;
  item: ClothingItem;
  transparentUri?: string;
  canvasSize: { width: number; height: number };
  isSelected: boolean;
  onSelect: () => void;
  onGestureActiveChange: (active: boolean) => void;
  onCommitTransform: (next: { x: number; y: number; scale: number }) => void;
}

function DraggableGarmentLayer({
  layer,
  item,
  transparentUri,
  canvasSize,
  isSelected,
  onSelect,
  onGestureActiveChange,
  onCommitTransform,
}: DraggableGarmentLayerProps) {
  const isCompact =
    item.category === 'Shoes' ||
    item.category === 'Bags' ||
    item.category === 'Accessories';

  const baseW = canvasSize.width * (isCompact ? 0.28 : 0.37);
  const baseH = baseW * (isCompact ? 0.92 : 1.24);
  const baseLeft = layer.x * canvasSize.width - baseW / 2;
  const baseTop = layer.y * canvasSize.height - baseH / 2;

  const [animDx] = useState(() => new Animated.Value(0));
  const [animDy] = useState(() => new Animated.Value(0));
  const [animScale] = useState(() => new Animated.Value(layer.scale));

  const viewRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const currentRef = useRef({ dx: 0, dy: 0, scale: layer.scale });
  const gestureRef = useRef({
    startPageX: 0,
    startPageY: 0,
    startScale: layer.scale,
    pinchStartDist: 0,
    didMove: false,
    didPinch: false,
  });
  const wheelCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  // Sync external state changes (Undo, button controls, or committed position)
  useEffect(() => {
    currentRef.current = { dx: 0, dy: 0, scale: layer.scale };
    animDx.setValue(0);
    animDy.setValue(0);
    animScale.setValue(layer.scale);
  }, [layer.x, layer.y, layer.scale, animDx, animDy, animScale]);

  // PC/Web mouse wheel zoom directly over the Flat Lay card
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const node = viewRef.current as unknown as HTMLElement | null;
    if (!node || typeof node.addEventListener !== 'function') return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      onSelect();
      const nextScale = clamp(
        Number((currentRef.current.scale - e.deltaY * 0.0011).toFixed(3)),
        0.55,
        1.65
      );
      currentRef.current.scale = nextScale;
      animScale.setValue(nextScale);

      if (wheelCommitTimerRef.current) {
        clearTimeout(wheelCommitTimerRef.current);
      }
      wheelCommitTimerRef.current = setTimeout(() => {
        onCommitTransform({
          x: layer.x,
          y: layer.y,
          scale: Number(currentRef.current.scale.toFixed(2)),
        });
      }, 180);
    };

    node.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      node.removeEventListener('wheel', handleWheel);
      if (wheelCommitTimerRef.current) {
        clearTimeout(wheelCommitTimerRef.current);
      }
    };
  }, [layer.x, layer.y, animScale, onSelect, onCommitTransform]);

  const handleResponderGrant = useCallback(
    (evt: GestureResponderEvent) => {
      const touches = evt.nativeEvent.touches ?? [];
      gestureRef.current = {
        startPageX: evt.nativeEvent.pageX,
        startPageY: evt.nativeEvent.pageY,
        startScale: currentRef.current.scale,
        pinchStartDist:
          touches.length >= 2 ? getFlatLayTouchDistance(touches) : 0,
        didMove: false,
        didPinch: touches.length >= 2,
      };
      onSelect();
      onGestureActiveChange(true);
    },
    [onSelect, onGestureActiveChange]
  );

  const handleResponderMove = useCallback(
    (evt: GestureResponderEvent) => {
      const touches = evt.nativeEvent.touches ?? [];

      // Two-finger pinch-to-zoom on touchscreens
      if (touches.length >= 2) {
        const dist = getFlatLayTouchDistance(touches);
        if (gestureRef.current.pinchStartDist <= 0) {
          gestureRef.current.pinchStartDist = dist;
          gestureRef.current.startScale = currentRef.current.scale;
          gestureRef.current.didPinch = true;
          return;
        }
        if (dist > 0) {
          const ratio = dist / gestureRef.current.pinchStartDist;
          const nextScale = clamp(
            gestureRef.current.startScale * ratio,
            0.55,
            1.65
          );
          currentRef.current.scale = nextScale;
          animScale.setValue(nextScale);
          gestureRef.current.didMove = true;
        }
        return;
      }

      // 60fps direct drag (zero React re-renders)
      if (!gestureRef.current.didPinch) {
        const dx = evt.nativeEvent.pageX - gestureRef.current.startPageX;
        const dy = evt.nativeEvent.pageY - gestureRef.current.startPageY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
          gestureRef.current.didMove = true;
        }
        currentRef.current.dx = dx;
        currentRef.current.dy = dy;
        animDx.setValue(dx);
        animDy.setValue(dy);
      }
    },
    [animDx, animDy, animScale]
  );

  const handleResponderFinish = useCallback(() => {
    onGestureActiveChange(false);
    if (
      gestureRef.current.didMove &&
      canvasSize.width > 0 &&
      canvasSize.height > 0
    ) {
      const nextX = clamp(layer.x + currentRef.current.dx / canvasSize.width, 0.1, 0.9);
      const nextY = clamp(layer.y + currentRef.current.dy / canvasSize.height, 0.1, 0.9);
      onCommitTransform({
        x: nextX,
        y: nextY,
        scale: Number(currentRef.current.scale.toFixed(2)),
      });
    }
  }, [
    canvasSize.width,
    canvasSize.height,
    layer.x,
    layer.y,
    onGestureActiveChange,
    onCommitTransform,
  ]);

  const webCursorStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({ cursor: 'grab', touchAction: 'none' } as unknown as ViewStyle)
      : {};

  const cardBg = layer.cardColor ?? colors.surfaceContainer;
  const hasCustomCardColor =
    Boolean(layer.cardColor) && layer.cardColor !== '#FFFFFF';
  const displayUri = hasCustomCardColor
    ? (transparentUri ?? item.imageUri)
    : item.imageUri;

  return (
    <Animated.View
      ref={viewRef}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={handleResponderGrant}
      onResponderMove={handleResponderMove}
      onResponderRelease={handleResponderFinish}
      onResponderTerminate={handleResponderFinish}
      style={[
        styles.layerFrame,
        isSelected && styles.layerFrameSelected,
        webCursorStyle,
        {
          width: baseW,
          height: baseH,
          left: baseLeft,
          top: baseTop,
          zIndex: layer.zIndex,
          backgroundColor: cardBg,
          transform: [
            { translateX: animDx },
            { translateY: animDy },
            { scale: animScale },
            { rotate: `${layer.rotation}deg` },
          ],
        },
      ]}
    >
      <Image
        source={{ uri: displayUri }}
        style={styles.layerImage}
        contentFit={hasCustomCardColor ? 'contain' : 'cover'}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  rootWrap: {
    flex: 1,
    position: 'relative',
  },
  header: {
    width: '100%',
    paddingHorizontal: spacing.pageMargin,
    paddingVertical: spacing.gutterMd,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLow,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm + 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledCircle: {
    opacity: 0.45,
  },
  headerTitle: {
    ...typography.headlineMd,
    fontSize: 20,
    color: colors.onSurface,
  },
  savePill: {
    paddingHorizontal: spacing.gutterMd + 2,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  savePillText: {
    ...typography.labelMd,
    color: colors.onPrimary,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    paddingTop: spacing.gutterSm + 2,
    paddingBottom: spacing.section,
    gap: spacing.gutterMd,
  },
  modeBar: {
    paddingHorizontal: spacing.pageMargin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.gutterSm,
  },
  modeTabsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterLg,
  },
  underlineTab: {
    paddingBottom: 6,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  underlineTabActive: {
    borderBottomColor: colors.primary,
  },
  underlineTabText: {
    ...typography.labelLg,
    color: colors.warmTaupe,
  },
  underlineTabTextActive: {
    color: colors.onSurface,
  },
  angleTabsRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterMd,
  },
  angleTab: {
    paddingBottom: 4,
    borderBottomWidth: 1.5,
    borderBottomColor: 'transparent',
  },
  angleTabActive: {
    borderBottomColor: colors.onSurface,
  },
  angleTabText: {
    ...typography.labelMd,
    color: colors.warmTaupe,
  },
  angleTabTextActive: {
    color: colors.onSurface,
  },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  swatchButton: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  swatchButtonActive: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  stageContainer: {
    paddingHorizontal: spacing.pageMargin,
  },
  canvasBox: {
    height: 400,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    overflow: 'hidden',
    position: 'relative',
  },
  canvasBoxDropActive: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.secondary,
  },
  emptyCanvasState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.gutterXl,
    gap: spacing.gutterSm,
  },
  emptyCanvasIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCanvasTitle: {
    ...typography.titleLg,
    color: colors.onSurface,
  },
  emptyCanvasSub: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    maxWidth: 240,
  },
  flatLayDropHint: {
    position: 'absolute',
    top: spacing.gutterMd,
    alignSelf: 'center',
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    zIndex: 99,
  },
  flatLayDropHintText: {
    ...typography.labelMd,
    fontSize: 11,
    color: colors.onPrimary,
  },
  layerFrame: {
    position: 'absolute',
    backgroundColor: colors.surfaceContainer,
    borderRadius: radius.default,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: 4,
    shadowColor: '#1C1C1C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  layerFrameSelected: {
    borderWidth: 2,
    borderColor: colors.secondary,
    shadowOpacity: 0.16,
  },
  layerImage: {
    width: '100%',
    height: '100%',
    borderRadius: 5,
  },
  selectedSection: {
    paddingHorizontal: spacing.pageMargin,
    gap: spacing.gutterSm,
  },
  cardColorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  cardColorLabel: {
    ...typography.labelSm,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  selectedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.gutterSm,
  },
  selectedTitle: {
    ...typography.labelLg,
    color: colors.onSurface,
    flex: 1,
  },
  swapHintText: {
    ...typography.bodySm,
    color: colors.warmTaupe,
  },
  flatLayMiniControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  miniControlCircle: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedCardsRow: {
    gap: spacing.gutterSm + 2,
    paddingVertical: 2,
  },
  selectedPieceCard: {
    width: 78,
    borderRadius: radius.default,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: 4,
    alignItems: 'center',
    gap: 4,
  },
  selectedPieceCardActive: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    shadowColor: '#1C1C1C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  selectedPieceThumbWrap: {
    width: '100%',
    height: 62,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainerLow,
    position: 'relative',
  },
  selectedPieceImg: {
    width: '100%',
    height: '100%',
  },
  selectedRemoveBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 18,
    height: 18,
    borderRadius: radius.full,
    backgroundColor: 'rgba(28, 28, 28, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedPieceName: {
    ...typography.bodySm,
    fontSize: 11,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    width: '100%',
  },
  selectedPieceNameActive: {
    color: colors.onSurface,
    fontWeight: '600',
  },
  emptySelectedTray: {
    paddingVertical: spacing.gutterMd,
    paddingHorizontal: spacing.gutterMd,
    borderRadius: radius.default,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.outlineVariant,
  },
  emptySelectedTrayText: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
  wardrobePanel: {
    marginTop: spacing.gutterXs,
    borderTopWidth: 1,
    borderTopColor: colors.outlineVariant,
    paddingTop: spacing.gutterMd,
    gap: spacing.gutterMd,
  },
  wardrobeHeader: {
    paddingHorizontal: spacing.pageMargin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.gutterSm,
  },
  wardrobeHeading: {
    ...typography.labelSm,
    color: colors.onSurface,
    letterSpacing: 1.2,
  },
  wardrobeTabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterMd,
  },
  wardrobeTab: {
    paddingBottom: 4,
    borderBottomWidth: 1.5,
    borderBottomColor: 'transparent',
  },
  wardrobeTabActive: {
    borderBottomColor: colors.primary,
  },
  wardrobeTabText: {
    ...typography.labelMd,
    color: colors.warmTaupe,
  },
  wardrobeTabTextActive: {
    color: colors.onSurface,
  },
  wardrobeItemsRow: {
    paddingHorizontal: spacing.pageMargin,
    gap: spacing.gutterSm + 4,
  },
  wardrobeTileWrap: {
    width: 82,
  },
  wardrobeTileDragging: {
    opacity: 0.35,
  },
  wardrobeTilePressable: {
    alignItems: 'center',
    gap: 5,
  },
  wardrobeThumbFrame: {
    width: 82,
    height: 82,
    borderRadius: radius.default,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: 3,
    position: 'relative',
  },
  wardrobeThumbFramePlaced: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  wardrobeThumbImg: {
    width: '100%',
    height: '100%',
    borderRadius: 5,
  },
  placedDotBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 16,
    height: 16,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wardrobeItemName: {
    ...typography.bodySm,
    fontSize: 11,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    width: '100%',
  },
  wardrobeItemNamePlaced: {
    color: colors.onSurface,
    fontWeight: '600',
  },
  wardrobeEmptyBox: {
    paddingVertical: spacing.gutterLg,
    alignItems: 'center',
    gap: spacing.gutterXs,
  },
  wardrobeEmptyText: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
  },
  wardrobeEmptyBtn: {
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.primaryContainer,
  },
  wardrobeEmptyBtnText: {
    ...typography.labelMd,
    color: colors.onSurface,
  },
  dragGhostCard: {
    position: 'absolute',
    width: 88,
    height: 108,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 2,
    borderColor: colors.primary,
    padding: 4,
    shadowColor: '#1C1C1C',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 10,
    transform: [{ scale: 1.06 }],
    zIndex: 999,
  },
  dragGhostCardReady: {
    borderColor: colors.secondary,
    transform: [{ scale: 1.1 }],
  },
  dragGhostImage: {
    width: '100%',
    height: '100%',
    borderRadius: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(28, 28, 28, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.pageMargin,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.surfaceContainer,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: spacing.gutterXl,
    gap: spacing.gutterMd,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.surfaceContainer,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: spacing.gutterXl,
    alignItems: 'center',
    gap: spacing.gutterMd,
  },
  modalTitle: {
    ...typography.headlineMd,
    fontSize: 21,
    color: colors.onSurface,
  },
  modalSub: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
    marginTop: -spacing.gutterSm,
  },
  confirmBody: {
    ...typography.bodyMd,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
  modalField: {
    gap: 6,
  },
  modalLabel: {
    ...typography.labelMd,
    color: colors.onSurfaceVariant,
  },
  requiredMark: {
    color: colors.secondary,
  },
  modalInput: {
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: radius.default,
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 10,
    ...typography.bodyMd,
    color: colors.onSurface,
  },
  modalChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  modalError: {
    ...typography.bodySm,
    color: colors.error,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.gutterSm,
    width: '100%',
    marginTop: spacing.gutterXs,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: 'center',
  },
  modalCancelText: {
    ...typography.labelMd,
    color: colors.onSurface,
  },
  modalPrimaryBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
  },
  modalDangerBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radius.full,
    backgroundColor: colors.secondary,
    alignItems: 'center',
  },
  modalPrimaryText: {
    ...typography.labelMd,
    color: colors.onPrimary,
  },
  modalDeleteLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: spacing.gutterXs,
  },
  modalDeleteLinkText: {
    ...typography.labelMd,
    color: colors.secondary,
  },
  pressed: {
    opacity: 0.85,
  },
  flatLayFullViewBtn: {
    position: 'absolute',
    top: spacing.gutterMd,
    right: spacing.gutterMd,
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 40,
  },
  fullViewSafe: {
    flex: 1,
    backgroundColor: '#EEECE7',
  },
  fullViewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.pageMargin,
    paddingVertical: spacing.gutterMd,
    backgroundColor: colors.surfaceContainerLow,
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineVariant,
  },
  fullViewTitle: {
    ...typography.headlineMd,
    fontSize: 19,
    color: colors.onSurface,
  },
  fullViewAngles: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fullViewHeaderSpacer: {
    width: 36,
  },
  fullViewStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullViewFlatLayWrap: {
    width: '100%',
    maxWidth: 480,
    paddingHorizontal: spacing.pageMargin,
  },
  fullViewFooter: {
    paddingHorizontal: spacing.pageMargin,
    paddingVertical: spacing.gutterMd,
    backgroundColor: colors.surfaceContainerLow,
    borderTopWidth: 1,
    borderTopColor: colors.outlineVariant,
    alignItems: 'center',
  },
  fullViewPiecesText: {
    ...typography.labelMd,
    fontSize: 12,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
});
