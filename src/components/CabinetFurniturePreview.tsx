import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  GestureResponderEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Svg, {
  Defs,
  Ellipse,
  Line,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import {
  CabinetCompartment,
  CabinetDesign,
  getCompartmentMeta,
  getInteriorSpec,
  getMaterialSpec,
  InteriorSpec,
  MaterialSpec,
} from '@/types/cabinetStudio';
import {
  CABINET_MAX_UNITS_PER_BAY,
  clampBaySplitRatio,
  getBayWidthCm,
  unitsToCm,
} from '@/utils/cabinetLayout';

interface CabinetFurniturePreviewProps {
  design: CabinetDesign;
  selectedId: string | null;
  activeBay: 0 | 1;
  onSelectCompartment: (id: string) => void;
  onSelectBay: (bay: 0 | 1) => void;
  onReorderCompartment: (
    id: string,
    direction: 'up' | 'down' | 'swap-bay'
  ) => void;
  onBeginResize?: () => void;
  onResizeEdgeStep?: (
    id: string,
    edge: 'top' | 'bottom',
    deltaUnits: number
  ) => void;
  onResizeBaySplit?: (nextRatio: number) => void;
  onEndResize?: () => void;
  doorPreviewOpen?: boolean;
  onToggleDoorPreview?: () => void;
  height?: number;
}

export function CabinetFurniturePreview({
  design,
  selectedId,
  activeBay,
  onSelectCompartment,
  onSelectBay,
  onReorderCompartment,
  onBeginResize,
  onResizeEdgeStep,
  onResizeBaySplit,
  onEndResize,
  doorPreviewOpen = true,
  onToggleDoorPreview,
  height = 390,
}: CabinetFurniturePreviewProps) {
  const material = getMaterialSpec(design.material);
  const interior = getInteriorSpec(design.interior);
  const leftSplitRatio = clampBaySplitRatio(design.baySplitRatio);
  const rightSplitRatio = 1 - leftSplitRatio;

  const leftItems = design.compartments.filter((c) => c.bay === 0);
  const rightItems =
    design.columns === 2
      ? design.compartments.filter((c) => c.bay === 1)
      : [];

  // Track actual interior dimensions so sliding doors & resize handles map 1:1 to screen px
  const [baysWidth, setBaysWidth] = useState(306);
  const [baysHeight, setBaysHeight] = useState(Math.max(240, height - 34));
  const [activeResizeId, setActiveResizeId] = useState<string | null>(null);

  // Sliding door animation (0 = covering left bay, 1 = covering right bay)
  const [slideDoorAnim] = useState(() => new Animated.Value(doorPreviewOpen ? 1 : 0));
  // Hinged door animation (0 = closed, 1 = open wide)
  const [hingeDoorAnim] = useState(() => new Animated.Value(doorPreviewOpen ? 1 : 0));

  useEffect(() => {
    Animated.spring(slideDoorAnim, {
      toValue: doorPreviewOpen ? 1 : 0,
      friction: 7,
      tension: 65,
      useNativeDriver: true,
    }).start();

    Animated.timing(hingeDoorAnim, {
      toValue: doorPreviewOpen ? 1 : 0,
      duration: 420,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  }, [doorPreviewOpen, slideDoorAnim, hingeDoorAnim]);

  const leftDoorRotate = hingeDoorAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-82deg'],
  });
  const rightDoorRotate = hingeDoorAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '82deg'],
  });
  const hingedOpacity = hingeDoorAnim.interpolate({
    inputRange: [0, 0.78, 1],
    outputRange: [1, 0.88, 0.16],
  });

  const leftOriginStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({ transformOrigin: 'left center' } as unknown as ViewStyle)
      : {};
  const rightOriginStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({ transformOrigin: 'right center' } as unknown as ViewStyle)
      : {};

  return (
    <View style={styles.stageWrap}>
      {/* Main Architectural Wardrobe Frame */}
      <View
        style={[
          styles.cabinetShell,
          {
            height,
            backgroundColor: material.frameBase,
            borderColor: material.frameDark,
          },
        ]}
      >
        {/* Realistic Wood Grain Texture on Outer Frame */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <WoodGrainOverlay
            grainColor={material.grainColor}
            highlight={material.frameHighlight}
          />
        </View>

        {/* Crown Molding Trim */}
        <View
          style={[
            styles.crownBar,
            {
              backgroundColor: material.frameHighlight,
              borderBottomColor: material.frameDark,
            },
          ]}
        >
          <View
            style={[
              styles.crownBevel,
              { backgroundColor: material.frameBase },
            ]}
          />
        </View>

        {/* Sliding Track Top Rail */}
        {design.style === 'sliding' && (
          <View style={styles.slidingTrackTop}>
            <View style={styles.slidingTrackGroove} />
          </View>
        )}

        {/* Cabinet Interior Bays */}
        <View style={styles.interiorOuter}>
          <View
            onLayout={(e) => {
              const { width: w, height: h } = e.nativeEvent.layout;
              if (w > 0 && Math.abs(w - baysWidth) > 1) {
                setBaysWidth(w);
              }
              if (h > 0 && Math.abs(h - baysHeight) > 1) {
                setBaysHeight(h);
              }
            }}
            style={[
              styles.baysRow,
              {
                backgroundColor: interior.wallColor,
                borderColor: material.frameDark,
              },
            ]}
          >
            {/* Warm Overhead Recessed LED Cove Glow */}
            <View style={styles.ledGlowWrap} pointerEvents="none">
              <Svg width="100%" height={22} preserveAspectRatio="none">
                <Defs>
                  <LinearGradient id="coveLight" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#FFF7E6" stopOpacity="0.52" />
                    <Stop offset="1" stopColor="#FFF7E6" stopOpacity="0" />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="22" fill="url(#coveLight)" />
              </Svg>
            </View>

            {/* Recessed Top Depth Shadow */}
            <View
              style={[
                styles.interiorTopShadow,
                { backgroundColor: interior.recessShadow },
              ]}
              pointerEvents="none"
            />

            {/* LEFT / FULL BAY */}
            <CabinetBayColumn
              bayIndex={0}
              flexWeight={design.columns === 2 ? leftSplitRatio : 1}
              bayWidthCm={getBayWidthCm(design, 0)}
              baySplitRatio={leftSplitRatio}
              baysWidth={baysWidth}
              baysHeight={baysHeight}
              items={leftItems}
              isOnlyColumn={design.columns === 1}
              isActiveBay={activeBay === 0}
              selectedId={selectedId}
              activeResizeId={activeResizeId}
              material={material}
              interior={interior}
              onSelectCompartment={onSelectCompartment}
              onSelectBay={onSelectBay}
              onReorderCompartment={onReorderCompartment}
              onBeginResize={(id) => {
                setActiveResizeId(id);
                onBeginResize?.();
              }}
              onResizeEdgeStep={onResizeEdgeStep}
              onResizeBaySplit={onResizeBaySplit}
              onEndResize={() => {
                setActiveResizeId(null);
                onEndResize?.();
              }}
            />

            {/* CENTER VERTICAL MULLION (when 2 columns) */}
            {design.columns === 2 && (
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
                <CabinetBayColumn
                  bayIndex={1}
                  flexWeight={rightSplitRatio}
                  bayWidthCm={getBayWidthCm(design, 1)}
                  baySplitRatio={leftSplitRatio}
                  baysWidth={baysWidth}
                  baysHeight={baysHeight}
                  items={rightItems}
                  isOnlyColumn={false}
                  isActiveBay={activeBay === 1}
                  selectedId={selectedId}
                  activeResizeId={activeResizeId}
                  material={material}
                  interior={interior}
                  onSelectCompartment={onSelectCompartment}
                  onSelectBay={onSelectBay}
                  onReorderCompartment={onReorderCompartment}
                  onBeginResize={(id) => {
                    setActiveResizeId(id);
                    onBeginResize?.();
                  }}
                  onResizeEdgeStep={onResizeEdgeStep}
                  onResizeBaySplit={onResizeBaySplit}
                  onEndResize={() => {
                    setActiveResizeId(null);
                    onEndResize?.();
                  }}
                />
              </>
            )}

            {/* SINGLE SLIDING DOOR OVERLAY — glides right-to-left when closing, left-to-right when opening */}
            {design.style === 'sliding' && (
              <Animated.View
                pointerEvents={doorPreviewOpen ? 'none' : 'auto'}
                style={[styles.hingedDoorsOverlay, { opacity: hingedOpacity }]}
              >
                <Pressable
                  onPress={onToggleDoorPreview}
                  accessibilityLabel="Slide wardrobe door"
                  style={styles.hingedDoorsRow}
                >
                  <Animated.View
                    style={[
                      styles.slidingDoorLeaf,
                      {
                        borderColor: material.frameDark,
                        backgroundColor: material.isDark
                          ? 'rgba(38, 34, 30, 0.88)'
                          : 'rgba(244, 239, 231, 0.92)',
                        transform: [
                          {
                            translateX: slideDoorAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0, -(baysWidth + 16)],
                            }),
                          },
                        ],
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
                </Pressable>
              </Animated.View>
            )}

            {/* HINGED DOORS OVERLAY */}
            {design.style === 'hinged' && (
              <Animated.View
                pointerEvents={doorPreviewOpen ? 'none' : 'auto'}
                style={[styles.hingedDoorsOverlay, { opacity: hingedOpacity }]}
              >
                <Pressable
                  onPress={onToggleDoorPreview}
                  style={styles.hingedDoorsRow}
                >
                  <Animated.View
                    style={[
                      styles.hingedDoorLeaf,
                      leftOriginStyle,
                      {
                        backgroundColor: material.frameBase,
                        borderColor: material.frameDark,
                        transform: [
                          { perspective: 900 },
                          { rotateY: leftDoorRotate },
                        ],
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.hingedDoorInset,
                        { borderColor: material.frameHighlight },
                      ]}
                    />
                    <View
                      style={[
                        styles.hingedHandle,
                        styles.hingedHandleRight,
                        { backgroundColor: material.handleColor },
                      ]}
                    />
                  </Animated.View>

                  <Animated.View
                    style={[
                      styles.hingedDoorLeaf,
                      rightOriginStyle,
                      {
                        backgroundColor: material.frameBase,
                        borderColor: material.frameDark,
                        transform: [
                          { perspective: 900 },
                          { rotateY: rightDoorRotate },
                        ],
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.hingedDoorInset,
                        { borderColor: material.frameHighlight },
                      ]}
                    />
                    <View
                      style={[
                        styles.hingedHandle,
                        styles.hingedHandleLeft,
                        { backgroundColor: material.handleColor },
                      ]}
                    />
                  </Animated.View>
                </Pressable>
              </Animated.View>
            )}
          </View>
        </View>

        {/* Sliding Track Bottom Rail */}
        {design.style === 'sliding' && (
          <View style={styles.slidingTrackBottom}>
            <View style={styles.slidingTrackGroove} />
          </View>
        )}

        {/* Bottom Architectural Plinth Base */}
        <View
          style={[
            styles.plinthBase,
            {
              backgroundColor: material.frameDark,
              borderTopColor: material.frameHighlight,
            },
          ]}
        >
          <View style={styles.plinthFootLeft} />
          <View style={styles.plinthFootRight} />
        </View>
      </View>

      {/* Studio Floor Cast Shadow */}
      <View style={styles.floorShadowWrap} pointerEvents="none">
        <Svg width="100%" height={20} viewBox="0 0 320 20">
          <Defs>
            <RadialGradient id="studioFloorShadow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor="#24201C" stopOpacity="0.24" />
              <Stop offset="0.65" stopColor="#24201C" stopOpacity="0.09" />
              <Stop offset="1" stopColor="#24201C" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Ellipse cx="160" cy="10" rx="148" ry="8" fill="url(#studioFloorShadow)" />
        </Svg>
      </View>
    </View>
  );
}

function CabinetBayColumn({
  bayIndex,
  flexWeight,
  bayWidthCm,
  baySplitRatio,
  baysWidth,
  baysHeight,
  items,
  isOnlyColumn,
  isActiveBay,
  selectedId,
  activeResizeId,
  material,
  interior,
  onSelectCompartment,
  onSelectBay,
  onReorderCompartment,
  onBeginResize,
  onResizeEdgeStep,
  onResizeBaySplit,
  onEndResize,
}: {
  bayIndex: 0 | 1;
  flexWeight: number;
  bayWidthCm: number;
  baySplitRatio: number;
  baysWidth: number;
  baysHeight: number;
  items: CabinetCompartment[];
  isOnlyColumn: boolean;
  isActiveBay: boolean;
  selectedId: string | null;
  activeResizeId: string | null;
  material: MaterialSpec;
  interior: InteriorSpec;
  onSelectCompartment: (id: string) => void;
  onSelectBay: (bay: 0 | 1) => void;
  onReorderCompartment: (
    id: string,
    direction: 'up' | 'down' | 'swap-bay'
  ) => void;
  onBeginResize: (id: string) => void;
  onResizeEdgeStep?: (
    id: string,
    edge: 'top' | 'bottom',
    deltaUnits: number
  ) => void;
  onResizeBaySplit?: (nextRatio: number) => void;
  onEndResize: () => void;
}) {
  if (items.length === 0) {
    return (
      <Pressable
        onPress={() => onSelectBay(bayIndex)}
        style={[
          styles.emptyBay,
          { flex: flexWeight },
          isActiveBay && {
            borderColor: colors.secondary,
            backgroundColor: interior.isDark
              ? 'rgba(255,255,255,0.04)'
              : 'rgba(196,18,26,0.03)',
          },
        ]}
      >
        <View
          style={[
            styles.emptyBayCircle,
            {
              borderColor: isActiveBay
                ? colors.secondary
                : interior.dividerTint,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="plus"
            size={18}
            color={isActiveBay ? colors.secondary : interior.labelColor}
          />
        </View>
        <Text
          style={[
            styles.emptyBayLabel,
            { color: isActiveBay ? colors.secondary : interior.labelColor },
          ]}
        >
          {isOnlyColumn
            ? 'Empty Cabinet'
            : bayIndex === 0
              ? 'Left Bay'
              : 'Right Bay'}
        </Text>
        <Text style={[styles.emptyBaySub, { color: interior.labelColor }]}>
          Add a section below
        </Text>
      </Pressable>
    );
  }

  const usedUnits = items.reduce((sum, c) => sum + c.heightUnits, 0);
  const remainingUnits = Math.max(0, CABINET_MAX_UNITS_PER_BAY - usedUnits);

  return (
    <View style={[styles.bayColumn, { flex: flexWeight }]}>
      {items.map((comp, idx) => (
        <React.Fragment key={comp.id}>
          {idx > 0 && (
            <View
              style={[
                styles.horizontalDivider,
                {
                  backgroundColor: material.shelfFace,
                  borderTopColor: material.frameHighlight,
                  borderBottomColor: material.frameDark,
                },
              ]}
            />
          )}
          <ModularCompartmentCell
            compartment={comp}
            indexInBay={idx}
            bayWidthCm={bayWidthCm}
            baySplitRatio={baySplitRatio}
            baysWidth={baysWidth}
            baysHeight={baysHeight}
            isSelected={selectedId === comp.id}
            isResizing={activeResizeId === comp.id}
            canSwapBay={!isOnlyColumn}
            material={material}
            interior={interior}
            onSelect={() => {
              onSelectBay(bayIndex);
              onSelectCompartment(comp.id);
            }}
            onDragStep={(dir) => onReorderCompartment(comp.id, dir)}
            onBeginResize={() => onBeginResize(comp.id)}
            onResizeEdgeStep={(edge, delta) =>
              onResizeEdgeStep?.(comp.id, edge, delta)
            }
            onResizeBaySplit={onResizeBaySplit}
            onEndResize={onEndResize}
          />
        </React.Fragment>
      ))}

      {remainingUnits > 0 && (
        <Pressable
          onPress={() => onSelectBay(bayIndex)}
          style={[
            styles.freeSpaceSlot,
            { flex: remainingUnits },
            isActiveBay && {
              borderColor: colors.secondary,
              backgroundColor: interior.isDark
                ? 'rgba(255,255,255,0.04)'
                : 'rgba(196,18,26,0.03)',
            },
          ]}
        >
          <Text
            style={[
              styles.freeSpaceText,
              { color: isActiveBay ? colors.secondary : interior.labelColor },
            ]}
          >
            +{unitsToCm(remainingUnits)} cm open
          </Text>
        </Pressable>
      )}
    </View>
  );
}

function ModularCompartmentCell({
  compartment,
  indexInBay,
  bayWidthCm,
  baySplitRatio,
  baysWidth,
  baysHeight,
  isSelected,
  isResizing,
  canSwapBay,
  material,
  interior,
  onSelect,
  onDragStep,
  onBeginResize,
  onResizeEdgeStep,
  onResizeBaySplit,
  onEndResize,
}: {
  compartment: CabinetCompartment;
  indexInBay: number;
  bayWidthCm: number;
  baySplitRatio: number;
  baysWidth: number;
  baysHeight: number;
  isSelected: boolean;
  isResizing: boolean;
  canSwapBay: boolean;
  material: MaterialSpec;
  interior: InteriorSpec;
  onSelect: () => void;
  onDragStep: (direction: 'up' | 'down' | 'swap-bay') => void;
  onBeginResize: () => void;
  onResizeEdgeStep: (edge: 'top' | 'bottom', deltaUnits: number) => void;
  onResizeBaySplit?: (nextRatio: number) => void;
  onEndResize: () => void;
}) {
  const [dragOffset] = useState(() => new Animated.ValueXY({ x: 0, y: 0 }));
  const [isDragging, setIsDragging] = useState(false);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggingRef = useRef(false);
  const suppressPressRef = useRef(0);
  const webDragCleanupRef = useRef<(() => void) | null>(null);
  const onDragStepRef = useRef(onDragStep);
  const canSwapBayRef = useRef(canSwapBay);

  useEffect(() => {
    onDragStepRef.current = onDragStep;
    canSwapBayRef.current = canSwapBay;
  }, [onDragStep, canSwapBay]);

  useEffect(() => {
    return () => {
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      webDragCleanupRef.current?.();
      webDragCleanupRef.current = null;
    };
  }, []);

  const cancelHold = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const finishDragAt = (endX: number, endY: number) => {
    cancelHold();
    webDragCleanupRef.current?.();
    webDragCleanupRef.current = null;
    if (!draggingRef.current || !startPointRef.current) {
      startPointRef.current = null;
      lastPointRef.current = null;
      return;
    }
    const dx = endX - startPointRef.current.x;
    const dy = endY - startPointRef.current.y;

    draggingRef.current = false;
    setIsDragging(false);
    suppressPressRef.current = Date.now() + 220;
    startPointRef.current = null;
    lastPointRef.current = null;

    Animated.spring(dragOffset, {
      toValue: { x: 0, y: 0 },
      friction: 7,
      tension: 120,
      useNativeDriver: true,
    }).start();

    if (canSwapBayRef.current && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      onDragStepRef.current('swap-bay');
    } else if (dy < -32) {
      onDragStepRef.current('up');
    } else if (dy > 32) {
      onDragStepRef.current('down');
    }
  };

  const handlePressIn = (e: GestureResponderEvent) => {
    cancelHold();
    webDragCleanupRef.current?.();
    webDragCleanupRef.current = null;
    const startPt = {
      x: e.nativeEvent.pageX,
      y: e.nativeEvent.pageY,
    };
    startPointRef.current = startPt;
    lastPointRef.current = startPt;

    holdTimerRef.current = setTimeout(() => {
      draggingRef.current = true;
      setIsDragging(true);
      onSelect();
    }, 180);

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const onPointerMove = (pe: PointerEvent) => {
        if (!startPointRef.current) return;
        const dx = pe.pageX - startPointRef.current.x;
        const dy = pe.pageY - startPointRef.current.y;
        lastPointRef.current = { x: pe.pageX, y: pe.pageY };
        // If user starts dragging horizontally or vertically past 14px, engage drag immediately
        if (!draggingRef.current && (Math.abs(dx) > 14 || Math.abs(dy) > 14)) {
          cancelHold();
          draggingRef.current = true;
          setIsDragging(true);
          onSelect();
        }
        if (draggingRef.current) {
          pe.preventDefault();
          dragOffset.setValue({
            x: Math.max(-72, Math.min(72, dx * 0.55)),
            y: Math.max(-56, Math.min(56, dy * 0.55)),
          });
        }
      };
      const onPointerEnd = (pe: PointerEvent) => {
        finishDragAt(
          pe.pageX ?? lastPointRef.current?.x ?? startPt.x,
          pe.pageY ?? lastPointRef.current?.y ?? startPt.y
        );
      };
      window.addEventListener('pointermove', onPointerMove, { passive: false });
      window.addEventListener('pointerup', onPointerEnd);
      window.addEventListener('pointercancel', onPointerEnd);
      webDragCleanupRef.current = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerEnd);
        window.removeEventListener('pointercancel', onPointerEnd);
      };
    }
  };

  const handleMove = (e: GestureResponderEvent) => {
    if (!draggingRef.current || !startPointRef.current) return;
    const dx = e.nativeEvent.pageX - startPointRef.current.x;
    const dy = e.nativeEvent.pageY - startPointRef.current.y;
    lastPointRef.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    dragOffset.setValue({
      x: Math.max(-72, Math.min(72, dx * 0.55)),
      y: Math.max(-56, Math.min(56, dy * 0.55)),
    });
  };

  const handleRelease = (e: GestureResponderEvent) => {
    finishDragAt(e.nativeEvent.pageX, e.nativeEvent.pageY);
  };

  const meta = getCompartmentMeta(compartment.type);

  return (
    <Animated.View
      style={[
        styles.compartmentCell,
        { flex: compartment.heightUnits },
        isDragging && styles.compartmentDragging,
        {
          transform: [
            { translateX: dragOffset.x },
            { translateY: dragOffset.y },
            { scale: isDragging ? 1.03 : 1 },
          ],
        },
      ]}
      onMoveShouldSetResponder={() => draggingRef.current}
      onResponderMove={handleMove}
      onResponderRelease={handleRelease}
      onResponderTerminate={handleRelease}
    >
      <Pressable
        onPressIn={handlePressIn}
        onPressOut={() => {
          if (!draggingRef.current) cancelHold();
        }}
        onPress={() => {
          if (Date.now() < suppressPressRef.current) return;
          onSelect();
        }}
        style={[
          styles.compartmentTouchable,
          isSelected && styles.compartmentSelected,
        ]}
      >
        {/* Subtle inner depth walls */}
        <View
          style={[
            styles.cellSideShadowLeft,
            { backgroundColor: interior.recessShadow },
          ]}
          pointerEvents="none"
        />
        <View
          style={[
            styles.cellSideShadowRight,
            { backgroundColor: interior.recessShadow },
          ]}
          pointerEvents="none"
        />

        {/* Compartment Architectural Hardware & Interior */}
        <CompartmentInteriorGraphic
          type={compartment.type}
          heightUnits={compartment.heightUnits}
          material={material}
          interior={interior}
        />

        {/* Discreet Architectural Tag */}
        <View
          style={[
            styles.compBadge,
            isSelected
              ? styles.compBadgeSelected
              : {
                  backgroundColor: interior.isDark
                    ? 'rgba(20, 18, 16, 0.56)'
                    : 'rgba(255, 255, 255, 0.72)',
                },
          ]}
          pointerEvents="none"
        >
          <Text
            selectable={false}
            style={[
              styles.compBadgeText,
              {
                color: isSelected ? colors.onPrimary : interior.labelColor,
              },
            ]}
            numberOfLines={1}
          >
            {meta.shortLabel}
          </Text>
        </View>

        {/* Live Dimension Pill while resizing */}
        {isResizing && (
          <View style={styles.liveDimOverlay} pointerEvents="none">
            <View style={styles.liveDimPill}>
              <Text style={styles.liveDimText}>
                {unitsToCm(compartment.heightUnits)} × {bayWidthCm} cm
              </Text>
            </View>
          </View>
        )}

        {/* Interactive Edge Resize Handles (shown ONLY when selected) */}
        {isSelected && (
          <>
            {indexInBay > 0 && (
              <EdgeResizeHandle
                orientation="top"
                baysWidth={baysWidth}
                baysHeight={baysHeight}
                baySplitRatio={baySplitRatio}
                onBeginResize={onBeginResize}
                onVerticalStep={(delta) => onResizeEdgeStep('top', delta)}
                onHorizontalRatio={onResizeBaySplit}
                onEndResize={onEndResize}
              />
            )}
            <EdgeResizeHandle
              orientation="bottom"
              baysWidth={baysWidth}
              baysHeight={baysHeight}
              baySplitRatio={baySplitRatio}
              onBeginResize={onBeginResize}
              onVerticalStep={(delta) => onResizeEdgeStep('bottom', delta)}
              onHorizontalRatio={onResizeBaySplit}
              onEndResize={onEndResize}
            />
            {canSwapBay && (
              <EdgeResizeHandle
                orientation={compartment.bay === 0 ? 'right' : 'left'}
                baysWidth={baysWidth}
                baysHeight={baysHeight}
                baySplitRatio={baySplitRatio}
                onBeginResize={onBeginResize}
                onVerticalStep={(delta) => onResizeEdgeStep('bottom', delta)}
                onHorizontalRatio={onResizeBaySplit}
                onEndResize={onEndResize}
              />
            )}
          </>
        )}

        {/* Selection Corner Ticks */}
        {isSelected && (
          <>
            <View style={[styles.cornerTick, styles.cornerTL]} pointerEvents="none" />
            <View style={[styles.cornerTick, styles.cornerTR]} pointerEvents="none" />
            <View style={[styles.cornerTick, styles.cornerBL]} pointerEvents="none" />
            <View style={[styles.cornerTick, styles.cornerBR]} pointerEvents="none" />
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

function EdgeResizeHandle({
  orientation,
  baysWidth,
  baysHeight,
  baySplitRatio,
  onBeginResize,
  onVerticalStep,
  onHorizontalRatio,
  onEndResize,
}: {
  orientation: 'top' | 'bottom' | 'left' | 'right';
  baysWidth: number;
  baysHeight: number;
  baySplitRatio: number;
  onBeginResize: () => void;
  onVerticalStep: (deltaUnits: number) => void;
  onHorizontalRatio?: (nextRatio: number) => void;
  onEndResize: () => void;
}) {
  const isVertical = orientation === 'top' || orientation === 'bottom';
  const anchorRef = useRef(0);
  const startRatioRef = useRef(baySplitRatio);
  const activeRef = useRef(false);
  const cleanupRef = useRef<(() => void) | null>(null);
  const onVerticalStepRef = useRef(onVerticalStep);
  const onHorizontalRatioRef = useRef(onHorizontalRatio);
  const onEndResizeRef = useRef(onEndResize);

  useEffect(() => {
    onVerticalStepRef.current = onVerticalStep;
    onHorizontalRatioRef.current = onHorizontalRatio;
    onEndResizeRef.current = onEndResize;
  }, [onVerticalStep, onHorizontalRatio, onEndResize]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const unitPx = Math.max(14, baysHeight / CABINET_MAX_UNITS_PER_BAY);

  const handleMoveCoord = (coordX: number, coordY: number) => {
    if (!activeRef.current) return;
    if (isVertical) {
      const dy = coordY - anchorRef.current;
      const threshold = unitPx * 0.72;
      if (orientation === 'bottom') {
        if (dy >= threshold) {
          anchorRef.current += unitPx;
          onVerticalStepRef.current(1);
        } else if (dy <= -threshold) {
          anchorRef.current -= unitPx;
          onVerticalStepRef.current(-1);
        }
      } else {
        // Dragging top edge UP grows upward (+1); dragging DOWN shrinks (-1)
        if (dy <= -threshold) {
          anchorRef.current -= unitPx;
          onVerticalStepRef.current(1);
        } else if (dy >= threshold) {
          anchorRef.current += unitPx;
          onVerticalStepRef.current(-1);
        }
      }
    } else if (onHorizontalRatioRef.current && baysWidth > 40) {
      const dx = coordX - anchorRef.current;
      const nextRatio = clampBaySplitRatio(
        startRatioRef.current + dx / baysWidth
      );
      onHorizontalRatioRef.current(nextRatio);
    }
  };

  const finishResize = () => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    if (!activeRef.current) return;
    activeRef.current = false;
    onEndResizeRef.current();
  };

  const startResize = (e: GestureResponderEvent) => {
    e.stopPropagation();
    cleanupRef.current?.();
    activeRef.current = true;
    anchorRef.current = isVertical ? e.nativeEvent.pageY : e.nativeEvent.pageX;
    startRatioRef.current = baySplitRatio;
    onBeginResize();

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const onPointerMove = (pe: PointerEvent) => {
        if (!activeRef.current) return;
        pe.preventDefault();
        handleMoveCoord(pe.pageX, pe.pageY);
      };
      const onTouchMove = (te: TouchEvent) => {
        if (!activeRef.current) return;
        if (te.cancelable) te.preventDefault();
        const touch = te.touches[0];
        if (touch) handleMoveCoord(touch.pageX, touch.pageY);
      };
      const onPointerEnd = () => finishResize();

      window.addEventListener('pointermove', onPointerMove, { passive: false });
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('pointerup', onPointerEnd);
      window.addEventListener('pointercancel', onPointerEnd);
      cleanupRef.current = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('pointerup', onPointerEnd);
        window.removeEventListener('pointercancel', onPointerEnd);
      };
    }
  };

  const webCursorStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({
          cursor: isVertical ? 'ns-resize' : 'ew-resize',
          touchAction: 'none',
          userSelect: 'none',
        } as unknown as ViewStyle)
      : {};

  return (
    <View
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={startResize}
      onResponderMove={(e) => {
        if (Platform.OS !== 'web') {
          handleMoveCoord(e.nativeEvent.pageX, e.nativeEvent.pageY);
        }
      }}
      onResponderRelease={finishResize}
      onResponderTerminate={finishResize}
      accessibilityLabel={`Resize ${orientation} edge`}
      style={[
        styles.resizeHitArea,
        orientation === 'top' && styles.resizeHitTop,
        orientation === 'bottom' && styles.resizeHitBottom,
        orientation === 'left' && styles.resizeHitLeft,
        orientation === 'right' && styles.resizeHitRight,
        webCursorStyle,
      ]}
    >
      <View
        style={isVertical ? styles.resizeGripHorizontal : styles.resizeGripVertical}
      />
    </View>
  );
}

function CompartmentInteriorGraphic({
  type,
  heightUnits,
  material,
  interior,
}: {
  type: CabinetCompartment['type'];
  heightUnits: number;
  material: MaterialSpec;
  interior: InteriorSpec;
}) {
  switch (type) {
    case 'hanging':
      return (
        <View style={styles.hangingWrap} pointerEvents="none">
          {/* Brushed metallic hanging rod with end flanges */}
          <View style={styles.rodRow}>
            <View
              style={[
                styles.rodFlange,
                { backgroundColor: material.frameDark },
              ]}
            />
            <View
              style={[
                styles.rodCylinder,
                { backgroundColor: material.rodColor },
              ]}
            >
              <View style={styles.rodSpecular} />
            </View>
            <View
              style={[
                styles.rodFlange,
                { backgroundColor: material.frameDark },
              ]}
            />
          </View>
          <View style={styles.rodCastShadow} />
          {/* Subtle empty architectural space indicator */}
          <View style={styles.hangingVerticalGuide}>
            <View
              style={[
                styles.hangingCenterLine,
                { backgroundColor: interior.dividerTint },
              ]}
            />
          </View>
        </View>
      );

    case 'shelves': {
      const shelfCount = Math.min(4, Math.max(2, Math.round(heightUnits / 2.5) + 1));
      return (
        <View style={styles.shelvesWrap} pointerEvents="none">
          {Array.from({ length: shelfCount - 1 }).map((_, idx) => (
            <View key={idx} style={styles.shelfSpacer}>
              <View style={styles.shelfPinRow}>
                <View
                  style={[styles.shelfPin, { backgroundColor: material.rodColor }]}
                />
                <View
                  style={[styles.shelfPin, { backgroundColor: material.rodColor }]}
                />
              </View>
              <View
                style={[
                  styles.shelfPlank,
                  {
                    backgroundColor: material.shelfFace,
                    borderTopColor: material.frameHighlight,
                    borderBottomColor: material.frameDark,
                  },
                ]}
              />
              <View style={styles.shelfCastShadow} />
            </View>
          ))}
        </View>
      );
    }

    case 'drawers': {
      const drawerCount = Math.min(4, Math.max(2, Math.round(heightUnits / 2.5) + 1));
      return (
        <View
          style={[
            styles.drawersWrap,
            { backgroundColor: material.frameDark },
          ]}
          pointerEvents="none"
        >
          {Array.from({ length: drawerCount }).map((_, idx) => (
            <View
              key={idx}
              style={[
                styles.drawerFront,
                {
                  backgroundColor: material.drawerFace,
                  borderTopColor: material.frameHighlight,
                  borderBottomColor: material.frameDark,
                },
              ]}
            >
              <View
                style={[
                  styles.drawerPull,
                  { backgroundColor: material.handleColor },
                ]}
              />
            </View>
          ))}
        </View>
      );
    }

    case 'shoes': {
      const tierCount = Math.min(3, Math.max(2, Math.round(heightUnits / 3) + 1));
      return (
        <View style={styles.shoesWrap} pointerEvents="none">
          {Array.from({ length: tierCount }).map((_, idx) => (
            <View key={idx} style={styles.shoeTierWrap}>
              <View
                style={[
                  styles.shoeTierSlope,
                  {
                    backgroundColor: material.shelfFace,
                    borderTopColor: material.frameHighlight,
                    borderBottomColor: material.frameDark,
                  },
                ]}
              >
                <View
                  style={[
                    styles.shoeHeelLip,
                    { backgroundColor: material.handleColor },
                  ]}
                />
              </View>
              <View style={styles.shelfCastShadow} />
            </View>
          ))}
        </View>
      );
    }

    case 'bags':
      return (
        <View style={styles.bagsWrap} pointerEvents="none">
          {[0, 1].map((niche) => (
            <View
              key={niche}
              style={[
                styles.bagNiche,
                niche === 1 && {
                  borderLeftWidth: 3,
                  borderLeftColor: material.shelfFace,
                },
              ]}
            >
              {/* Soft overhead boutique spotlight arc */}
              <View style={styles.bagSpotlight} />
              <View
                style={[
                  styles.bagBasePedestal,
                  { backgroundColor: interior.recessShadow },
                ]}
              />
            </View>
          ))}
        </View>
      );

    case 'accessories':
      return (
        <View style={styles.accessoriesWrap} pointerEvents="none">
          <View
            style={[
              styles.accessoryTrayFrame,
              {
                borderColor: material.frameDark,
                backgroundColor: interior.isDark
                  ? 'rgba(255,255,255,0.06)'
                  : 'rgba(140, 128, 114, 0.14)',
              },
            ]}
          >
            <View style={styles.accessoryRow}>
              <View
                style={[
                  styles.accessoryCell,
                  { borderColor: interior.dividerTint },
                ]}
              >
                <View
                  style={[
                    styles.watchPillow,
                    { backgroundColor: interior.recessShadow },
                  ]}
                />
              </View>
              <View
                style={[
                  styles.accessoryCell,
                  { borderColor: interior.dividerTint },
                ]}
              >
                <View
                  style={[
                    styles.watchPillow,
                    { backgroundColor: interior.recessShadow },
                  ]}
                />
              </View>
              <View
                style={[
                  styles.accessoryCellWide,
                  { borderColor: interior.dividerTint },
                ]}
              />
            </View>
          </View>
        </View>
      );
  }
}

function WoodGrainOverlay({
  grainColor,
  highlight,
}: {
  grainColor: string;
  highlight: string;
}) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 320 400" preserveAspectRatio="none">
      <Line x1="4" y1="0" x2="4" y2="400" stroke={highlight} strokeWidth="1" opacity="0.35" />
      <Line x1="9" y1="0" x2="9" y2="400" stroke={grainColor} strokeWidth="1.2" />
      <Line x1="311" y1="0" x2="311" y2="400" stroke={grainColor} strokeWidth="1.2" />
      <Line x1="316" y1="0" x2="316" y2="400" stroke={highlight} strokeWidth="1" opacity="0.3" />
      <Line x1="0" y1="5" x2="320" y2="5" stroke={grainColor} strokeWidth="1" />
      <Line x1="0" y1="393" x2="320" y2="393" stroke={grainColor} strokeWidth="1" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  stageWrap: {
    width: '100%',
    maxWidth: 332,
    alignSelf: 'center',
    alignItems: 'center',
  },
  cabinetShell: {
    width: '100%',
    borderRadius: radius.md,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowColor: '#24201C',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 22,
    elevation: 8,
  },
  crownBar: {
    height: 11,
    borderBottomWidth: 1,
    justifyContent: 'flex-end',
  },
  crownBevel: {
    height: 4,
    opacity: 0.75,
  },
  slidingTrackTop: {
    height: 6,
    backgroundColor: '#3A3632',
    marginHorizontal: 11,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  slidingTrackBottom: {
    height: 6,
    backgroundColor: '#3A3632',
    marginHorizontal: 11,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  slidingTrackGroove: {
    height: 2,
    backgroundColor: '#1E1C1A',
    borderRadius: 1,
  },
  interiorOuter: {
    flex: 1,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  baysRow: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 3,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  ledGlowWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 22,
    zIndex: 2,
  },
  interiorTopShadow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 5,
    opacity: 0.5,
    zIndex: 1,
  },
  bayColumn: {
    flex: 1,
    flexDirection: 'column',
  },
  centerMullion: {
    width: 9,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    zIndex: 4,
  },
  horizontalDivider: {
    height: 6,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    zIndex: 3,
  },
  emptyBay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: spacing.gutterMd,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'transparent',
    margin: 6,
    borderRadius: radius.sm,
  },
  emptyBayCircle: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBayLabel: {
    ...typography.labelMd,
    fontSize: 12,
  },
  emptyBaySub: {
    ...typography.bodySm,
    fontSize: 10,
    opacity: 0.78,
    textAlign: 'center',
  },
  freeSpaceSlot: {
    margin: 5,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(120, 110, 96, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  freeSpaceText: {
    ...typography.monoSm,
    fontSize: 10,
    opacity: 0.85,
  },
  compartmentCell: {
    position: 'relative',
    minHeight: 46,
  },
  compartmentDragging: {
    zIndex: 30,
    elevation: 10,
  },
  compartmentTouchable: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  compartmentSelected: {
    borderWidth: 1.5,
    borderColor: colors.secondary,
    backgroundColor: 'rgba(196, 18, 26, 0.035)',
  },
  cellSideShadowLeft: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 4,
    opacity: 0.45,
  },
  cellSideShadowRight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 4,
    opacity: 0.35,
  },
  compBadge: {
    position: 'absolute',
    left: 6,
    bottom: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    zIndex: 5,
  },
  compBadgeSelected: {
    backgroundColor: colors.secondary,
  },
  compBadgeText: {
    ...typography.labelSm,
    fontSize: 9,
    lineHeight: 11,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  cornerTick: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderColor: colors.secondary,
    zIndex: 6,
  },
  cornerTL: {
    top: 2,
    left: 2,
    borderTopWidth: 2,
    borderLeftWidth: 2,
  },
  cornerTR: {
    top: 2,
    right: 2,
    borderTopWidth: 2,
    borderRightWidth: 2,
  },
  cornerBL: {
    bottom: 2,
    left: 2,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
  },
  cornerBR: {
    bottom: 2,
    right: 2,
    borderBottomWidth: 2,
    borderRightWidth: 2,
  },
  // Interactive Edge Resize Handles & Live Dimension Badge
  resizeHitArea: {
    position: 'absolute',
    zIndex: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resizeHitTop: {
    top: 0,
    left: '20%',
    right: '20%',
    height: 18,
  },
  resizeHitBottom: {
    bottom: 0,
    left: '20%',
    right: '20%',
    height: 18,
  },
  resizeHitLeft: {
    left: 0,
    top: '22%',
    bottom: '22%',
    width: 18,
  },
  resizeHitRight: {
    right: 0,
    top: '22%',
    bottom: '22%',
    width: 18,
  },
  resizeGripHorizontal: {
    width: 28,
    height: 4.5,
    borderRadius: radius.full,
    backgroundColor: colors.secondary,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  resizeGripVertical: {
    width: 4.5,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: colors.secondary,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  liveDimOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 14,
  },
  liveDimPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(27, 28, 28, 0.88)',
  },
  liveDimText: {
    ...typography.monoSm,
    fontSize: 11,
    color: '#FAF8F4',
  },
  // Hanging Rail graphic
  hangingWrap: {
    flex: 1,
    paddingTop: 14,
    paddingHorizontal: 6,
  },
  rodRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rodFlange: {
    width: 5,
    height: 11,
    borderRadius: 2,
  },
  rodCylinder: {
    flex: 1,
    height: 6,
    justifyContent: 'flex-start',
    overflow: 'hidden',
  },
  rodSpecular: {
    height: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  rodCastShadow: {
    height: 4,
    marginHorizontal: 6,
    backgroundColor: 'rgba(36, 32, 28, 0.08)',
    borderRadius: 2,
  },
  hangingVerticalGuide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hangingCenterLine: {
    width: 1,
    height: '40%',
    opacity: 0.35,
  },
  // Shelves graphic
  shelvesWrap: {
    flex: 1,
    justifyContent: 'space-evenly',
    paddingVertical: 4,
  },
  shelfSpacer: {
    width: '100%',
    position: 'relative',
  },
  shelfPinRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    marginBottom: 1,
  },
  shelfPin: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    opacity: 0.7,
  },
  shelfPlank: {
    height: 6,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  shelfCastShadow: {
    height: 4,
    backgroundColor: 'rgba(36, 32, 28, 0.09)',
  },
  // Drawers graphic
  drawersWrap: {
    flex: 1,
    padding: 3,
    gap: 3,
  },
  drawerFront: {
    flex: 1,
    borderRadius: 2,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 14,
  },
  drawerPull: {
    width: 28,
    height: 3.5,
    borderRadius: radius.full,
    opacity: 0.9,
  },
  // Shoes Rack graphic
  shoesWrap: {
    flex: 1,
    justifyContent: 'space-evenly',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  shoeTierWrap: {
    width: '100%',
  },
  shoeTierSlope: {
    height: 7,
    borderRadius: 2,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    transform: [{ skewY: '-2deg' }],
    justifyContent: 'flex-end',
  },
  shoeHeelLip: {
    height: 2,
    width: '100%',
    opacity: 0.65,
  },
  // Bag Storage graphic
  bagsWrap: {
    flex: 1,
    flexDirection: 'row',
  },
  bagNiche: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  bagSpotlight: {
    width: 24,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 248, 232, 0.55)',
  },
  bagBasePedestal: {
    width: '74%',
    height: 4,
    borderRadius: 2,
    opacity: 0.55,
  },
  // Accessory Storage graphic
  accessoriesWrap: {
    flex: 1,
    padding: 7,
    justifyContent: 'center',
  },
  accessoryTrayFrame: {
    flex: 1,
    borderRadius: 3,
    borderWidth: 1,
    padding: 4,
    justifyContent: 'center',
  },
  accessoryRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
  },
  accessoryCell: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accessoryCellWide: {
    flex: 1.6,
    borderWidth: 1,
    borderRadius: 2,
  },
  watchPillow: {
    width: 10,
    height: 14,
    borderRadius: 3,
    opacity: 0.75,
  },
  // Sliding Doors Overlay
  slidingDoorLeaf: {
    flex: 1,
    borderWidth: 1.5,
    position: 'relative',
    justifyContent: 'center',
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
    width: 3.5,
    height: 46,
    borderRadius: radius.full,
  },
  slidingDoorHandleLeft: {
    left: 10,
  },
  slidingDoorHandleRight: {
    right: 10,
  },
  // Hinged Doors Overlay
  hingedDoorsOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 18,
  },
  hingedDoorsRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 2,
  },
  hingedDoorLeaf: {
    flex: 1,
    borderWidth: 1.5,
    padding: 8,
    justifyContent: 'center',
    position: 'relative',
  },
  hingedDoorInset: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 2,
    opacity: 0.45,
  },
  hingedHandle: {
    position: 'absolute',
    width: 3.5,
    height: 48,
    borderRadius: radius.full,
  },
  hingedHandleRight: {
    right: 12,
  },
  hingedHandleLeft: {
    left: 12,
  },
  // Plinth Base & Floor Shadow
  plinthBase: {
    height: 13,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    alignItems: 'flex-end',
  },
  plinthFootLeft: {
    width: 18,
    height: 3,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  plinthFootRight: {
    width: 18,
    height: 3,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  floorShadowWrap: {
    width: '96%',
    height: 18,
    marginTop: -4,
  },
});
