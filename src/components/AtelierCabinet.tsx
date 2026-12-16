import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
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
import { CabinetSection, ClothingItem } from '@/types/wardrobe';

export type CabinetMode = 'open' | 'closed' | 'drawer';

interface AtelierCabinetProps {
  mode: CabinetMode;
  activeFilter: 'all' | CabinetSection;
  items: ClothingItem[];
  onChangeMode: (mode: CabinetMode) => void;
  onSelectItem: (item: ClothingItem) => void;
  onAddPress: (defaultCategory?: string) => void;
  showCrownDoorToggle?: boolean;
}

export function AtelierCabinet({
  mode,
  activeFilter,
  items,
  onChangeMode,
  onSelectItem,
  onAddPress,
  showCrownDoorToggle = false,
}: AtelierCabinetProps) {
  const topsItems = items.filter((i) => i.cabinetSection === 'hanging');
  const bottomsItems = items.filter((i) => i.cabinetSection === 'shelves');
  const shoeItems = items.filter((i) => i.cabinetSection === 'shoes');
  const drawerItems = items.filter((i) => i.cabinetSection === 'drawer');

  const statusLabel =
    mode === 'closed'
      ? 'Closed'
      : mode === 'drawer'
        ? 'Drawer Open'
        : 'Doors Open';

  const showTops = activeFilter === 'all' || activeFilter === 'hanging';
  const showBottoms = activeFilter === 'all' || activeFilter === 'shelves';
  const showShoes = activeFilter === 'all' || activeFilter === 'shoes';
  const showDrawer = activeFilter === 'all' || activeFilter === 'drawer';

  // Door swing progress: 0 = closed, 1 = open
  const [doorProgress] = useState(
    () => new Animated.Value(mode === 'closed' ? 0 : 1)
  );
  // Staggered compartment reveal values
  const [topsReveal] = useState(
    () => new Animated.Value(mode === 'closed' ? 0 : 1)
  );
  const [bottomsReveal] = useState(
    () => new Animated.Value(mode === 'closed' ? 0 : 1)
  );
  const [shoesReveal] = useState(
    () => new Animated.Value(mode === 'closed' ? 0 : 1)
  );
  const [drawerReveal] = useState(
    () => new Animated.Value(mode === 'closed' ? 0 : 1)
  );
  // Subtle pendulum sway for hanging garments when doors swing open
  const [hangerSway] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const isClosed = mode === 'closed';
    const easeOutExpo = Easing.bezier(0.22, 1, 0.36, 1);

    if (isClosed) {
      Animated.parallel([
        Animated.timing(doorProgress, {
          toValue: 0,
          duration: 420,
          easing: easeOutExpo,
          useNativeDriver: true,
        }),
        Animated.timing(topsReveal, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(bottomsReveal, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(shoesReveal, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(drawerReveal, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }),
      ]).start();
      return;
    }

    // Swing doors open smoothly + stagger rails & gentle hanger sway
    hangerSway.setValue(-1);
    Animated.parallel([
      Animated.timing(doorProgress, {
        toValue: 1,
        duration: 480,
        easing: easeOutExpo,
        useNativeDriver: true,
      }),
      Animated.stagger(75, [
        Animated.timing(topsReveal, {
          toValue: 1,
          duration: 360,
          easing: easeOutExpo,
          useNativeDriver: true,
        }),
        Animated.timing(bottomsReveal, {
          toValue: 1,
          duration: 360,
          easing: easeOutExpo,
          useNativeDriver: true,
        }),
        Animated.timing(shoesReveal, {
          toValue: 1,
          duration: 360,
          easing: easeOutExpo,
          useNativeDriver: true,
        }),
        Animated.timing(drawerReveal, {
          toValue: 1,
          duration: 340,
          easing: easeOutExpo,
          useNativeDriver: true,
        }),
      ]),
      Animated.sequence([
        Animated.delay(140),
        Animated.spring(hangerSway, {
          toValue: 0,
          friction: 4.5,
          tension: 48,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [
    mode,
    doorProgress,
    topsReveal,
    bottomsReveal,
    shoesReveal,
    drawerReveal,
    hangerSway,
  ]);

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
  const doorOpacity = doorProgress.interpolate({
    inputRange: [0, 0.72, 1],
    outputRange: [1, 0.92, 0],
  });
  const swayRotate = hangerSway.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-3.2deg', '0deg', '3.2deg'],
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
    <View style={styles.cabinetOuter}>
      {/* Ink Black Top Header Bar */}
      <View style={styles.cabinetTopBar}>
        <Text style={styles.cabinetBrand}>ATELIER WARDROBE</Text>
        <View style={styles.cabinetTopRight}>
          <Text style={styles.cabinetStatus}>{statusLabel}</Text>
          {showCrownDoorToggle && (
            <Pressable
              onPress={() =>
                onChangeMode(mode === 'closed' ? 'open' : 'closed')
              }
              accessibilityLabel="Toggle cabinet doors"
              style={({ pressed }) => [
                styles.crownDoorBtn,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name={mode === 'closed' ? 'door-open' : 'wardrobe-outline'}
                size={15}
                color={colors.onPrimary}
              />
            </Pressable>
          )}
        </View>
      </View>

      {/* Cabinet Stage: Interior + Animated Swinging Doors Overlay */}
      <View
        style={[
          styles.cabinetStage,
          mode === 'closed' && styles.cabinetStageClosed,
        ]}
      >
        {/* DRAWER EXTENDED STATE */}
        {mode === 'drawer' ? (
          <Animated.View
            style={[
              styles.cabinetBody,
              {
                opacity: drawerReveal,
                transform: [
                  {
                    translateY: drawerReveal.interpolate({
                      inputRange: [0, 1],
                      outputRange: [14, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <View style={styles.sectionCardCompact}>
              <Text style={styles.sectionTitle}>TOPS RAIL</Text>
              {topsItems.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.compactPreviewRow}
                >
                  {topsItems.slice(0, 4).map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => onSelectItem(item)}
                      style={styles.miniThumbFrame}
                    >
                      <Image
                        source={{ uri: item.imageUri }}
                        style={styles.slotImage}
                        contentFit="cover"
                      />
                    </Pressable>
                  ))}
                </ScrollView>
              ) : (
                <Text style={styles.drawerEmptyHint}>
                  No hanging pieces yet.
                </Text>
              )}
            </View>

            <View style={styles.extendedDrawerBox}>
              <View style={styles.extendedDrawerHeader}>
                <View>
                  <Text style={styles.extendedDrawerTitle}>
                    Accessories Drawer
                  </Text>
                  <Text style={styles.extendedDrawerSub}>
                    Extended · Tap any piece to inspect or edit
                  </Text>
                </View>
                <Pressable
                  onPress={() => onChangeMode('open')}
                  accessibilityLabel="Close drawer"
                  style={styles.drawerHandleButton}
                >
                  <View style={styles.drawerHandle} />
                </Pressable>
              </View>

              {drawerItems.length > 0 ? (
                <View style={styles.drawerGrid}>
                  {drawerItems.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => onSelectItem(item)}
                      style={({ pressed }) => [
                        styles.drawerItemCard,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.drawerThumbFrame}>
                        <Image
                          source={{ uri: item.imageUri }}
                          style={styles.drawerThumb}
                          contentFit="cover"
                          transition={180}
                        />
                      </View>
                      <Text style={styles.slotCaption} numberOfLines={1}>
                        {item.name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <Pressable
                  onPress={() => onAddPress('Accessories')}
                  style={styles.drawerEmptySlot}
                >
                  <MaterialCommunityIcons
                    name="plus"
                    size={16}
                    color={colors.onSurfaceVariant}
                  />
                  <Text style={styles.emptySlotTitle}>
                    Add bags, eyewear or accessories
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={() => onAddPress('Accessories')}
                style={({ pressed }) => [
                  styles.drawerCtaButton,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name="plus-circle-outline"
                  size={16}
                  color={colors.onPrimary}
                />
                <Text style={styles.drawerCtaText}>
                  Add Accessory to Drawer
                </Text>
              </Pressable>
            </View>
          </Animated.View>
        ) : (
          /* OPEN CABINET INTERIOR — Staggered Rails & Angled Shoe Rack */
          <View style={styles.cabinetBody}>
            {/* TOPS RAIL */}
            {showTops && (
              <Animated.View
                style={{
                  opacity: topsReveal,
                  transform: [
                    {
                      translateY: topsReveal.interpolate({
                        inputRange: [0, 1],
                        outputRange: [12, 0],
                      }),
                    },
                    {
                      scale: topsReveal.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.97, 1],
                      }),
                    },
                  ],
                }}
              >
                <RailCompartment
                  title="TOPS RAIL"
                  subtitle="Coats, Shirts & Knits"
                  items={topsItems}
                  swayRotate={swayRotate}
                  onSelectItem={onSelectItem}
                  onAddPress={() => onAddPress('Tops')}
                />
              </Animated.View>
            )}

            {/* BOTTOMS RAIL */}
            {showBottoms && (
              <Animated.View
                style={{
                  opacity: bottomsReveal,
                  transform: [
                    {
                      translateY: bottomsReveal.interpolate({
                        inputRange: [0, 1],
                        outputRange: [14, 0],
                      }),
                    },
                    {
                      scale: bottomsReveal.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.97, 1],
                      }),
                    },
                  ],
                }}
              >
                <RailCompartment
                  title="BOTTOMS RAIL"
                  subtitle="Trousers & Knitwear"
                  items={bottomsItems}
                  swayRotate={swayRotate}
                  onSelectItem={onSelectItem}
                  onAddPress={() => onAddPress('Bottoms')}
                />
              </Animated.View>
            )}

            {/* SHOES RACK */}
            {showShoes && (
              <Animated.View
                style={[
                  styles.sectionCard,
                  {
                    opacity: shoesReveal,
                    transform: [
                      {
                        translateY: shoesReveal.interpolate({
                          inputRange: [0, 1],
                          outputRange: [16, 0],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>SHOES RACK</Text>
                  <Text style={styles.sectionSub}>Angled Display Tier</Text>
                </View>

                <View style={styles.shoeRackShelf}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.shoeRackRow}
                  >
                    {shoeItems.map((item) => (
                      <Pressable
                        key={item.id}
                        onPress={() => onSelectItem(item)}
                        style={({ pressed }) => [
                          styles.shoeSlot,
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.shoeAngledFrame}>
                          <Image
                            source={{ uri: item.imageUri }}
                            style={styles.shoeImage}
                            contentFit="cover"
                            transition={180}
                          />
                        </View>
                        <Text style={styles.slotCaption} numberOfLines={1}>
                          {item.name}
                        </Text>
                      </Pressable>
                    ))}

                    <Pressable
                      onPress={() => onAddPress('Shoes')}
                      style={({ pressed }) => [
                        styles.shoeSlot,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.shoeEmptyFrame}>
                        <MaterialCommunityIcons
                          name="plus"
                          size={16}
                          color={colors.onSurfaceVariant}
                        />
                        <Text style={styles.emptySlotTitle}>Add Pair</Text>
                      </View>
                      <Text style={styles.emptySlotCaption}>Rack Slot</Text>
                    </Pressable>
                  </ScrollView>

                  <View style={styles.shoeTierRail} />
                </View>
              </Animated.View>
            )}

            {/* ACCESSORIES DRAWER BAR & FOOTER ACTIONS */}
            <Animated.View
              style={[
                styles.bottomGroup,
                {
                  opacity: drawerReveal,
                  transform: [
                    {
                      translateY: drawerReveal.interpolate({
                        inputRange: [0, 1],
                        outputRange: [12, 0],
                      }),
                    },
                  ],
                },
              ]}
            >
              {showDrawer && (
                <Pressable
                  onPress={() => onChangeMode('drawer')}
                  style={({ pressed }) => [
                    styles.drawerBar,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.drawerBarLeft}>
                    <MaterialCommunityIcons
                      name="archive-outline"
                      size={18}
                      color={colors.secondary}
                    />
                    <Text style={styles.drawerBarTitle}>
                      Accessories Drawer
                      {drawerItems.length > 0 ? ` (${drawerItems.length})` : ''}
                    </Text>
                  </View>
                  <View style={styles.drawerBarRight}>
                    <View style={styles.drawerHandle} />
                    <MaterialCommunityIcons
                      name="chevron-down"
                      size={18}
                      color={colors.onSurfaceVariant}
                    />
                  </View>
                </Pressable>
              )}

              <View style={styles.cabinetActionRow}>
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

                <Pressable
                  onPress={() => onChangeMode('closed')}
                  style={({ pressed }) => [
                    styles.actionPillNeutral,
                    pressed && styles.pressed,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="door-closed"
                    size={15}
                    color={colors.onSurfaceVariant}
                  />
                  <Text style={styles.actionPillNeutralText}>Close Doors</Text>
                </Pressable>
              </View>
            </Animated.View>
          </View>
        )}

        {/* ANIMATED 3D SWINGING DOUBLE DOORS OVERLAY */}
        <Animated.View
          pointerEvents={mode === 'closed' ? 'auto' : 'none'}
          style={[styles.doorsOverlay, { opacity: doorOpacity }]}
        >
          <Pressable
            onPress={() => onChangeMode('open')}
            accessibilityLabel="Open Atelier Wardrobe doors"
            style={styles.doorsPressable}
          >
            <View style={styles.doorsRow}>
              <Animated.View
                style={[
                  styles.doorPanel,
                  leftOriginStyle,
                  {
                    transform: [
                      { perspective: 950 },
                      { translateX: leftDoorShift },
                      { rotateY: leftDoorRotate },
                    ],
                  },
                ]}
              >
                <View style={styles.doorInnerBevel} />
                <View style={[styles.doorHandle, styles.doorHandleRight]} />
              </Animated.View>

              <View style={styles.doorSeam} />

              <Animated.View
                style={[
                  styles.doorPanel,
                  rightOriginStyle,
                  {
                    transform: [
                      { perspective: 950 },
                      { translateX: rightDoorShift },
                      { rotateY: rightDoorRotate },
                    ],
                  },
                ]}
              >
                <View style={styles.doorInnerBevel} />
                <View style={[styles.doorHandle, styles.doorHandleLeft]} />
              </Animated.View>
            </View>

            <View style={styles.closedFooter}>
              <View>
                <Text style={styles.closedPrompt}>Tap doors to swing open</Text>
                <Text style={styles.closedSub}>
                  {items.length} {items.length === 1 ? 'piece' : 'pieces'}{' '}
                  inside · 4 compartments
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
      </View>
    </View>
  );
}

function RailCompartment({
  title,
  subtitle,
  items,
  swayRotate,
  onSelectItem,
  onAddPress,
}: {
  title: string;
  subtitle: string;
  items: ClothingItem[];
  swayRotate: Animated.AnimatedInterpolation<string>;
  onSelectItem: (item: ClothingItem) => void;
  onAddPress: () => void;
}) {
  const [slideSway] = useState(() => new Animated.Value(0));
  const lastScrollXRef = useRef(0);
  const smoothedTiltRef = useRef(0);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
      }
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

    if (Math.abs(dx) < 0.4) return;

    // Physical inertia: sliding clothes left makes the bottom trail right (and vice versa)
    const rawTilt = Math.max(-1, Math.min(1, -dx / 18));
    const blended = smoothedTiltRef.current * 0.42 + rawTilt * 0.58;
    smoothedTiltRef.current = blended;

    slideSway.stopAnimation();
    slideSway.setValue(blended);

    if (settleTimerRef.current) {
      clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = setTimeout(triggerPendulumSettle, 110);
  };

  const slideRotate = slideSway.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-9deg', '0deg', '9deg'],
  });
  const slideTurnY = slideSway.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['6deg', '0deg', '-6deg'],
  });
  const slideShiftX = slideSway.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [2.5, 0, -2.5],
  });

  const swayOriginStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({ transformOrigin: 'top center' } as unknown as ViewStyle)
      : {};

  return (
    <View style={styles.sectionCard}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionSub}>{subtitle}</Text>
      </View>

      {/* Architectural Hanging Rod + Garments on Hangers */}
      <View style={styles.railUnit}>
        <View style={styles.rodAssembly}>
          <View style={styles.rodCap} />
          <View style={styles.rodBar} />
          <View style={styles.rodCap} />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.railRow}
          style={styles.railScroll}
          scrollEventThrottle={16}
          onScroll={handleRailScroll}
          onScrollEndDrag={triggerPendulumSettle}
          onMomentumScrollEnd={triggerPendulumSettle}
        >
          {items.map((item) => (
            <Animated.View
              key={item.id}
              style={[swayOriginStyle, { transform: [{ rotate: swayRotate }] }]}
            >
              <Animated.View
                style={[
                  swayOriginStyle,
                  {
                    transform: [
                      { perspective: 700 },
                      { translateX: slideShiftX },
                      { rotate: slideRotate },
                      { rotateY: slideTurnY },
                    ],
                  },
                ]}
              >
                <Pressable
                  onPress={() => onSelectItem(item)}
                  style={({ pressed }) => [
                    styles.hangerSlot,
                    pressed && styles.pressed,
                  ]}
                >
                  <ClosetHanger active />
                  <View style={styles.garmentFrame}>
                    <Image
                      source={{ uri: item.imageUri }}
                      style={styles.slotImage}
                      contentFit="cover"
                      transition={180}
                    />
                  </View>
                  <Text style={styles.slotCaption} numberOfLines={1}>
                    {item.name}
                  </Text>
                </Pressable>
              </Animated.View>
            </Animated.View>
          ))}

          {/* + Hang Empty Slot */}
          <Animated.View
            style={[swayOriginStyle, { transform: [{ rotate: swayRotate }] }]}
          >
            <Animated.View
              style={[
                swayOriginStyle,
                {
                  transform: [
                    { perspective: 700 },
                    { translateX: slideShiftX },
                    { rotate: slideRotate },
                    { rotateY: slideTurnY },
                  ],
                },
              ]}
            >
              <Pressable
                onPress={onAddPress}
                style={({ pressed }) => [
                  styles.hangerSlot,
                  pressed && styles.pressed,
                ]}
              >
                <ClosetHanger active={false} />
                <View style={styles.hangEmptyFrame}>
                  <MaterialCommunityIcons
                    name="plus"
                    size={16}
                    color={colors.onSurfaceVariant}
                  />
                  <Text style={styles.emptySlotTitle}>Hang</Text>
              </View>
                <Text style={styles.emptySlotCaption}>Empty</Text>
              </Pressable>
            </Animated.View>
          </Animated.View>
        </ScrollView>
      </View>
    </View>
  );
}

function ClosetHanger({ active }: { active: boolean }) {
  const hookStroke = active ? '#5E5E5E' : '#8C8C8C';
  const collarFill = active ? '#777777' : '#A8A8A8';
  const bodyFill = active ? '#1B1C1C' : '#C7C6C6';
  const highlightOpacity = active ? 0.24 : 0.35;
  const barFill = active ? '#303031' : '#B0B0B0';

  return (
    <View style={styles.hangerGraphic} pointerEvents="none">
      <Svg width={66} height={26} viewBox="0 0 72 28">
        <Path
          d="M36 1.5 C33 1.5 31.5 3.3 31.5 5.4 C31.5 7.4 33.8 8.4 36 9.8 L36 12"
          fill="none"
          stroke={hookStroke}
          strokeWidth={2}
          strokeLinecap="round"
        />
        <Rect x={33.5} y={10.5} width={5} height={3} rx={1.2} fill={collarFill} />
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
        <Rect x={13} y={21.5} width={46} height={2.2} rx={1.1} fill={barFill} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  cabinetOuter: {
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surfaceContainer,
    overflow: 'hidden',
  },
  cabinetTopBar: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.gutterLg,
    paddingVertical: spacing.gutterSm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cabinetBrand: {
    ...typography.labelSm,
    color: colors.onPrimary,
    letterSpacing: 1.4,
  },
  cabinetTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  crownDoorBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cabinetStatus: {
    ...typography.labelSm,
    color: colors.oakLight,
  },
  cabinetStage: {
    position: 'relative',
    overflow: 'hidden',
  },
  cabinetStageClosed: {
    height: 380,
  },
  cabinetBody: {
    padding: spacing.gutterMd,
    gap: spacing.gutterMd,
    backgroundColor: colors.surfaceContainer,
  },
  bottomGroup: {
    gap: spacing.gutterMd,
  },
  sectionCard: {
    padding: spacing.gutterMd,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    gap: spacing.gutterSm,
  },
  sectionCardCompact: {
    padding: spacing.gutterSm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    gap: spacing.gutterSm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    ...typography.labelSm,
    color: colors.secondary,
    letterSpacing: 1.2,
  },
  sectionSub: {
    ...typography.bodySm,
    fontSize: 11,
    color: colors.warmTaupe,
  },
  railUnit: {
    marginTop: 2,
  },
  rodAssembly: {
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 3,
  },
  rodCap: {
    width: 6,
    height: 12,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  rodBar: {
    flex: 1,
    height: 5,
    backgroundColor: colors.oakWood,
  },
  railScroll: {
    marginTop: -9,
    zIndex: 2,
  },
  railRow: {
    gap: spacing.gutterMd,
    paddingTop: 0,
    paddingBottom: 2,
  },
  hangerSlot: {
    width: 104,
    alignItems: 'center',
    gap: 4,
  },
  hangerGraphic: {
    width: 70,
    height: 26,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: -3,
  },
  garmentFrame: {
    width: 104,
    height: 126,
    borderRadius: radius.default,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: 4,
    shadowColor: '#1C1C1C',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  hangEmptyFrame: {
    width: 104,
    height: 126,
    borderRadius: radius.default,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: colors.oakWood,
    backgroundColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  slotImage: {
    width: '100%',
    height: '100%',
    borderRadius: 4,
  },
  slotCaption: {
    ...typography.labelMd,
    fontSize: 11,
    color: colors.onSurface,
    textAlign: 'center',
  },
  emptySlotTitle: {
    ...typography.labelMd,
    fontSize: 12,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
  emptySlotCaption: {
    ...typography.bodySm,
    fontSize: 11,
    color: colors.warmTaupe,
    textAlign: 'center',
  },
  shoeRackShelf: {
    backgroundColor: colors.surfaceContainerHigh,
    borderRadius: radius.default,
    padding: spacing.gutterMd,
    gap: spacing.gutterSm,
  },
  shoeRackRow: {
    gap: spacing.gutterMd,
    alignItems: 'flex-start',
  },
  shoeSlot: {
    width: 124,
    alignItems: 'center',
    gap: 6,
  },
  shoeAngledFrame: {
    width: 120,
    height: 82,
    borderRadius: radius.default,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: 4,
    transform: [{ rotate: '-2deg' }],
  },
  shoeImage: {
    width: '100%',
    height: '100%',
    borderRadius: 4,
  },
  shoeEmptyFrame: {
    width: 120,
    height: 82,
    borderRadius: radius.default,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: colors.oakWood,
    backgroundColor: colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  shoeTierRail: {
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    marginTop: 2,
  },
  drawerBar: {
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: spacing.gutterMd,
    borderRadius: radius.default,
    backgroundColor: colors.primaryContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  drawerBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  drawerBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  drawerBarTitle: {
    ...typography.labelLg,
    color: colors.onPrimaryContainer,
  },
  drawerHandle: {
    width: 32,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  drawerHandleButton: {
    padding: spacing.gutterSm,
  },
  cabinetActionRow: {
    flexDirection: 'row',
    gap: spacing.gutterSm,
  },
  actionPillNavy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.gutterXs,
    paddingVertical: 10,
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
    paddingVertical: 10,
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
    backgroundColor: colors.secondary,
    padding: spacing.gutterSm,
    gap: 4,
  },
  doorPanel: {
    flex: 1,
    backgroundColor: '#D11E25',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.walnutDeep,
    padding: spacing.gutterMd,
    justifyContent: 'center',
    position: 'relative',
  },
  doorInnerBevel: {
    flex: 1,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  doorSeam: {
    width: 2,
    backgroundColor: colors.walnutDeep,
    opacity: 0.6,
  },
  doorHandle: {
    position: 'absolute',
    width: 4,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.primaryContainer,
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
  compactPreviewRow: {
    gap: spacing.gutterSm,
  },
  miniThumbFrame: {
    width: 54,
    height: 68,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: 2,
  },
  drawerEmptyHint: {
    ...typography.bodySm,
    color: colors.warmTaupe,
  },
  extendedDrawerBox: {
    padding: spacing.gutterMd,
    borderRadius: radius.default,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    gap: spacing.gutterMd,
  },
  extendedDrawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  extendedDrawerTitle: {
    ...typography.titleLg,
    color: colors.onSurface,
  },
  extendedDrawerSub: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
  },
  drawerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.gutterSm,
  },
  drawerItemCard: {
    width: '31%',
    alignItems: 'center',
    gap: 4,
  },
  drawerThumbFrame: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: 4,
  },
  drawerThumb: {
    width: '100%',
    height: '100%',
    borderRadius: 4,
  },
  drawerEmptySlot: {
    paddingVertical: spacing.gutterLg,
    paddingHorizontal: spacing.gutterMd,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.oakWood,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  drawerCtaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.gutterXs,
    paddingVertical: 11,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  drawerCtaText: {
    ...typography.labelMd,
    color: colors.onPrimary,
  },
  pressed: {
    opacity: 0.85,
  },
});
