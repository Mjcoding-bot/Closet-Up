import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  GestureResponderEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { ClothingCategory, ClothingItem } from '@/types/wardrobe';
import {
  buildMannequinLayers,
  DEFAULT_GARMENT_LAYER_ORDER,
  GarmentLayerRole,
  MANNEQUIN_ANCHORS,
  ResolvedMannequinLayer,
} from '@/utils/garmentLayers';
import {
  DrapeSlot,
  generateDrapedMannequinCutout,
} from '@/utils/mannequinDrape';

export type MannequinAngle = 'front' | 'side' | 'back';

export type MannequinSlotKey =
  | 'outerwear'
  | 'top'
  | 'dress'
  | 'bottom'
  | 'shoes'
  | 'accessory';

export function getMannequinSlotForCategory(
  category: ClothingCategory
): MannequinSlotKey {
  switch (category) {
    case 'Outerwear':
      return 'outerwear';
    case 'Tops':
    case 'Knitwear':
      return 'top';
    case 'Dresses':
      return 'dress';
    case 'Bottoms':
      return 'bottom';
    case 'Shoes':
      return 'shoes';
    case 'Bags':
    case 'Accessories':
      return 'accessory';
  }
}

export function getSlotActionLabel(category: ClothingCategory): string {
  switch (getMannequinSlotForCategory(category)) {
    case 'outerwear':
      return 'Drop to layer Outerwear';
    case 'top':
      return 'Drop to replace Top';
    case 'dress':
      return 'Drop to add Dress';
    case 'bottom':
      return 'Drop to replace Bottoms';
    case 'shoes':
      return 'Drop to replace Footwear';
    case 'accessory':
      return 'Drop to add Accessory';
  }
}

function mapLayerToDrapeSlot(layer: ResolvedMannequinLayer): DrapeSlot {
  if (layer.isDress) return 'dress';
  if (layer.hasHood) return 'hoodie';
  switch (layer.role) {
    case 'bottoms':
      return 'bottom';
    case 'innerwear':
    case 'midlayer':
      return 'top';
    case 'outerwear':
      return 'outerwear';
    case 'accessories':
      return 'accessory';
    case 'footwear':
      return 'shoes';
  }
}

export interface MannequinLayerTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
}

interface MannequinPreviewProps {
  items: ClothingItem[];
  transparentUrisById?: Record<string, string>;
  transformsByItemId?: Record<string, MannequinLayerTransform>;
  angle: MannequinAngle;
  selectedItemId: string | null;
  isDropTargetActive: boolean;
  dropHintLabel?: string | null;
  lastUpdatedItemId?: string | null;
  onOpenFullView?: () => void;
  fullScreen?: boolean;
  /** Optional custom layer rendering order (defaults to DEFAULT_GARMENT_LAYER_ORDER) */
  layerOrder?: readonly GarmentLayerRole[];
  onSelectGarment?: (itemId: string) => void;
  onGestureActiveChange?: (active: boolean) => void;
  onCommitGarmentTransform?: (
    itemId: string,
    transform: MannequinLayerTransform
  ) => void;
}

/**
 * Ghost Mannequin / Invisible Mannequin Outfit Preview.
 * Composes the user's actual transparent garment cutouts into one cohesive,
 * editorial fashion-catalog silhouette with zero visible mannequin body parts,
 * using consistent anchor points, halo defringing, and split-layer outerwear composition.
 */
export function MannequinPreview({
  items,
  transparentUrisById,
  transformsByItemId,
  angle,
  isDropTargetActive,
  dropHintLabel,
  lastUpdatedItemId,
  onOpenFullView,
  fullScreen = false,
  layerOrder = DEFAULT_GARMENT_LAYER_ORDER,
  onSelectGarment,
  onGestureActiveChange,
  onCommitGarmentTransform,
}: MannequinPreviewProps) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [drapedUrisByKey, setDrapedUrisByKey] = useState<
    Record<string, string>
  >({});

  const resolvedLayers = useMemo(
    () => buildMannequinLayers(items, layerOrder),
    [items, layerOrder]
  );

  const resolveRawCutoutUri = (item: ClothingItem): string =>
    transparentUrisById?.[item.id] ??
    item.transparentCutoutUri ??
    item.imageUri;

  const getLayerCacheKey = (layer: ResolvedMannequinLayer, rawUri: string) => {
    const slot = mapLayerToDrapeSlot(layer);
    const flag = `${layer.isUnderUpperLayer ? 'u' : ''}${layer.placement.preserveInnerOpening ? 'o' : ''}:${layer.placement.splitClip}`;
    return `${layer.item.id}:${slot}:${flag}:${rawUri.length}`;
  };

  const resolveLayerUri = (layer: ResolvedMannequinLayer): string => {
    const rawUri = resolveRawCutoutUri(layer.item);
    return drapedUrisByKey[getLayerCacheKey(layer, rawUri)] ?? rawUri;
  };

  // Run ghost-mannequin edge defringing, subtle 2.5D shading, and split-layer clipping (cached)
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let cancelled = false;

    resolvedLayers.forEach((layer) => {
      const rawUri =
        transparentUrisById?.[layer.item.id] ??
        layer.item.transparentCutoutUri ??
        layer.item.imageUri;
      if (!rawUri) return;

      const slot = mapLayerToDrapeSlot(layer);
      const key = `${layer.item.id}:${slot}:${layer.isUnderUpperLayer ? 'u' : ''}${layer.placement.preserveInnerOpening ? 'o' : ''}:${layer.placement.splitClip}:${rawUri.length}`;

      void generateDrapedMannequinCutout(rawUri, slot, {
        isUnderOuterwear: layer.isUnderUpperLayer,
        preserveInnerOpening: layer.placement.preserveInnerOpening,
        splitClip: layer.placement.splitClip,
      }).then((drapedUri) => {
        if (cancelled || !drapedUri || drapedUri === rawUri) return;
        setDrapedUrisByKey((prev) =>
          prev[key] === drapedUri ? prev : { ...prev, [key]: drapedUri }
        );
      });
    });

    return () => {
      cancelled = true;
    };
  }, [resolvedLayers, transparentUrisById]);

  // Subtle settle animation whenever a garment is added or replaced
  const [pulseAnim] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!lastUpdatedItemId) return;
    pulseAnim.setValue(0.96);
    Animated.spring(pulseAnim, {
      toValue: 1,
      friction: 6,
      tension: 120,
      useNativeDriver: true,
    }).start();
  }, [lastUpdatedItemId, pulseAnim]);

  const isSide = angle === 'side';
  const isBack = angle === 'back';
  const profileScaleX = isSide ? 0.72 : 1;

  // Responsive scale for Full View modal while preserving exact garment alignment
  const fullViewScale = fullScreen
    ? Math.min(
        1.55,
        Math.max(
          1.05,
          Math.min((windowWidth - 32) / 340, (windowHeight - 190) / 400)
        )
      )
    : 1;

  // Subtle silhouette-accurate studio shadows on web (never rectangular box shadows)
  const upperShadowStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({
          filter: 'drop-shadow(0px 4px 6px rgba(28, 24, 20, 0.16))',
        } as unknown as ViewStyle)
      : {};
  const lowerShadowStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({
          filter: 'drop-shadow(0px 3px 5px rgba(28, 24, 20, 0.12))',
        } as unknown as ViewStyle)
      : {};
  const shoeShadowStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({
          filter: 'drop-shadow(0px 4px 5px rgba(28, 24, 20, 0.22))',
        } as unknown as ViewStyle)
      : {};

  const isInteractive = Boolean(onCommitGarmentTransform && !fullScreen);

  return (
    <View
      style={[
        styles.stage,
        fullScreen && styles.stageFullScreen,
        isDropTargetActive && styles.stageDropActive,
      ]}
    >
      <View
        style={[
          styles.compositionCanvas,
          fullScreen && { transform: [{ scale: fullViewScale }] },
        ]}
        pointerEvents={isInteractive ? 'box-none' : 'none'}
      >
        {/* Ghost-Mannequin Multi-Layer Garment Stack (Zero Visible Mannequin Body) */}
        <View
          style={styles.garmentOverlay}
          pointerEvents={isInteractive ? 'box-none' : 'none'}
        >
          {resolvedLayers.map((layer) => {
            const { placement, item, role } = layer;
            const userTransform = transformsByItemId?.[item.id];
            const offsetX = userTransform?.offsetX ?? 0;
            const offsetY = userTransform?.offsetY ?? 0;
            const userScale = userTransform?.scale ?? 1;

            const baseLeft =
              MANNEQUIN_ANCHORS.centerX -
              placement.width / 2 +
              placement.xOffset;
            const baseTop = placement.top;

            const shadowStyle =
              role === 'outerwear' ||
              role === 'midlayer' ||
              role === 'innerwear' ||
              role === 'accessories'
                ? upperShadowStyle
                : role === 'footwear'
                  ? shoeShadowStyle
                  : lowerShadowStyle;

            const horizontalScale =
              role === 'footwear'
                ? isSide
                  ? 0.86
                  : 1
                : role === 'accessories'
                  ? 1
                  : profileScaleX;

            return (
              <DraggableMannequinGarment
                key={`${role}-${item.id}`}
                itemId={item.id}
                uri={resolveLayerUri(layer)}
                interactive={isInteractive}
                baseTop={baseTop}
                baseLeft={baseLeft}
                offsetX={offsetX}
                offsetY={offsetY}
                userScale={userScale}
                placementScale={placement.scale}
                pulseAnim={lastUpdatedItemId === item.id ? pulseAnim : null}
                width={placement.width}
                height={placement.height}
                zIndex={placement.layerOrder}
                opacity={isBack && role !== 'footwear' ? 0.92 : 1}
                horizontalScale={horizontalScale}
                rotationDeg={placement.rotationDeg}
                shadowStyle={shadowStyle}
                onSelectGarment={onSelectGarment}
                onGestureActiveChange={onGestureActiveChange}
                onCommitTransform={onCommitGarmentTransform}
              />
            );
          })}
        </View>
      </View>

      {/* Full View Expand Button */}
      {onOpenFullView && !fullScreen && !isDropTargetActive && (
        <Pressable
          onPress={onOpenFullView}
          accessibilityLabel="Open full view"
          style={({ pressed }) => [
            styles.fullViewButton,
            pressed && styles.fullViewButtonPressed,
          ]}
        >
          <MaterialCommunityIcons
            name="arrow-expand"
            size={16}
            color={colors.onSurface}
          />
        </Pressable>
      )}

      {/* Empty Wardrobe Prompt */}
      {items.length === 0 && !isDropTargetActive && (
        <View style={styles.emptyPromptWrap} pointerEvents="none">
          <View style={styles.emptyPromptIcon}>
            <MaterialCommunityIcons
              name="hanger"
              size={22}
              color={colors.onSurfaceVariant}
            />
          </View>
          <Text style={styles.emptyPromptTitle}>Compose Your Silhouette</Text>
          <Text style={styles.emptyPromptText}>
            Tap or drag garments from your wardrobe below to style a complete
            look.
          </Text>
        </View>
      )}

      {/* Active Drag-and-Drop Target Highlight */}
      {isDropTargetActive && (
        <View style={styles.dropOverlay} pointerEvents="none">
          <View style={styles.dropHintPill}>
            <Text style={styles.dropHintText}>
              {dropHintLabel || 'Drop onto Outfit'}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getTouchDistance(
  touches: readonly { pageX: number; pageY: number }[]
): number {
  if (touches.length < 2) return 0;
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.sqrt(dx * dx + dy * dy);
}

interface DraggableMannequinGarmentProps {
  itemId: string;
  uri: string;
  interactive: boolean;
  baseTop: number;
  baseLeft: number;
  offsetX: number;
  offsetY: number;
  userScale: number;
  placementScale: number;
  pulseAnim: Animated.Value | null;
  width: number;
  height: number;
  zIndex: number;
  opacity: number;
  horizontalScale: number;
  rotationDeg: number;
  shadowStyle: ViewStyle;
  onSelectGarment?: (itemId: string) => void;
  onGestureActiveChange?: (active: boolean) => void;
  onCommitTransform?: (
    itemId: string,
    transform: MannequinLayerTransform
  ) => void;
}

/**
 * 60fps direct-manipulation garment layer:
 * - Instant zero-re-render dragging via local Animated.Values (commits on release)
 * - Two-finger pinch-to-zoom on touchscreens (iOS/Android)
 * - Mouse scroll-wheel zoom directly over the garment on PC/Web
 */
function DraggableMannequinGarment({
  itemId,
  uri,
  interactive,
  baseTop,
  baseLeft,
  offsetX,
  offsetY,
  userScale,
  placementScale,
  pulseAnim,
  width,
  height,
  zIndex,
  opacity,
  horizontalScale,
  rotationDeg,
  shadowStyle,
  onSelectGarment,
  onGestureActiveChange,
  onCommitTransform,
}: DraggableMannequinGarmentProps) {
  const [animX] = useState(() => new Animated.Value(offsetX));
  const [animY] = useState(() => new Animated.Value(offsetY));
  const [animScale] = useState(() => new Animated.Value(userScale));

  const viewRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const currentRef = useRef({ x: offsetX, y: offsetY, scale: userScale });
  const gestureRef = useRef({
    startPageX: 0,
    startPageY: 0,
    startX: offsetX,
    startY: offsetY,
    startScale: userScale,
    pinchStartDist: 0,
    didMove: false,
    didPinch: false,
  });
  const wheelCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  // Sync external state updates (e.g., Undo or loading saved outfit) into local Animated.Values
  useEffect(() => {
    currentRef.current = { x: offsetX, y: offsetY, scale: userScale };
    animX.setValue(offsetX);
    animY.setValue(offsetY);
    animScale.setValue(userScale);
  }, [offsetX, offsetY, userScale, animX, animY, animScale]);

  // PC/Web mouse wheel zoom directly over the garment (passive: false prevents page scroll)
  useEffect(() => {
    if (Platform.OS !== 'web' || !interactive) return;
    const node = viewRef.current as unknown as HTMLElement | null;
    if (!node || typeof node.addEventListener !== 'function') return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      onSelectGarment?.(itemId);
      const nextScale = clampNumber(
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
        onCommitTransform?.(itemId, {
          offsetX: Math.round(currentRef.current.x),
          offsetY: Math.round(currentRef.current.y),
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
  }, [interactive, itemId, animScale, onSelectGarment, onCommitTransform]);

  const handleResponderGrant = useCallback(
    (evt: GestureResponderEvent) => {
      const touches = evt.nativeEvent.touches ?? [];
      gestureRef.current = {
        startPageX: evt.nativeEvent.pageX,
        startPageY: evt.nativeEvent.pageY,
        startX: currentRef.current.x,
        startY: currentRef.current.y,
        startScale: currentRef.current.scale,
        pinchStartDist: touches.length >= 2 ? getTouchDistance(touches) : 0,
        didMove: false,
        didPinch: touches.length >= 2,
      };
      onSelectGarment?.(itemId);
      onGestureActiveChange?.(true);
    },
    [itemId, onSelectGarment, onGestureActiveChange]
  );

  const handleResponderMove = useCallback(
    (evt: GestureResponderEvent) => {
      const touches = evt.nativeEvent.touches ?? [];

      // Two-finger pinch-to-zoom on touchscreens
      if (touches.length >= 2) {
        const dist = getTouchDistance(touches);
        if (gestureRef.current.pinchStartDist <= 0) {
          gestureRef.current.pinchStartDist = dist;
          gestureRef.current.startScale = currentRef.current.scale;
          gestureRef.current.didPinch = true;
          return;
        }
        if (dist > 0) {
          const ratio = dist / gestureRef.current.pinchStartDist;
          const nextScale = clampNumber(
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

      // Single-finger / mouse drag (60fps, zero React re-renders!)
      if (!gestureRef.current.didPinch) {
        const dx = evt.nativeEvent.pageX - gestureRef.current.startPageX;
        const dy = evt.nativeEvent.pageY - gestureRef.current.startPageY;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
          gestureRef.current.didMove = true;
        }
        const minOffsetX = -baseLeft - width * 0.3;
        const maxOffsetX = MANNEQUIN_ANCHORS.stageWidth - baseLeft - width * 0.7;
        const minOffsetY = -baseTop - height * 0.25;
        const maxOffsetY =
          MANNEQUIN_ANCHORS.stageHeight - baseTop - height * 0.75;

        const nextX = clampNumber(
          gestureRef.current.startX + dx,
          minOffsetX,
          maxOffsetX
        );
        const nextY = clampNumber(
          gestureRef.current.startY + dy,
          minOffsetY,
          maxOffsetY
        );
        currentRef.current.x = nextX;
        currentRef.current.y = nextY;
        animX.setValue(nextX);
        animY.setValue(nextY);
      }
    },
    [animX, animY, animScale, baseLeft, baseTop, width, height]
  );

  const handleResponderFinish = useCallback(() => {
    onGestureActiveChange?.(false);
    if (gestureRef.current.didMove) {
      onCommitTransform?.(itemId, {
        offsetX: Math.round(currentRef.current.x),
        offsetY: Math.round(currentRef.current.y),
        scale: Number(currentRef.current.scale.toFixed(2)),
      });
    }
  }, [itemId, onGestureActiveChange, onCommitTransform]);

  const webCursorStyle: ViewStyle =
    interactive && Platform.OS === 'web'
      ? ({ cursor: 'grab', touchAction: 'none' } as unknown as ViewStyle)
      : {};

  const combinedScale = pulseAnim
    ? Animated.multiply(
        Animated.multiply(animScale, placementScale),
        pulseAnim
      )
    : Animated.multiply(animScale, placementScale);

  return (
    <Animated.View
      ref={viewRef}
      onStartShouldSetResponder={() => interactive}
      onMoveShouldSetResponder={() => interactive}
      onResponderGrant={interactive ? handleResponderGrant : undefined}
      onResponderMove={interactive ? handleResponderMove : undefined}
      onResponderRelease={interactive ? handleResponderFinish : undefined}
      onResponderTerminate={interactive ? handleResponderFinish : undefined}
      style={[
        styles.dynamicGarmentLayer,
        shadowStyle,
        webCursorStyle,
        {
          top: baseTop,
          left: baseLeft,
          width,
          height,
          zIndex,
          opacity,
          transform: [
            { translateX: animX },
            { translateY: animY },
            { scaleX: horizontalScale },
            { scale: combinedScale },
            { rotate: `${rotationDeg}deg` },
          ],
        },
      ]}
    >
      <Image
        source={{ uri }}
        style={styles.garmentImg}
        contentFit="contain"
        transition={120}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: '100%',
    height: 400,
    borderRadius: radius.md,
    backgroundColor: '#E5E1D8',
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  stageFullScreen: {
    flex: 1,
    height: undefined,
    borderRadius: 0,
    borderWidth: 0,
  },
  compositionCanvas: {
    width: 340,
    height: 400,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  stageDropActive: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.secondary,
    backgroundColor: '#ECE7DF',
  },
  garmentOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  garmentImg: {
    width: '100%',
    height: '100%',
  },
  dynamicGarmentLayer: {
    position: 'absolute',
  },
  fullViewButton: {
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
  fullViewButtonPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.95 }],
  },
  emptyPromptWrap: {
    position: 'absolute',
    alignItems: 'center',
    gap: spacing.gutterSm,
    paddingHorizontal: spacing.gutterXl,
  },
  emptyPromptIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyPromptTitle: {
    ...typography.titleMd,
    color: colors.onSurface,
  },
  emptyPromptText: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    maxWidth: 240,
  },
  dropOverlay: {
    position: 'absolute',
    inset: 0,
    backgroundColor: 'rgba(198, 17, 24, 0.05)',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: spacing.gutterMd,
  },
  dropHintPill: {
    paddingHorizontal: spacing.gutterMd + 2,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  dropHintText: {
    ...typography.labelMd,
    fontSize: 12,
    color: colors.onPrimary,
  },
});
