import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  GestureResponderEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import {
  CabinetCompartment,
  CabinetDesign,
  DEFAULT_CABINET_DESIGN,
  getCompartmentMeta,
  getInteriorSpec,
  getMaterialSpec,
  InteriorSpec,
  MaterialSpec,
} from '@/types/cabinetStudio';
import { CabinetSection, ClothingItem } from '@/types/wardrobe';
import {
  assignItemsToCompartments,
  defaultCategoryForCompartment,
} from '@/utils/cabinetAssignment';
import {
  CABINET_MAX_UNITS_PER_BAY,
  clampBaySplitRatio,
  sanitizeCabinetDesign,
} from '@/utils/cabinetLayout';

export type CabinetMode = 'open' | 'closed' | 'drawer';

interface AtelierCabinetProps {
  design?: CabinetDesign;
  mode: CabinetMode;
  activeFilter?: 'all' | CabinetSection;
  items: ClothingItem[];
  onChangeMode: (mode: CabinetMode) => void;
  onSelectItem: (item: ClothingItem) => void;
  onAddPress?: (defaultCategory?: string) => void;
  onReorderItems?: (orderedIds: string[]) => void;
  onMoveItemToCompartment?: (itemId: string, compartmentId: string) => void;
  onDragStateChange?: (dragging: boolean) => void;
  onOpenStudio?: () => void;
  showCrownDoorToggle?: boolean;
  /** Disables all editing/reordering/adding while keeping full interactive exploration */
  readOnly?: boolean;
}

interface RectBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface FloatingDragState {
  item: ClothingItem;
  sourceCompId: string;
  hoveredCompId: string | null;
  width: number;
  height: number;
}

export function AtelierCabinet({
  design: rawDesign = DEFAULT_CABINET_DESIGN,
  mode,
  items,
  onChangeMode,
  onSelectItem,
  onAddPress,
  onReorderItems,
  onMoveItemToCompartment,
  onDragStateChange,
  onOpenStudio,
  showCrownDoorToggle = false,
  readOnly = false,
}: AtelierCabinetProps) {
  const design = useMemo(
    () => sanitizeCabinetDesign(rawDesign),
    [rawDesign]
  );
  const material = getMaterialSpec(design.material);
  const interior = getInteriorSpec(design.interior);

  const itemsByCompartment = useMemo(
    () => assignItemsToCompartments(design, items),
    [design, items]
  );

  const leftCompartments = useMemo(
    () => design.compartments.filter((c) => c.bay === 0),
    [design.compartments]
  );
  const rightCompartments = useMemo(
    () =>
      design.columns === 2
        ? design.compartments.filter((c) => c.bay === 1)
        : [],
    [design.columns, design.compartments]
  );

  const isOpenStyle = design.style === 'open';
  const isSlidingStyle = design.style === 'sliding';
  const isHingedStyle = design.style === 'hinged';
  const hasDoors = isSlidingStyle || isHingedStyle;
  const isClosed = hasDoors && mode === 'closed';

  // Track actual stage width so sliding doors align pixel-perfectly on every screen size
  const [stageWidth, setStageWidth] = useState(340);

  // Door open/close progress: 0 = closed, 1 = fully open (out of the way)
  const [doorProgress] = useState(() => new Animated.Value(isClosed ? 0 : 1));
  const [hangerSway] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const easeOutExpo = Easing.bezier(0.22, 1, 0.36, 1);
    if (isClosed) {
      Animated.timing(doorProgress, {
        toValue: 0,
        duration: 420,
        easing: easeOutExpo,
        useNativeDriver: true,
      }).start();
      return;
    }

    hangerSway.setValue(-1);
    Animated.parallel([
      Animated.timing(doorProgress, {
        toValue: 1,
        duration: 460,
        easing: easeOutExpo,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.delay(120),
        Animated.spring(hangerSway, {
          toValue: 0,
          friction: 4.5,
          tension: 48,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [isClosed, doorProgress, hangerSway]);

  const leftDoorRotate = doorProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-84deg'],
  });
  const rightDoorRotate = doorProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '84deg'],
  });
  const leftDoorShift = doorProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -34],
  });
  const rightDoorShift = doorProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 34],
  });
  const singleSlideShift = doorProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -(stageWidth + 16)],
  });
  const doorOpacity = doorProgress.interpolate({
    inputRange: [0, 0.72, 1],
    outputRange: [1, 0.92, 0],
  });
  const swayRotate = hangerSway.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-3deg', '0deg', '3deg'],
  });

  const leftOriginStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({ transformOrigin: 'left center' } as unknown as ViewStyle)
      : {};
  const rightOriginStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({ transformOrigin: 'right center' } as unknown as ViewStyle)
      : {};

  const statusLabel = isOpenStyle
    ? 'Open Wardrobe'
    : isClosed
      ? 'Closed'
      : 'Doors Open';

  const crownTextColor = material.isDark ? '#FAF8F4' : '#24201C';
  const crownSubColor = material.isDark
    ? 'rgba(250, 248, 244, 0.72)'
    : 'rgba(36, 32, 28, 0.68)';
  const crownPillBg = material.isDark
    ? 'rgba(255, 255, 255, 0.14)'
    : 'rgba(36, 32, 28, 0.08)';

  // Cross-compartment floating drag-and-drop state & measurements
  const cabinetStageRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const compRefs = useRef<Record<string, React.ComponentRef<typeof View> | null>>({});
  const stageRectRef = useRef<RectBox>({ x: 0, y: 0, width: 340, height: 400 });
  const compRectsRef = useRef<Record<string, RectBox>>({});
  const [floatingDrag, setFloatingDrag] = useState<FloatingDragState | null>(null);
  const [ghostPos] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));

  const registerCompartmentRef = useCallback(
    (compId: string, node: React.ComponentRef<typeof View> | null) => {
      if (node) {
        compRefs.current[compId] = node;
      } else {
        delete compRefs.current[compId];
      }
    },
    []
  );

  const measureAllDropZones = useCallback(() => {
    cabinetStageRef.current?.measureInWindow((x, y, width, height) => {
      stageRectRef.current = { x, y, width, height };
    });
    const nextRects: Record<string, RectBox> = {};
    Object.entries(compRefs.current).forEach(([compId, node]) => {
      node?.measureInWindow((x, y, width, height) => {
        nextRects[compId] = { x, y, width, height };
        compRectsRef.current = { ...compRectsRef.current, [compId]: { x, y, width, height } };
      });
    });
    compRectsRef.current = nextRects;
  }, []);

  const findHoveredCompartment = useCallback(
    (clientX: number, clientY: number): string | null => {
      for (const [compId, rect] of Object.entries(compRectsRef.current)) {
        if (
          clientX >= rect.x &&
          clientX <= rect.x + rect.width &&
          clientY >= rect.y &&
          clientY <= rect.y + rect.height
        ) {
          return compId;
        }
      }
      return null;
    },
    []
  );

  const handleCrossDragStart = useCallback(
    (
      item: ClothingItem,
      sourceCompId: string,
      clientX: number,
      clientY: number,
      width: number,
      height: number
    ) => {
      measureAllDropZones();
      const stage = stageRectRef.current;
      ghostPos.setValue({
        x: clientX - stage.x - width / 2,
        y: clientY - stage.y - height / 2,
      });
      setFloatingDrag({
        item,
        sourceCompId,
        hoveredCompId: sourceCompId,
        width,
        height,
      });
    },
    [ghostPos, measureAllDropZones]
  );

  const handleCrossDragMove = useCallback(
    (clientX: number, clientY: number, width: number, height: number): string | null => {
      const stage = stageRectRef.current;
      ghostPos.setValue({
        x: clientX - stage.x - width / 2,
        y: clientY - stage.y - height / 2,
      });
      const hovered = findHoveredCompartment(clientX, clientY);
      setFloatingDrag((prev) => {
        if (!prev || prev.hoveredCompId === hovered) return prev;
        return { ...prev, hoveredCompId: hovered };
      });
      return hovered;
    },
    [findHoveredCompartment, ghostPos]
  );

  const handleCrossDragEnd = useCallback(
    (itemId: string, sourceCompId: string, clientX: number, clientY: number): boolean => {
      const hovered = findHoveredCompartment(clientX, clientY);
      setFloatingDrag(null);
      if (hovered && hovered !== sourceCompId && onMoveItemToCompartment) {
        onMoveItemToCompartment(itemId, hovered);
        return true;
      }
      return false;
    },
    [findHoveredCompartment, onMoveItemToCompartment]
  );

  const handleReorderCompartmentItems = useCallback(
    (orderedIds: string[]) => {
      onReorderItems?.(orderedIds);
    },
    [onReorderItems]
  );

  const isTwoBay = design.columns === 2;
  const canCrossDrag =
    !readOnly &&
    design.compartments.length > 1 &&
    Boolean(onMoveItemToCompartment);

  // Fixed physical 180 cm (6u) cabinet scale matching Cabinet Studio
  const leftUsedUnits = useMemo(
    () => leftCompartments.reduce((sum, c) => sum + c.heightUnits, 0),
    [leftCompartments]
  );
  const leftRemainingUnits = Math.max(
    0,
    CABINET_MAX_UNITS_PER_BAY - leftUsedUnits
  );
  const rightRemainingUnits = useMemo(
    () =>
      Math.max(
        0,
        CABINET_MAX_UNITS_PER_BAY -
          rightCompartments.reduce((sum, c) => sum + c.heightUnits, 0)
      ),
    [rightCompartments]
  );

  // Match Cabinet Studio's proportional 10 cm scale while keeping 1-Bay snug with zero wasted shoe-rack gap
  const baysHeight = isTwoBay
    ? 556
    : Math.max(260, Math.min(584, Math.round(leftUsedUnits * 35)));
  const leftSplitRatio = clampBaySplitRatio(design.baySplitRatio);
  const rightSplitRatio = 1 - leftSplitRatio;

  return (
    <View
      style={[
        styles.cabinetOuter,
        {
          borderColor: material.frameDark,
          backgroundColor: material.frameBase,
        },
      ]}
    >
      {/* Architectural Crown Header Bar matching saved wood finish */}
      <View
        style={[
          styles.cabinetTopBar,
          {
            backgroundColor: material.frameBase,
            borderBottomColor: material.frameDark,
          },
        ]}
      >
        <View style={styles.crownTitleWrap}>
          <Text style={[styles.cabinetBrand, { color: crownTextColor }]}>
            ATELIER WARDROBE
          </Text>
          <Text style={[styles.cabinetMaterialTag, { color: crownSubColor }]}>
            {material.label}
          </Text>
        </View>

        <View style={styles.cabinetTopRight}>
          {!readOnly && onOpenStudio && (
            <Pressable
              onPress={onOpenStudio}
              accessibilityLabel="Open Cabinet Studio"
              style={({ pressed }) => [
                styles.crownStudioPill,
                { backgroundColor: crownPillBg },
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name="tune-variant"
                size={12}
                color={crownTextColor}
              />
              <Text style={[styles.crownStudioText, { color: crownTextColor }]}>
                Studio
              </Text>
            </Pressable>
          )}

          {showCrownDoorToggle && hasDoors && (
            <Pressable
              onPress={() => onChangeMode(isClosed ? 'open' : 'closed')}
              accessibilityLabel="Toggle cabinet doors"
              style={({ pressed }) => [
                styles.crownDoorBtn,
                { backgroundColor: crownPillBg },
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name={
                  isSlidingStyle
                    ? 'door-sliding'
                    : isClosed
                      ? 'door-open'
                      : 'wardrobe-outline'
                }
                size={15}
                color={crownTextColor}
              />
            </Pressable>
          )}
        </View>
      </View>

      {/* Sliding Top Track */}
      {isSlidingStyle && (
        <View style={styles.slidingTrack}>
          <View style={styles.slidingTrackGroove} />
        </View>
      )}

      {/* Cabinet Stage: Interior Bays + Doors Overlay */}
      <View
        ref={cabinetStageRef}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && Math.abs(w - stageWidth) > 1) {
            setStageWidth(w);
          }
        }}
        style={[
          styles.cabinetStage,
          { backgroundColor: interior.wallColor },
          isClosed && styles.cabinetStageClosed,
        ]}
      >
        {/* Recessed Top Interior Shadow */}
        <View
          style={[
            styles.interiorTopShadow,
            { backgroundColor: interior.recessShadow },
          ]}
          pointerEvents="none"
        />

        {/* Interior Compartments Layout (1-Bay or 2-Bay) — Exact Match with Cabinet Studio */}
        <View
          style={[
            styles.cabinetWoodFrameInner,
            { backgroundColor: material.frameBase },
          ]}
        >
          {design.compartments.length === 0 ? (
            <View
              style={[
                styles.emptyCabinetShell,
                {
                  backgroundColor: interior.wallColor,
                  borderColor: material.frameDark,
                },
              ]}
            >
              <MaterialCommunityIcons
                name="wardrobe-outline"
                size={28}
                color={interior.labelColor}
              />
              <Text
                style={[styles.emptyShellTitle, { color: interior.labelColor }]}
              >
                Your custom cabinet is empty
              </Text>
              <Text
                style={[styles.emptyShellSub, { color: interior.labelColor }]}
              >
                Add hanging rails, shelves, drawers, or shoe racks in Cabinet
                Studio.
              </Text>
              {onOpenStudio && (
                <Pressable
                  onPress={onOpenStudio}
                  style={({ pressed }) => [
                    styles.emptyShellCta,
                    pressed && styles.pressed,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="tune-variant"
                    size={15}
                    color={colors.onPrimary}
                  />
                  <Text style={styles.emptyShellCtaText}>
                    Open Cabinet Studio
                  </Text>
                </Pressable>
              )}
            </View>
          ) : (
            <View
              style={[
                styles.baysRow,
                {
                  height: baysHeight,
                  backgroundColor: interior.wallColor,
                  borderColor: material.frameDark,
                },
              ]}
            >
              {/* LEFT / FULL BAY */}
              <View
                style={[
                  styles.bayColumn,
                  { flex: isTwoBay ? leftSplitRatio : 1 },
                ]}
              >
                {leftCompartments.length > 0 ? (
                  leftCompartments.map((comp, idx) => (
                    <React.Fragment key={comp.id}>
                      {idx > 0 && (
                        <View
                          style={[
                            styles.bayHorizontalDivider,
                            {
                              backgroundColor: material.shelfFace,
                              borderTopColor: material.frameHighlight,
                              borderBottomColor: material.frameDark,
                            },
                          ]}
                        />
                      )}
                      <LiveCabinetCompartment
                        compartment={comp}
                        items={itemsByCompartment[comp.id] ?? []}
                        compact={isTwoBay}
                        readOnly={readOnly}
                        material={material}
                        interior={interior}
                        swayRotate={swayRotate}
                        canCrossDrag={canCrossDrag}
                        isDropTarget={
                          floatingDrag !== null &&
                          floatingDrag.hoveredCompId === comp.id &&
                          floatingDrag.sourceCompId !== comp.id
                        }
                        floatingDragItemId={
                          floatingDrag &&
                          floatingDrag.hoveredCompId !== floatingDrag.sourceCompId
                            ? floatingDrag.item.id
                            : null
                        }
                        onRegisterRef={registerCompartmentRef}
                        onCrossDragStart={handleCrossDragStart}
                        onCrossDragMove={handleCrossDragMove}
                        onCrossDragEnd={handleCrossDragEnd}
                        onSelectItem={onSelectItem}
                        onAddPress={
                          !readOnly && onAddPress
                            ? () =>
                                onAddPress(
                                  defaultCategoryForCompartment(comp.type)
                                )
                            : undefined
                        }
                        onReorder={
                          readOnly ? undefined : handleReorderCompartmentItems
                        }
                        onDragStateChange={onDragStateChange}
                      />
                    </React.Fragment>
                  ))
                ) : (
                  <EmptyBayNotice
                    label="Left Bay"
                    interior={interior}
                    onOpenStudio={onOpenStudio}
                  />
                )}
                {isTwoBay &&
                  leftCompartments.length > 0 &&
                  leftRemainingUnits > 0 && (
                    <View
                      style={[
                        styles.liveOpenSpace,
                        {
                          flex: leftRemainingUnits,
                          borderTopColor: interior.dividerTint,
                        },
                      ]}
                    />
                  )}
              </View>

              {/* CENTER VERTICAL MULLION + RIGHT BAY (when 2-Bay) */}
              {isTwoBay && (
                <>
                  <View
                    style={[
                      styles.centerMullion,
                      {
                        backgroundColor: material.frameBase,
                        borderLeftColor: material.frameHighlight,
                        borderRightColor: material.frameDark,
                      },
                    ]}
                  />
                  <View
                    style={[styles.bayColumn, { flex: rightSplitRatio }]}
                  >
                    {rightCompartments.length > 0 ? (
                      rightCompartments.map((comp, idx) => (
                        <React.Fragment key={comp.id}>
                          {idx > 0 && (
                            <View
                              style={[
                                styles.bayHorizontalDivider,
                                {
                                  backgroundColor: material.shelfFace,
                                  borderTopColor: material.frameHighlight,
                                  borderBottomColor: material.frameDark,
                                },
                              ]}
                            />
                          )}
                          <LiveCabinetCompartment
                            compartment={comp}
                            items={itemsByCompartment[comp.id] ?? []}
                            compact={isTwoBay}
                            readOnly={readOnly}
                            material={material}
                            interior={interior}
                            swayRotate={swayRotate}
                            canCrossDrag={canCrossDrag}
                            isDropTarget={
                              floatingDrag !== null &&
                              floatingDrag.hoveredCompId === comp.id &&
                              floatingDrag.sourceCompId !== comp.id
                            }
                            floatingDragItemId={
                              floatingDrag &&
                              floatingDrag.hoveredCompId !==
                                floatingDrag.sourceCompId
                                ? floatingDrag.item.id
                                : null
                            }
                            onRegisterRef={registerCompartmentRef}
                            onCrossDragStart={handleCrossDragStart}
                            onCrossDragMove={handleCrossDragMove}
                            onCrossDragEnd={handleCrossDragEnd}
                            onSelectItem={onSelectItem}
                            onAddPress={
                              !readOnly && onAddPress
                                ? () =>
                                    onAddPress(
                                      defaultCategoryForCompartment(comp.type)
                                    )
                                : undefined
                            }
                            onReorder={
                              readOnly
                                ? undefined
                                : handleReorderCompartmentItems
                            }
                            onDragStateChange={onDragStateChange}
                          />
                        </React.Fragment>
                      ))
                    ) : (
                      <EmptyBayNotice
                        label="Right Bay"
                        interior={interior}
                        onOpenStudio={onOpenStudio}
                      />
                    )}
                    {rightCompartments.length > 0 && rightRemainingUnits > 0 && (
                      <View
                        style={[
                          styles.liveOpenSpace,
                          {
                            flex: rightRemainingUnits,
                            borderTopColor: interior.dividerTint,
                          },
                        ]}
                      />
                    )}
                  </View>
                </>
              )}
            </View>
          )}

          {/* Footer Action Row — Cleanly separated below the wood interior */}
          {(!readOnly || hasDoors) && (
            <View style={styles.cabinetActionBar}>
              <View style={styles.cabinetActionRow}>
                {!readOnly && onAddPress && (
                  <Pressable
                    onPress={() => onAddPress()}
                    style={({ pressed }) => [
                      styles.actionPillNavy,
                      pressed && styles.pressed,
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="plus-box-outline"
                      size={15}
                      color={colors.success}
                    />
                    <Text style={styles.actionPillNavyText}>Add Piece</Text>
                  </Pressable>
                )}

                {hasDoors ? (
                  <Pressable
                    onPress={() => onChangeMode('closed')}
                    style={({ pressed }) => [
                      styles.actionPillNeutral,
                      pressed && styles.pressed,
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={isSlidingStyle ? 'door-sliding' : 'door-closed'}
                      size={15}
                      color={colors.onSurfaceVariant}
                    />
                    <Text style={styles.actionPillNeutralText}>
                      Close Doors
                    </Text>
                  </Pressable>
                ) : !readOnly && onOpenStudio ? (
                  <Pressable
                    onPress={onOpenStudio}
                    style={({ pressed }) => [
                      styles.actionPillNeutral,
                      pressed && styles.pressed,
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="tune-variant"
                      size={15}
                      color={colors.onSurfaceVariant}
                    />
                    <Text style={styles.actionPillNeutralText}>
                      Edit Cabinet
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          )}
        </View>

        {/* FLOATING CROSS-RAIL DRAG GHOST CARD */}
        {floatingDrag &&
          floatingDrag.hoveredCompId !== floatingDrag.sourceCompId && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.floatingGhostWrap,
                {
                  width: floatingDrag.width,
                  transform: [
                    { translateX: ghostPos.x },
                    { translateY: ghostPos.y },
                    { scale: 1.08 },
                  ],
                },
              ]}
            >
              <View
                style={[
                  styles.garmentFrame,
                  styles.garmentFrameDragging,
                  {
                    width: floatingDrag.width,
                    height: floatingDrag.height,
                  },
                ]}
              >
                <Image
                  source={{ uri: floatingDrag.item.imageUri }}
                  style={styles.slotImage}
                  contentFit="cover"
                />
              </View>
              <View style={styles.floatingGhostBadge}>
                <Text style={styles.floatingGhostLabel} numberOfLines={1}>
                  {floatingDrag.item.name}
                </Text>
              </View>
            </Animated.View>
          )}

        {/* SINGLE SLIDING DOOR OVERLAY — glides right-to-left when closing, left-to-right when opening */}
        {isSlidingStyle && (
          <Animated.View
            pointerEvents={isClosed ? 'auto' : 'none'}
            style={[styles.doorsOverlay, { opacity: doorOpacity }]}
          >
            <Pressable
              onPress={() => onChangeMode('open')}
              accessibilityLabel="Slide wardrobe door open"
              style={styles.doorsPressable}
            >
              <View
                style={[
                  styles.doorsRow,
                  { backgroundColor: material.frameDark },
                ]}
              >
                <Animated.View
                  style={[
                    styles.slidingDoorLeaf,
                    {
                      borderColor: material.frameDark,
                      backgroundColor: material.isDark
                        ? 'rgba(38, 34, 30, 0.9)'
                        : 'rgba(244, 239, 231, 0.94)',
                      transform: [{ translateX: singleSlideShift }],
                    },
                  ]}
                >
                  <View style={styles.flutedRibsRow} pointerEvents="none">
                    {Array.from({ length: 18 }).map((_, idx) => (
                      <View
                        key={idx}
                        style={[
                          styles.flutedRib,
                          {
                            borderRightColor: material.isDark
                              ? 'rgba(255,255,255,0.09)'
                              : 'rgba(92,64,40,0.1)',
                          },
                        ]}
                      />
                    ))}
                  </View>
                  <View
                    style={[
                      styles.slidingDoorHandle,
                      styles.slidingDoorHandleRight,
                      { backgroundColor: material.handleColor },
                    ]}
                  />
                </Animated.View>
              </View>

              <View style={styles.closedFooter}>
                <View>
                  <Text style={styles.closedPrompt}>
                    Tap door to slide open
                  </Text>
                  <Text style={styles.closedSub}>
                    {items.length} {items.length === 1 ? 'piece' : 'pieces'}{' '}
                    inside · {design.compartments.length}{' '}
                    {design.compartments.length === 1
                      ? 'compartment'
                      : 'compartments'}
                  </Text>
                </View>
                <View style={styles.closedOpenIcon}>
                  <MaterialCommunityIcons
                    name="door-sliding"
                    size={18}
                    color={colors.secondary}
                  />
                </View>
              </View>
            </Pressable>
          </Animated.View>
        )}

        {/* HINGED 3D SWINGING DOUBLE DOORS OVERLAY (when style === 'hinged') */}
        {isHingedStyle && (
          <Animated.View
            pointerEvents={isClosed ? 'auto' : 'none'}
            style={[styles.doorsOverlay, { opacity: doorOpacity }]}
          >
            <Pressable
              onPress={() => onChangeMode('open')}
              accessibilityLabel="Open Atelier Wardrobe doors"
              style={styles.doorsPressable}
            >
              <View
                style={[
                  styles.doorsRow,
                  { backgroundColor: material.frameDark },
                ]}
              >
                <Animated.View
                  style={[
                    styles.doorPanel,
                    leftOriginStyle,
                    {
                      backgroundColor: material.frameBase,
                      borderColor: material.frameDark,
                      transform: [
                        { perspective: 950 },
                        { translateX: leftDoorShift },
                        { rotateY: leftDoorRotate },
                      ],
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.doorInnerBevel,
                      { borderColor: material.frameHighlight },
                    ]}
                  />
                  <View
                    style={[
                      styles.doorHandle,
                      styles.doorHandleRight,
                      { backgroundColor: material.handleColor },
                    ]}
                  />
                </Animated.View>

                <View
                  style={[
                    styles.doorSeam,
                    { backgroundColor: material.frameDark },
                  ]}
                />

                <Animated.View
                  style={[
                    styles.doorPanel,
                    rightOriginStyle,
                    {
                      backgroundColor: material.frameBase,
                      borderColor: material.frameDark,
                      transform: [
                        { perspective: 950 },
                        { translateX: rightDoorShift },
                        { rotateY: rightDoorRotate },
                      ],
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.doorInnerBevel,
                      { borderColor: material.frameHighlight },
                    ]}
                  />
                  <View
                    style={[
                      styles.doorHandle,
                      styles.doorHandleLeft,
                      { backgroundColor: material.handleColor },
                    ]}
                  />
                </Animated.View>
              </View>

              <View style={styles.closedFooter}>
                <View>
                  <Text style={styles.closedPrompt}>
                    Tap doors to swing open
                  </Text>
                  <Text style={styles.closedSub}>
                    {items.length} {items.length === 1 ? 'piece' : 'pieces'}{' '}
                    inside · {design.compartments.length}{' '}
                    {design.compartments.length === 1
                      ? 'compartment'
                      : 'compartments'}
                  </Text>
                </View>
                <View style={styles.closedOpenIcon}>
                  <MaterialCommunityIcons
                    name="door-open"
                    size={18}
                    color={colors.secondary}
                  />
                </View>
              </View>
            </Pressable>
          </Animated.View>
        )}
      </View>

      {/* Bottom Plinth Base */}
      <View
        style={[
          styles.cabinetPlinth,
          {
            backgroundColor: material.frameDark,
            borderTopColor: material.frameHighlight,
          },
        ]}
      >
        <Text style={styles.plinthMeta}>
          {statusLabel} · {design.columns === 2 ? '2-Bay' : '1-Bay'}
        </Text>
        <Text style={styles.plinthMeta}>
          {items.length} {items.length === 1 ? 'piece' : 'pieces'}
        </Text>
      </View>
    </View>
  );
}

function EmptyBayNotice({
  label,
  interior,
  onOpenStudio,
}: {
  label: string;
  interior: InteriorSpec;
  onOpenStudio?: () => void;
}) {
  return (
    <Pressable
      onPress={onOpenStudio}
      style={[styles.emptyBayBox, { borderColor: interior.dividerTint }]}
    >
      <MaterialCommunityIcons
        name="plus-circle-outline"
        size={18}
        color={interior.labelColor}
      />
      <Text style={[styles.emptyBayTitle, { color: interior.labelColor }]}>
        {label}
      </Text>
      <Text style={[styles.emptyBayHint, { color: interior.labelColor }]}>
        Add in Studio
      </Text>
    </Pressable>
  );
}

interface DragReorderState {
  id: string;
  startIndex: number;
  targetIndex: number;
}

const HOLD_DELAY_MS = 220;

function useHorizontalDragReorder(
  items: ClothingItem[],
  slotPitch: number,
  canCrossDrag: boolean,
  onReorder?: (orderedIds: string[]) => void,
  onDragStateChange?: (dragging: boolean) => void,
  onMousePanScroll?: (dxFromStart: number, isStart: boolean) => void,
  onCrossStart?: (item: ClothingItem, clientX: number, clientY: number) => void,
  onCrossMove?: (clientX: number, clientY: number) => string | null,
  onCrossEnd?: (itemId: string, clientX: number, clientY: number) => boolean
) {
  const [dragState, setDragState] = useState<DragReorderState | null>(null);
  const [dragX] = useState(() => new Animated.Value(0));
  const [liftAnim] = useState(() => new Animated.Value(0));

  const itemsRef = useRef(items);
  const canCrossDragRef = useRef(canCrossDrag);
  const onReorderRef = useRef(onReorder);
  const onDragStateChangeRef = useRef(onDragStateChange);
  const onMousePanScrollRef = useRef(onMousePanScroll);
  const onCrossStartRef = useRef(onCrossStart);
  const onCrossMoveRef = useRef(onCrossMove);
  const onCrossEndRef = useRef(onCrossEnd);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeDragRef = useRef<{
    id: string;
    startIndex: number;
    targetIndex: number;
    startClientX: number;
    lastClientX: number;
    lastClientY: number;
  } | null>(null);
  const suppressPressUntilRef = useRef(0);
  const webCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    canCrossDragRef.current = canCrossDrag;
  }, [canCrossDrag]);

  useEffect(() => {
    onReorderRef.current = onReorder;
  }, [onReorder]);

  useEffect(() => {
    onDragStateChangeRef.current = onDragStateChange;
  }, [onDragStateChange]);

  useEffect(() => {
    onMousePanScrollRef.current = onMousePanScroll;
  }, [onMousePanScroll]);

  useEffect(() => {
    onCrossStartRef.current = onCrossStart;
  }, [onCrossStart]);

  useEffect(() => {
    onCrossMoveRef.current = onCrossMove;
  }, [onCrossMove]);

  useEffect(() => {
    onCrossEndRef.current = onCrossEnd;
  }, [onCrossEnd]);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const cleanupWebListeners = useCallback(() => {
    if (webCleanupRef.current) {
      webCleanupRef.current();
      webCleanupRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearHoldTimer();
      cleanupWebListeners();
    };
  }, [clearHoldTimer, cleanupWebListeners]);

  const activateDrag = useCallback(
    (
      itemId: string,
      startIndex: number,
      startClientX: number,
      startClientY: number
    ) => {
      clearHoldTimer();
      activeDragRef.current = {
        id: itemId,
        startIndex,
        targetIndex: startIndex,
        startClientX,
        lastClientX: startClientX,
        lastClientY: startClientY,
      };
      dragX.stopAnimation();
      dragX.setValue(0);
      liftAnim.stopAnimation();
      liftAnim.setValue(0);
      setDragState({ id: itemId, startIndex, targetIndex: startIndex });
      onDragStateChangeRef.current?.(true);

      const draggedItem = itemsRef.current.find((i) => i.id === itemId);
      if (draggedItem && canCrossDragRef.current) {
        onCrossStartRef.current?.(draggedItem, startClientX, startClientY);
      }

      Animated.spring(liftAnim, {
        toValue: 1,
        friction: 6,
        tension: 140,
        useNativeDriver: true,
      }).start();
    },
    [clearHoldTimer, dragX, liftAnim]
  );

  const updateDragPosition = useCallback(
    (clientX: number, clientY: number) => {
      const active = activeDragRef.current;
      if (!active) return;

      active.lastClientX = clientX;
      active.lastClientY = clientY;

      if (canCrossDragRef.current) {
        onCrossMoveRef.current?.(clientX, clientY);
      }

      const count = itemsRef.current.length;
      const minDx = -active.startIndex * slotPitch - 18;
      const maxDx = (count - 1 - active.startIndex) * slotPitch + 18;
      const rawDx = clientX - active.startClientX;
      const clampedDx = Math.max(minDx, Math.min(maxDx, rawDx));

      dragX.setValue(clampedDx);

      const shiftSlots = Math.round(clampedDx / slotPitch);
      const nextTarget = Math.max(
        0,
        Math.min(count - 1, active.startIndex + shiftSlots)
      );
      if (nextTarget !== active.targetIndex) {
        active.targetIndex = nextTarget;
        setDragState({
          id: active.id,
          startIndex: active.startIndex,
          targetIndex: nextTarget,
        });
      }
    },
    [dragX, slotPitch]
  );

  const finishDrag = useCallback(() => {
    clearHoldTimer();
    cleanupWebListeners();

    const active = activeDragRef.current;
    if (!active) return;

    activeDragRef.current = null;
    suppressPressUntilRef.current = Date.now() + 260;
    onDragStateChangeRef.current?.(false);

    if (canCrossDragRef.current && onCrossEndRef.current) {
      const movedAcross = onCrossEndRef.current(
        active.id,
        active.lastClientX,
        active.lastClientY
      );
      if (movedAcross) {
        dragX.stopAnimation();
        dragX.setValue(0);
        liftAnim.stopAnimation();
        liftAnim.setValue(0);
        setDragState(null);
        return;
      }
    }

    if (active.targetIndex !== active.startIndex) {
      const ids = itemsRef.current.map((i) => i.id);
      if (
        active.startIndex >= 0 &&
        active.startIndex < ids.length &&
        active.targetIndex >= 0 &&
        active.targetIndex < ids.length
      ) {
        const [moved] = ids.splice(active.startIndex, 1);
        ids.splice(active.targetIndex, 0, moved);
        dragX.stopAnimation();
        dragX.setValue(0);
        liftAnim.stopAnimation();
        liftAnim.setValue(0);
        setDragState(null);
        onReorderRef.current?.(ids);
        return;
      }
    }

    Animated.parallel([
      Animated.spring(dragX, {
        toValue: 0,
        friction: 7,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.timing(liftAnim, {
        toValue: 0,
        duration: 140,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setDragState(null);
    });
  }, [clearHoldTimer, cleanupWebListeners, dragX, liftAnim]);

  const handlePressIn = useCallback(
    (itemId: string, index: number, e: GestureResponderEvent) => {
      clearHoldTimer();
      cleanupWebListeners();

      const startX = e.nativeEvent.pageX;
      const startY = e.nativeEvent.pageY;
      let latestX = startX;
      let latestY = startY;
      let isMousePanning = false;

      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        const onPointerMove = (pe: PointerEvent) => {
          latestX = pe.clientX;
          latestY = pe.clientY;
          if (isMousePanning) {
            pe.preventDefault();
            onMousePanScrollRef.current?.(pe.clientX - startX, false);
            return;
          }
          if (!activeDragRef.current) {
            const dx = pe.clientX - startX;
            const dy = pe.clientY - startY;
            if (Math.hypot(dx, dy) > 7) {
              clearHoldTimer();
              // On desktop mouse, immediate horizontal drag smoothly scrolls the shelf/rail
              if (
                pe.pointerType === 'mouse' &&
                Math.abs(dx) > Math.abs(dy) &&
                onMousePanScrollRef.current
              ) {
                isMousePanning = true;
                onMousePanScrollRef.current(0, true);
                onMousePanScrollRef.current(dx, false);
                pe.preventDefault();
                return;
              }
              cleanupWebListeners();
            }
            return;
          }
          pe.preventDefault();
          updateDragPosition(pe.clientX, pe.clientY);
        };

        const onTouchMove = (te: TouchEvent) => {
          if (!activeDragRef.current) return;
          if (te.cancelable) te.preventDefault();
          const touch = te.touches[0];
          if (touch) {
            updateDragPosition(touch.clientX, touch.clientY);
          }
        };

        const onPointerEnd = () => {
          if (isMousePanning) {
            isMousePanning = false;
            suppressPressUntilRef.current = Date.now() + 220;
            cleanupWebListeners();
            return;
          }
          if (activeDragRef.current) {
            finishDrag();
          } else {
            clearHoldTimer();
            cleanupWebListeners();
          }
        };

        window.addEventListener('pointermove', onPointerMove, {
          passive: false,
        });
        window.addEventListener('touchmove', onTouchMove, { passive: false });
        window.addEventListener('pointerup', onPointerEnd);
        window.addEventListener('pointercancel', onPointerEnd);
        webCleanupRef.current = () => {
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('touchmove', onTouchMove);
          window.removeEventListener('pointerup', onPointerEnd);
          window.removeEventListener('pointercancel', onPointerEnd);
        };
      }

      if (itemsRef.current.length > 1 || canCrossDragRef.current) {
        holdTimerRef.current = setTimeout(() => {
          if (!isMousePanning) {
            activateDrag(itemId, index, latestX, latestY);
          }
        }, HOLD_DELAY_MS);
      }
    },
    [
      activateDrag,
      clearHoldTimer,
      cleanupWebListeners,
      finishDrag,
      updateDragPosition,
    ]
  );

  const handlePressOut = useCallback(() => {
    if (!activeDragRef.current) {
      clearHoldTimer();
      cleanupWebListeners();
    }
  }, [clearHoldTimer, cleanupWebListeners]);

  const shouldSuppressPress = useCallback(() => {
    return (
      activeDragRef.current !== null ||
      Date.now() < suppressPressUntilRef.current
    );
  }, []);

  const isDragActive = useCallback(() => activeDragRef.current !== null, []);

  return {
    dragState,
    dragX,
    liftAnim,
    handlePressIn,
    handlePressOut,
    updateDragPosition,
    finishDrag,
    shouldSuppressPress,
    isDragActive,
  };
}

function ReorderableSlot({
  isDraggingThis,
  isAnyDragging,
  neighborShift,
  dragX,
  liftAnim,
  children,
}: {
  isDraggingThis: boolean;
  isAnyDragging: boolean;
  neighborShift: number;
  dragX: Animated.Value;
  liftAnim: Animated.Value;
  children: React.ReactNode;
}) {
  const [shiftAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!isAnyDragging || isDraggingThis) {
      shiftAnim.stopAnimation();
      shiftAnim.setValue(0);
      return;
    }
    Animated.timing(shiftAnim, {
      toValue: neighborShift,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [isAnyDragging, isDraggingThis, neighborShift, shiftAnim]);

  const liftScale = liftAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.06],
  });
  const liftY = liftAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -6],
  });

  const webDragStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({
          userSelect: 'none',
          WebkitUserSelect: 'none',
          WebkitTouchCallout: 'none',
          cursor: isDraggingThis ? 'grabbing' : 'pointer',
          touchAction: isAnyDragging ? 'none' : 'pan-x pan-y',
        } as unknown as ViewStyle)
      : {};

  return (
    <Animated.View
      style={[
        webDragStyle,
        isDraggingThis && styles.draggingSlotElevated,
        {
          transform: isDraggingThis
            ? [{ translateX: dragX }, { translateY: liftY }, { scale: liftScale }]
            : isAnyDragging
              ? [{ translateX: shiftAnim }]
              : [],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function getNeighborShift(
  dragState: DragReorderState | null,
  index: number,
  slotPitch: number
): number {
  if (!dragState) return 0;
  if (
    dragState.startIndex < dragState.targetIndex &&
    index > dragState.startIndex &&
    index <= dragState.targetIndex
  ) {
    return -slotPitch;
  }
  if (
    dragState.startIndex > dragState.targetIndex &&
    index >= dragState.targetIndex &&
    index < dragState.startIndex
  ) {
    return slotPitch;
  }
  return 0;
}

function LiveCabinetCompartment({
  compartment,
  items,
  compact,
  readOnly,
  material,
  interior,
  swayRotate,
  canCrossDrag,
  isDropTarget,
  floatingDragItemId,
  onRegisterRef,
  onCrossDragStart,
  onCrossDragMove,
  onCrossDragEnd,
  onSelectItem,
  onAddPress,
  onReorder,
  onDragStateChange,
}: {
  compartment: CabinetCompartment;
  items: ClothingItem[];
  compact: boolean;
  readOnly?: boolean;
  material: MaterialSpec;
  interior: InteriorSpec;
  swayRotate: Animated.AnimatedInterpolation<string>;
  canCrossDrag: boolean;
  isDropTarget: boolean;
  floatingDragItemId: string | null;
  onRegisterRef: (
    compId: string,
    node: React.ComponentRef<typeof View> | null
  ) => void;
  onCrossDragStart: (
    item: ClothingItem,
    sourceCompId: string,
    clientX: number,
    clientY: number,
    width: number,
    height: number
  ) => void;
  onCrossDragMove: (
    clientX: number,
    clientY: number,
    width: number,
    height: number
  ) => string | null;
  onCrossDragEnd: (
    itemId: string,
    sourceCompId: string,
    clientX: number,
    clientY: number
  ) => boolean;
  onSelectItem: (item: ClothingItem) => void;
  onAddPress?: () => void;
  onReorder?: (orderedIds: string[]) => void;
  onDragStateChange?: (dragging: boolean) => void;
}) {
  const meta = getCompartmentMeta(compartment.type);
  const isHanging = compartment.type === 'hanging';
  const isShoes = compartment.type === 'shoes';
  const isDrawers = compartment.type === 'drawers';
  const isShelves = compartment.type === 'shelves';
  const isBags = compartment.type === 'bags';
  const isAccessories = compartment.type === 'accessories';

  const isCompactHeight = compartment.heightUnits <= 3;
  const cardWidth = isShoes
    ? compact
      ? 78
      : 104
    : compact
      ? 68
      : 94;
  const cardHeight = isShoes
    ? compact
      ? 48
      : isCompactHeight
        ? 58
        : 70
    : isAccessories || isDrawers
      ? compact
        ? 50
        : isCompactHeight
          ? 56
          : 70
      : isBags || isShelves
        ? compact
          ? isCompactHeight
            ? 52
            : 74
          : isCompactHeight
            ? 62
            : 94
        : compact
          ? isCompactHeight
            ? 54
            : 80
          : isCompactHeight
            ? 66
            : 112;
  const gap = compact ? 7 : spacing.gutterMd;
  const slotPitch = cardWidth + gap;

  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView> | null>(
    null
  );
  const panStartScrollXRef = useRef(0);
  const [slideSway] = useState(() => new Animated.Value(0));
  const lastScrollXRef = useRef(0);
  const smoothedTiltRef = useRef(0);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMousePanScroll = useCallback(
    (dxFromStart: number, isStart: boolean) => {
      if (isStart) {
        panStartScrollXRef.current = lastScrollXRef.current;
        return;
      }
      const nextX = Math.max(0, panStartScrollXRef.current - dxFromStart);
      scrollViewRef.current?.scrollTo({ x: nextX, animated: false });
    },
    []
  );

  const {
    dragState,
    dragX,
    liftAnim,
    handlePressIn,
    handlePressOut,
    updateDragPosition,
    finishDrag,
    shouldSuppressPress,
    isDragActive,
  } = useHorizontalDragReorder(
    items,
    slotPitch,
    canCrossDrag,
    onReorder,
    onDragStateChange,
    handleMousePanScroll,
    (item, cx, cy) =>
      onCrossDragStart(item, compartment.id, cx, cy, cardWidth, cardHeight),
    (cx, cy) => onCrossDragMove(cx, cy, cardWidth, cardHeight),
    (itemId, cx, cy) => onCrossDragEnd(itemId, compartment.id, cx, cy)
  );

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    };
  }, []);

  const triggerPendulumSettle = () => {
    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    smoothedTiltRef.current = 0;
    Animated.spring(slideSway, {
      toValue: 0,
      friction: 3.2,
      tension: 62,
      useNativeDriver: true,
    }).start();
  };

  const handleRailScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const currentX = event.nativeEvent.contentOffset.x;
    const dx = currentX - lastScrollXRef.current;
    lastScrollXRef.current = currentX;

    if (!isHanging || isDragActive()) return;
    if (Math.abs(dx) < 0.4) return;
    const rawTilt = Math.max(-1, Math.min(1, -dx / 18));
    const blended = smoothedTiltRef.current * 0.42 + rawTilt * 0.58;
    smoothedTiltRef.current = blended;

    slideSway.stopAnimation();
    slideSway.setValue(blended);

    if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    settleTimerRef.current = setTimeout(triggerPendulumSettle, 110);
  };

  const slideRotate = slideSway.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-8deg', '0deg', '8deg'],
  });
  const slideTurnY = slideSway.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['5deg', '0deg', '-5deg'],
  });

  const swayOriginStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({ transformOrigin: 'top center' } as unknown as ViewStyle)
      : {};

  const [isClosed, setIsClosed] = useState(false);
  const [coverAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(coverAnim, {
      toValue: isClosed ? 1 : 0,
      duration: 360,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [isClosed, coverAnim]);

  const isAnyDragging = dragState !== null;

  const isSlideDrawerCover = isDrawers || isAccessories;
  const isSlidingGlassCover = isBags || isShoes;
  const coverOpacity = coverAnim.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.92, 1],
  });
  const drawerSlideY = coverAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [38, 0],
  });
  const miniSlideLeftX = coverAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-110, 0],
  });
  const miniSlideRightX = coverAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [110, 0],
  });
  const miniLeftDoorRotate = coverAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['-86deg', '0deg'],
  });
  const miniRightDoorRotate = coverAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['86deg', '0deg'],
  });
  const miniLeftOrigin: ViewStyle =
    Platform.OS === 'web'
      ? ({ transformOrigin: 'left center' } as unknown as ViewStyle)
      : {};
  const miniRightOrigin: ViewStyle =
    Platform.OS === 'web'
      ? ({ transformOrigin: 'right center' } as unknown as ViewStyle)
      : {};

  return (
    <View
      ref={(node) => onRegisterRef(compartment.id, node)}
      style={[
        styles.compBlock,
        {
          flex: compartment.heightUnits,
          backgroundColor: isDrawers
            ? material.drawerFace
            : interior.wallColor,
        },
        isDropTarget && styles.compDropTargetActive,
      ]}
    >
      {/* Compartment Architectural Header */}
      <View style={styles.compHeader}>
        <Text
          style={[
            styles.compTitle,
            {
              color: isDropTarget
                ? colors.secondary
                : isDrawers
                  ? material.isDark
                    ? '#FAF8F4'
                    : '#24201C'
                  : interior.isDark
                    ? '#E8DFD3'
                    : colors.secondary,
            },
          ]}
          numberOfLines={1}
        >
          {meta.label.toUpperCase()}
        </Text>
        <View style={styles.compHeaderRight}>
          <Text
            style={[
              styles.compSub,
              {
                color:
                  isDropTarget || isAnyDragging
                    ? colors.secondary
                    : isDrawers
                      ? material.isDark
                        ? 'rgba(250,248,244,0.7)'
                        : 'rgba(36,32,28,0.6)'
                      : interior.labelColor,
              },
            ]}
            numberOfLines={1}
          >
            {isDropTarget
              ? 'Drop here'
              : isAnyDragging
                ? 'Drag to move'
                : `${items.length}`}
          </Text>
          {!isAnyDragging && !isDropTarget && (
            <Pressable
              onPress={() => setIsClosed(true)}
              accessibilityLabel={`Close ${meta.label}`}
              hitSlop={6}
              style={({ pressed }) => [
                styles.compCloseBtn,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name={
                  isSlideDrawerCover
                    ? 'chevron-up'
                    : isSlidingGlassCover
                      ? 'door-sliding'
                      : 'door-closed'
                }
                size={13}
                color={
                  isDrawers
                    ? material.isDark
                      ? 'rgba(250,248,244,0.82)'
                      : 'rgba(36,32,28,0.72)'
                    : interior.labelColor
                }
              />
            </Pressable>
          )}
        </View>
      </View>

      {/* Hanging Rod (for Hanging Rail compartments) */}
      {isHanging && (
        <View style={styles.rodAssembly}>
          <View
            style={[styles.rodCap, { backgroundColor: material.frameDark }]}
          />
          <View
            style={[styles.rodBar, { backgroundColor: material.rodColor }]}
          />
          <View
            style={[styles.rodCap, { backgroundColor: material.frameDark }]}
          />
        </View>
      )}

      {/* Horizontal Scrollable Clothing Cards */}
      <View
        style={[
          isHanging ? styles.railUnitHanging : styles.railUnitFlat,
          isShoes && styles.shoeRailContentAlign,
        ]}
        onMoveShouldSetResponder={() => Platform.OS !== 'web' && isDragActive()}
        onResponderMove={(e) =>
          updateDragPosition(e.nativeEvent.pageX, e.nativeEvent.pageY)
        }
        onResponderRelease={finishDrag}
        onResponderTerminate={finishDrag}
      >
        <ScrollView
          ref={scrollViewRef}
          horizontal
          nestedScrollEnabled
          scrollEnabled={!isAnyDragging}
          showsHorizontalScrollIndicator={false}
          style={styles.compScrollView}
          contentContainerStyle={[styles.railRow, { gap }]}
          scrollEventThrottle={16}
          onScroll={handleRailScroll}
          onScrollEndDrag={isHanging ? triggerPendulumSettle : undefined}
          onMomentumScrollEnd={isHanging ? triggerPendulumSettle : undefined}
        >
          {items.map((item, index) => {
            const isFloatingElsewhere = floatingDragItemId === item.id;
            const isDraggingThis =
              dragState?.id === item.id && !isFloatingElsewhere;
            const neighborShift = isFloatingElsewhere
              ? 0
              : getNeighborShift(dragState, index, slotPitch);

            const cardContent = (
              <Pressable
                onPressIn={
                  readOnly
                    ? undefined
                    : (e) => handlePressIn(item.id, index, e)
                }
                onPressOut={readOnly ? undefined : handlePressOut}
                onPress={() => {
                  if (!readOnly && shouldSuppressPress()) return;
                  onSelectItem(item);
                }}
                style={({ pressed }) => [
                  styles.slotWrap,
                  { width: cardWidth },
                  isFloatingElsewhere && styles.slotDimmedWhileFloating,
                  pressed && !isDraggingThis && styles.pressed,
                ]}
              >
                {isHanging && (
                  <ClosetHanger active compact={compact} />
                )}
                <View
                  style={[
                    styles.garmentFrame,
                    { width: cardWidth, height: cardHeight },
                    isShoes && styles.shoeTilt,
                    isBags && styles.bagFrame,
                    isAccessories && styles.accessoryFrame,
                    isDraggingThis && styles.garmentFrameDragging,
                  ]}
                >
                  <Image
                    source={{ uri: item.imageUri }}
                    style={[
                      styles.slotImage,
                      isShoes && { padding: 4 },
                    ]}
                    contentFit={isShoes ? 'contain' : 'cover'}
                    transition={180}
                    pointerEvents="none"
                  />
                </View>
                <Text
                  style={[
                    styles.slotCaption,
                    {
                      color: isDrawers
                        ? material.isDark
                          ? '#FAF8F4'
                          : '#24201C'
                        : interior.isDark
                          ? '#F5F0E8'
                          : colors.onSurface,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {item.name}
                </Text>
              </Pressable>
            );

            return (
              <ReorderableSlot
                key={item.id}
                isDraggingThis={isDraggingThis}
                isAnyDragging={isAnyDragging}
                neighborShift={neighborShift}
                dragX={dragX}
                liftAnim={liftAnim}
              >
                {isHanging ? (
                  <Animated.View
                    style={[
                      swayOriginStyle,
                      { transform: [{ rotate: swayRotate }] },
                    ]}
                  >
                    <Animated.View
                      style={[
                        swayOriginStyle,
                        {
                          transform: [
                            { perspective: 700 },
                            { rotate: slideRotate },
                            { rotateY: slideTurnY },
                          ],
                        },
                      ]}
                    >
                      {cardContent}
                    </Animated.View>
                  </Animated.View>
                ) : (
                  cardContent
                )}
              </ReorderableSlot>
            );
          })}

          {/* + Add Slot (hidden in read-only shared view) */}
          {!readOnly && onAddPress && (
            <Pressable
              onPress={onAddPress}
              style={({ pressed }) => [
                styles.slotWrap,
                { width: cardWidth },
                pressed && styles.pressed,
              ]}
            >
              {isHanging && <ClosetHanger active={false} compact={compact} />}
              <View
                style={[
                  styles.emptySlotFrame,
                  {
                    width: cardWidth,
                    height: cardHeight,
                    borderColor:
                      isDrawers && material.isDark
                        ? 'rgba(250, 248, 244, 0.36)'
                        : interior.isDark
                          ? 'rgba(250, 248, 244, 0.32)'
                          : material.frameDark,
                    backgroundColor:
                      isDrawers && material.isDark
                        ? 'rgba(255, 255, 255, 0.1)'
                        : interior.isDark
                          ? 'rgba(255, 255, 255, 0.08)'
                          : 'rgba(255, 255, 255, 0.65)',
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name="plus"
                  size={15}
                  color={
                    isDrawers && material.isDark
                      ? '#FAF8F4'
                      : interior.isDark
                        ? '#FAF8F4'
                        : interior.labelColor
                  }
                />
                <Text
                  style={[
                    styles.emptySlotTitle,
                    {
                      color:
                        isDrawers && material.isDark
                          ? '#FAF8F4'
                          : interior.isDark
                            ? '#FAF8F4'
                            : interior.labelColor,
                    },
                  ]}
                >
                  {isHanging ? 'Hang' : 'Add'}
                </Text>
              </View>
              <Text
                style={[
                  styles.emptySlotCaption,
                  {
                    color:
                      isDrawers && material.isDark
                        ? 'rgba(250, 248, 244, 0.85)'
                        : interior.isDark
                          ? 'rgba(250, 248, 244, 0.82)'
                          : interior.labelColor,
                  },
                ]}
                numberOfLines={1}
              >
                Empty
              </Text>
            </Pressable>
          )}
        </ScrollView>
      </View>

      {/* Architectural Hardware Accent per Compartment Type */}
      {isShelves && (
        <View
          style={[
            styles.shelfLedge,
            styles.accentAnchorBottom,
            {
              backgroundColor: material.shelfFace,
              borderTopColor: material.frameHighlight,
              borderBottomColor: material.frameDark,
            },
          ]}
        />
      )}
      {isShoes && (
        <View
          style={[
            styles.shoeTierRail,
            styles.accentAnchorBottom,
            { backgroundColor: material.handleColor },
          ]}
        />
      )}
      {isDrawers && (
        <View style={[styles.drawerPullRow, styles.accentAnchorBottom]}>
          <View
            style={[
              styles.drawerPullBar,
              { backgroundColor: material.handleColor },
            ]}
          />
        </View>
      )}

      {/* PER-COMPARTMENT ANIMATED CLOSE / OPEN COVER */}
      <Animated.View
        pointerEvents={isClosed && !isDropTarget ? 'auto' : 'none'}
        style={[
          styles.compCoverOverlay,
          { opacity: isDropTarget ? 0.25 : coverOpacity },
        ]}
      >
        <Pressable
          onPress={() => setIsClosed(false)}
          accessibilityLabel={`Open ${meta.label}`}
          style={styles.compCoverPressable}
        >
          {isSlideDrawerCover ? (
            /* Slide-shut Wood Drawer / Tray Front */
            <Animated.View
              style={[
                styles.compDrawerShutWrap,
                {
                  backgroundColor: material.frameDark,
                  transform: [{ translateY: drawerSlideY }],
                },
              ]}
            >
              {Array.from({
                length: isDrawers
                  ? Math.min(3, Math.max(1, Math.round(compartment.heightUnits / 3)))
                  : 1,
              }).map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.compDrawerShutPanel,
                    {
                      backgroundColor: material.drawerFace,
                      borderTopColor: material.frameHighlight,
                      borderBottomColor: material.frameDark,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.compDrawerShutPull,
                      { backgroundColor: material.handleColor },
                    ]}
                  />
                  {idx === 0 && (
                    <Text
                      style={[
                        styles.compClosedLabel,
                        {
                          color: material.isDark
                            ? 'rgba(250, 248, 244, 0.88)'
                            : 'rgba(36, 32, 28, 0.78)',
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {meta.shortLabel} · {items.length}
                    </Text>
                  )}
                </View>
              ))}
            </Animated.View>
          ) : isSlidingGlassCover ? (
            /* Sliding Fluted-Glass Boutique Doors (Bag Storage & Shoe Rack) */
            <View
              style={[
                styles.compMiniDoorsRow,
                { backgroundColor: 'rgba(36, 32, 28, 0.12)' },
              ]}
            >
              <Animated.View
                style={[
                  styles.compMiniSlideLeaf,
                  {
                    borderColor: material.frameDark,
                    backgroundColor: material.isDark
                      ? 'rgba(38, 34, 30, 0.84)'
                      : 'rgba(244, 239, 231, 0.88)',
                    transform: [{ translateX: miniSlideLeftX }],
                  },
                ]}
              >
                <View style={styles.flutedRibsRow} pointerEvents="none">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.flutedRib,
                        {
                          borderRightColor: material.isDark
                            ? 'rgba(255,255,255,0.09)'
                            : 'rgba(92,64,40,0.1)',
                        },
                      ]}
                    />
                  ))}
                </View>
                <View
                  style={[
                    styles.compMiniDoorHandle,
                    styles.compMiniDoorHandleRight,
                    { backgroundColor: material.handleColor },
                  ]}
                />
              </Animated.View>

              <Animated.View
                style={[
                  styles.compMiniSlideLeaf,
                  {
                    borderColor: material.frameDark,
                    backgroundColor: material.isDark
                      ? 'rgba(38, 34, 30, 0.84)'
                      : 'rgba(244, 239, 231, 0.88)',
                    transform: [{ translateX: miniSlideRightX }],
                  },
                ]}
              >
                <View style={styles.flutedRibsRow} pointerEvents="none">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <View
                      key={idx}
                      style={[
                        styles.flutedRib,
                        {
                          borderRightColor: material.isDark
                            ? 'rgba(255,255,255,0.09)'
                            : 'rgba(92,64,40,0.1)',
                        },
                      ]}
                    />
                  ))}
                </View>
                <View
                  style={[
                    styles.compMiniDoorHandle,
                    styles.compMiniDoorHandleLeft,
                    { backgroundColor: material.handleColor },
                  ]}
                />
              </Animated.View>

              <View style={styles.compClosedBadgeCenter} pointerEvents="none">
                <Text
                  style={[
                    styles.compClosedBadgeText,
                    {
                      color: material.isDark ? '#FAF8F4' : '#24201C',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {meta.shortLabel} · {items.length}
                </Text>
              </View>
            </View>
          ) : (
            /* Swinging Miniature Double Cabinet Doors (Hanging Rail & Shelves) */
            <View
              style={[
                styles.compMiniDoorsRow,
                { backgroundColor: material.frameDark },
              ]}
            >
              <Animated.View
                style={[
                  styles.compMiniDoorLeaf,
                  miniLeftOrigin,
                  {
                    backgroundColor: material.frameBase,
                    borderColor: material.frameDark,
                    transform: [
                      { perspective: 750 },
                      { rotateY: miniLeftDoorRotate },
                    ],
                  },
                ]}
              >
                <View
                  style={[
                    styles.compMiniDoorBevel,
                    { borderColor: material.frameHighlight },
                  ]}
                />
                <View
                  style={[
                    styles.compMiniDoorHandle,
                    styles.compMiniDoorHandleRight,
                    { backgroundColor: material.handleColor },
                  ]}
                />
              </Animated.View>

              <Animated.View
                style={[
                  styles.compMiniDoorLeaf,
                  miniRightOrigin,
                  {
                    backgroundColor: material.frameBase,
                    borderColor: material.frameDark,
                    transform: [
                      { perspective: 750 },
                      { rotateY: miniRightDoorRotate },
                    ],
                  },
                ]}
              >
                <View
                  style={[
                    styles.compMiniDoorBevel,
                    { borderColor: material.frameHighlight },
                  ]}
                />
                <View
                  style={[
                    styles.compMiniDoorHandle,
                    styles.compMiniDoorHandleLeft,
                    { backgroundColor: material.handleColor },
                  ]}
                />
              </Animated.View>

              <View style={styles.compClosedBadgeCenter} pointerEvents="none">
                <Text
                  style={[
                    styles.compClosedBadgeText,
                    {
                      color: material.isDark
                        ? '#FAF8F4'
                        : '#24201C',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {meta.shortLabel} · {items.length}
                </Text>
              </View>
            </View>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}

function ClosetHanger({
  active,
  compact,
}: {
  active: boolean;
  compact: boolean;
}) {
  const hookStroke = active ? '#5E5E5E' : '#8C8C8C';
  const collarFill = active ? '#777777' : '#A8A8A8';
  const bodyFill = active ? '#1B1C1C' : '#C7C6C6';
  const highlightOpacity = active ? 0.24 : 0.35;
  const barFill = active ? '#303031' : '#B0B0B0';
  const w = compact ? 52 : 64;
  const h = compact ? 20 : 25;

  return (
    <View style={[styles.hangerGraphic, { height: h }]} pointerEvents="none">
      <Svg width={w} height={h} viewBox="0 0 72 28">
        <Path
          d="M36 1.5 C33 1.5 31.5 3.3 31.5 5.4 C31.5 7.4 33.8 8.4 36 9.8 L36 12"
          fill="none"
          stroke={hookStroke}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Rect
          x={33.5}
          y={10.5}
          width={5}
          height={3}
          rx={1.2}
          fill={collarFill}
        />
        <Path
          d="M36 13 C27 13, 14 17.5, 6 21.5 C4.2 22.4, 4.8 25, 7 25 L65 25 C67.2 25, 67.8 22.4, 66 21.5 C58 17.5, 45 13, 36 13 Z"
          fill={bodyFill}
        />
        <Path
          d="M36 14.5 C28 14.5, 17 18.2, 10 21.6"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity={highlightOpacity}
          strokeWidth={1}
          strokeLinecap="round"
        />
        <Rect
          x={13}
          y={21.5}
          width={46}
          height={2.2}
          rx={1.1}
          fill={barFill}
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  cabinetOuter: {
    borderRadius: radius.lg,
    borderWidth: 2,
    overflow: 'hidden',
    shadowColor: '#24201C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 4,
  },
  cabinetTopBar: {
    paddingHorizontal: spacing.gutterMd + 2,
    paddingVertical: spacing.gutterSm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  crownTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  cabinetBrand: {
    ...typography.labelSm,
    letterSpacing: 1.3,
  },
  cabinetMaterialTag: {
    ...typography.bodySm,
    fontSize: 10,
  },
  cabinetTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  crownStudioPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  crownStudioText: {
    ...typography.labelSm,
    fontSize: 10,
  },
  crownDoorBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slidingTrack: {
    height: 6,
    backgroundColor: '#3A3632',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  slidingTrackGroove: {
    height: 2,
    backgroundColor: '#1E1C1A',
    borderRadius: 1,
  },
  cabinetStage: {
    position: 'relative',
    overflow: 'hidden',
  },
  cabinetStageClosed: {
    height: 380,
  },
  interiorTopShadow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 5,
    opacity: 0.45,
    zIndex: 1,
  },
  cabinetWoodFrameInner: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 8,
  },
  cabinetActionBar: {
    paddingTop: 2,
  },
  baysRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 4,
    borderWidth: 1,
    overflow: 'hidden',
  },
  bayColumn: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    flexDirection: 'column',
  },
  centerMullion: {
    width: 9,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    zIndex: 4,
  },
  bayHorizontalDivider: {
    height: 6,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  liveOpenSpace: {
    width: '100%',
    borderTopWidth: 1,
    opacity: 0.45,
  },
  compBlock: {
    width: '100%',
    minWidth: 0,
    paddingHorizontal: 7,
    paddingTop: 5,
    paddingBottom: 6,
    gap: 3,
    justifyContent: 'flex-start',
    position: 'relative',
    overflow: 'hidden',
  },
  compHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  compCloseBtn: {
    width: 18,
    height: 18,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compCoverOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 18,
  },
  compCoverPressable: {
    flex: 1,
  },
  compDrawerShutWrap: {
    flex: 1,
    padding: 4,
    gap: 4,
  },
  compDrawerShutPanel: {
    flex: 1,
    borderRadius: 3,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  compDrawerShutPull: {
    width: 34,
    height: 4,
    borderRadius: radius.full,
    opacity: 0.9,
  },
  compClosedLabel: {
    ...typography.labelSm,
    fontSize: 10,
    letterSpacing: 0.4,
  },
  compMiniDoorsRow: {
    flex: 1,
    flexDirection: 'row',
    padding: 4,
    gap: 3,
    position: 'relative',
  },
  compMiniDoorLeaf: {
    flex: 1,
    borderRadius: 3,
    borderWidth: 1,
    padding: 6,
    justifyContent: 'center',
    position: 'relative',
  },
  compMiniSlideLeaf: {
    flex: 1,
    borderRadius: 3,
    borderWidth: 1.5,
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  compMiniDoorBevel: {
    flex: 1,
    borderRadius: 2,
    borderWidth: 1,
    opacity: 0.4,
  },
  compMiniDoorHandle: {
    position: 'absolute',
    width: 3,
    height: 28,
    borderRadius: radius.full,
    top: '36%',
  },
  compMiniDoorHandleRight: {
    right: 8,
  },
  compMiniDoorHandleLeft: {
    left: 8,
  },
  compClosedBadgeCenter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 8,
    alignItems: 'center',
  },
  compClosedBadgeText: {
    ...typography.labelSm,
    fontSize: 9,
    letterSpacing: 0.5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    overflow: 'hidden',
  },
  compDropTargetActive: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.secondary,
    backgroundColor: 'rgba(196, 18, 26, 0.06)',
  },
  slotDimmedWhileFloating: {
    opacity: 0.25,
  },
  floatingGhostWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 100,
    elevation: 16,
    alignItems: 'center',
    gap: 4,
  },
  floatingGhostBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  floatingGhostLabel: {
    ...typography.labelSm,
    fontSize: 10,
    color: colors.onPrimary,
  },
  compScrollView: {
    width: '100%',
  },
  compHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  compTitle: {
    ...typography.labelSm,
    fontSize: 10,
    letterSpacing: 1,
    flexShrink: 1,
  },
  compSub: {
    ...typography.bodySm,
    fontSize: 10,
  },
  rodAssembly: {
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 3,
    marginTop: 2,
  },
  rodCap: {
    width: 5,
    height: 10,
    borderRadius: radius.full,
  },
  rodBar: {
    flex: 1,
    height: 4.5,
  },
  railUnitHanging: {
    marginTop: -8,
    zIndex: 2,
  },
  railUnitFlat: {
    marginTop: 2,
  },
  shoeRailContentAlign: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingBottom: 2,
  },
  accentAnchorBottom: {
    marginTop: 'auto',
  },
  railRow: {
    paddingBottom: 2,
    alignItems: 'flex-start',
  },
  slotWrap: {
    alignItems: 'center',
    gap: 3,
  },
  hangerGraphic: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: -3,
  },
  garmentFrame: {
    borderRadius: radius.default,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: 3,
    shadowColor: '#1C1C1C',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  shoeTilt: {
    transform: [{ rotate: '-2deg' }],
  },
  bagFrame: {
    borderRadius: radius.md,
  },
  accessoryFrame: {
    borderRadius: radius.sm,
  },
  garmentFrameDragging: {
    borderColor: colors.secondary,
    borderWidth: 1.5,
    shadowColor: '#1B1C1C',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 6,
  },
  draggingSlotElevated: {
    zIndex: 50,
    elevation: 8,
  },
  slotImage: {
    width: '100%',
    height: '100%',
    borderRadius: 4,
  },
  slotCaption: {
    ...typography.labelMd,
    fontSize: 10,
    textAlign: 'center',
  },
  emptySlotFrame: {
    borderRadius: radius.default,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  emptySlotTitle: {
    ...typography.labelSm,
    fontSize: 10,
  },
  emptySlotCaption: {
    ...typography.bodySm,
    fontSize: 9,
    opacity: 0.75,
  },
  shelfLedge: {
    height: 5,
    borderRadius: 2,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    marginTop: 2,
  },
  shoeTierRail: {
    height: 3.5,
    borderRadius: radius.full,
    marginTop: 2,
    opacity: 0.75,
  },
  drawerPullRow: {
    alignItems: 'center',
    paddingTop: 2,
  },
  drawerPullBar: {
    width: 34,
    height: 3.5,
    borderRadius: radius.full,
    opacity: 0.85,
  },
  emptyCabinetShell: {
    paddingVertical: spacing.section,
    paddingHorizontal: spacing.gutterLg,
    borderRadius: radius.md,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  emptyShellTitle: {
    ...typography.titleMd,
    textAlign: 'center',
  },
  emptyShellSub: {
    ...typography.bodySm,
    textAlign: 'center',
    opacity: 0.8,
  },
  emptyShellCta: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  emptyShellCtaText: {
    ...typography.labelMd,
    color: colors.onPrimary,
  },
  emptyBayBox: {
    flex: 1,
    minHeight: 150,
    margin: 6,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    padding: 8,
  },
  emptyBayTitle: {
    ...typography.labelMd,
    fontSize: 11,
  },
  emptyBayHint: {
    ...typography.bodySm,
    fontSize: 10,
    opacity: 0.75,
  },
  cabinetActionRow: {
    flexDirection: 'row',
    gap: spacing.gutterSm,
    paddingTop: 2,
  },
  actionPillNavy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.gutterXs,
    paddingVertical: 9,
    borderRadius: radius.default,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.success,
    backgroundColor: colors.surfaceContainer,
  },
  actionPillNavyText: {
    ...typography.labelMd,
    color: colors.success,
  },
  actionPillNeutral: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.gutterXs,
    paddingVertical: 9,
    borderRadius: radius.default,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.oakWood,
    backgroundColor: colors.surfaceContainer,
  },
  actionPillNeutralText: {
    ...typography.labelMd,
    color: colors.onSurfaceVariant,
  },
  // Sliding Doors Overlay
  slidingDoorLeaf: {
    flex: 1,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  flutedRibsRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
  },
  flutedRib: {
    flex: 1,
    borderRightWidth: 1,
  },
  slidingDoorHandle: {
    position: 'absolute',
    width: 4,
    height: 54,
    borderRadius: radius.full,
  },
  slidingDoorHandleLeft: {
    left: 10,
  },
  slidingDoorHandleRight: {
    right: 10,
  },
  // Hinged Doors Overlay
  doorsOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 25,
    backgroundColor: 'transparent',
  },
  doorsPressable: {
    flex: 1,
    justifyContent: 'space-between',
  },
  doorsRow: {
    flex: 1,
    flexDirection: 'row',
    padding: spacing.gutterSm,
    gap: 4,
  },
  doorPanel: {
    flex: 1,
    borderRadius: radius.sm,
    borderWidth: 1,
    padding: spacing.gutterMd,
    justifyContent: 'center',
    position: 'relative',
  },
  doorInnerBevel: {
    flex: 1,
    borderRadius: 4,
    borderWidth: 1,
    opacity: 0.45,
  },
  doorSeam: {
    width: 2,
    opacity: 0.6,
  },
  doorHandle: {
    position: 'absolute',
    width: 4,
    height: 50,
    borderRadius: radius.full,
    top: '42%',
  },
  doorHandleRight: {
    right: 12,
  },
  doorHandleLeft: {
    left: 12,
  },
  closedFooter: {
    paddingHorizontal: spacing.gutterLg,
    paddingVertical: spacing.gutterMd,
    backgroundColor: colors.surfaceContainer,
    borderTopWidth: 1,
    borderTopColor: colors.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closedPrompt: {
    ...typography.titleMd,
    color: colors.onSurface,
  },
  closedSub: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
  },
  closedOpenIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cabinetPlinth: {
    paddingHorizontal: spacing.gutterMd + 2,
    paddingVertical: 6,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  plinthMeta: {
    ...typography.bodySm,
    fontSize: 10,
    color: 'rgba(250, 248, 244, 0.78)',
  },
  pressed: {
    opacity: 0.85,
  },
});
