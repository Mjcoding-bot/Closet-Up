import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CabinetFurniturePreview } from '@/components/CabinetFurniturePreview';
import { useWardrobe } from '@/context/WardrobeContext';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import {
  CABINET_INTERIORS,
  CABINET_MATERIALS,
  CABINET_STYLES,
  CABINET_TEMPLATES,
  CabinetCompartment,
  CabinetDesign,
  CabinetStyleId,
  CabinetTemplate,
  COMPARTMENT_CATALOG,
  CompartmentType,
  createCompartmentId,
  DEFAULT_CABINET_DESIGN,
  getCompartmentMeta,
} from '@/types/cabinetStudio';
import {
  CABINET_INTERIOR_HEIGHT_CM,
  CABINET_MAX_UNITS_PER_BAY,
  canAddCompartmentToBay,
  canMoveCompartmentToBay,
  canResizeCompartment,
  clampBaySplitRatio,
  getBayCapacity,
  getBayWidthCm,
  resizeCompartmentByEdge,
  sanitizeCabinetDesign,
  unitsToCm,
} from '@/utils/cabinetLayout';

type StudioTabId = 'layout' | 'compartments' | 'materials' | 'style';

const STUDIO_TABS: { id: StudioTabId; label: string }[] = [
  { id: 'layout', label: 'Layout' },
  { id: 'compartments', label: 'Modules' },
  { id: 'materials', label: 'Materials' },
  { id: 'style', label: 'Style' },
];

const COMPARTMENT_ICONS: Record<
  CompartmentType,
  React.ComponentProps<typeof MaterialCommunityIcons>['name']
> = {
  hanging: 'hanger',
  shelves: 'view-sequential-outline',
  drawers: 'archive-outline',
  shoes: 'shoe-formal',
  bags: 'shopping-outline',
  accessories: 'watch',
};

function cloneDesign(design: CabinetDesign): CabinetDesign {
  return {
    ...design,
    compartments: design.compartments.map((c) => ({ ...c })),
  };
}

export default function CabinetStudioScreen() {
  const { height: windowHeight } = useWindowDimensions();
  const { preferences, updatePreferences } = useWardrobe();

  const initialDesign = useMemo(
    () =>
      sanitizeCabinetDesign(
        preferences.cabinetDesign
          ? cloneDesign(preferences.cabinetDesign)
          : cloneDesign(DEFAULT_CABINET_DESIGN)
      ),
    [preferences.cabinetDesign]
  );

  const [rawDesign, setDesign] = useState<CabinetDesign>(initialDesign);
  const design = useMemo(
    () =>
      rawDesign.unitScaleCm === 10
        ? rawDesign
        : sanitizeCabinetDesign(rawDesign),
    [rawDesign]
  );
  const [past, setPast] = useState<CabinetDesign[]>([]);
  const [future, setFuture] = useState<CabinetDesign[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => initialDesign.compartments[0]?.id ?? null
  );
  const [activeBay, setActiveBay] = useState<0 | 1>(0);
  const [activeTab, setActiveTab] = useState<StudioTabId>('compartments');
  const [doorPreviewOpen, setDoorPreviewOpen] = useState(true);
  const [justSaved, setJustSaved] = useState(false);
  const [capacityMessage, setCapacityMessage] = useState<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resizeSnapshotRef = useRef<CabinetDesign | null>(null);
  const resizeDirtyRef = useRef(false);

  const showCapacityNotice = (msg: string) => {
    setCapacityMessage(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setCapacityMessage(null);
    }, 3600);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const hasHydratedSavedRef = useRef(Boolean(preferences.cabinetDesign));
  useEffect(() => {
    if (!hasHydratedSavedRef.current && preferences.cabinetDesign) {
      hasHydratedSavedRef.current = true;
      const hydrated = sanitizeCabinetDesign(
        cloneDesign(preferences.cabinetDesign)
      );
      setDesign(hydrated);
      setSelectedId(hydrated.compartments[0]?.id ?? null);
    }
  }, [preferences.cabinetDesign]);

  const selectedComp = useMemo(
    () => design.compartments.find((c) => c.id === selectedId) ?? null,
    [design.compartments, selectedId]
  );

  const selectedBayItems = useMemo(
    () =>
      selectedComp
        ? design.compartments.filter((c) => c.bay === selectedComp.bay)
        : [],
    [design.compartments, selectedComp]
  );

  const selectedIndexInBay = selectedComp
    ? selectedBayItems.findIndex((c) => c.id === selectedComp.id)
    : -1;

  const commitDesign = (updater: (prev: CabinetDesign) => CabinetDesign) => {
    setDesign((prev) => {
      const next = updater(prev);
      setPast((h) => [...h.slice(-24), cloneDesign(prev)]);
      setFuture([]);
      setJustSaved(false);
      return next;
    });
  };

  const handleUndo = () => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setPast((h) => h.slice(0, -1));
    setFuture((f) => [cloneDesign(design), ...f.slice(0, 24)]);
    setDesign(previous);
    setJustSaved(false);
    if (
      selectedId &&
      !previous.compartments.some((c) => c.id === selectedId)
    ) {
      setSelectedId(previous.compartments[0]?.id ?? null);
    }
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((h) => [...h.slice(-24), cloneDesign(design)]);
    setDesign(next);
    setJustSaved(false);
    if (selectedId && !next.compartments.some((c) => c.id === selectedId)) {
      setSelectedId(next.compartments[0]?.id ?? null);
    }
  };

  const handleSave = async () => {
    await updatePreferences({ cabinetDesign: cloneDesign(design) });
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1800);
  };

  const navigateBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const handleApplyTemplate = (template: CabinetTemplate) => {
    const freshComps: CabinetCompartment[] = template.design.compartments.map(
      (c) => ({
        ...c,
        id: createCompartmentId(),
      })
    );
    commitDesign((prev) => ({
      ...prev,
      columns: template.design.columns,
      compartments: freshComps,
      templateId: template.id,
    }));
    setSelectedId(freshComps[0]?.id ?? null);
    setActiveBay(0);
  };

  const handleSetColumns = (columns: 1 | 2) => {
    if (columns === design.columns) return;
    if (columns === 1) {
      const totalUnits = design.compartments.reduce(
        (sum, c) => sum + c.heightUnits,
        0
      );
      if (totalUnits > CABINET_MAX_UNITS_PER_BAY) {
        showCapacityNotice(
          `Not enough space to combine both bays into 1-Bay (${unitsToCm(totalUnits)} cm needed, max ${CABINET_INTERIOR_HEIGHT_CM} cm). Remove or resize sections first.`
        );
        return;
      }
    }
    setCapacityMessage(null);
    commitDesign((prev) => ({
      ...prev,
      columns,
      templateId: undefined,
      compartments:
        columns === 1
          ? prev.compartments.map((c) => ({ ...c, bay: 0 }))
          : prev.compartments,
    }));
    if (columns === 1) setActiveBay(0);
  };

  const handleAddCompartment = (type: CompartmentType) => {
    const targetBay: 0 | 1 = design.columns === 1 ? 0 : activeBay;
    const check = canAddCompartmentToBay(design, type, targetBay);
    if (!check.canAdd) {
      showCapacityNotice(
        check.reason ??
          'Not enough space in your cabinet. Remove or resize a compartment to make room.'
      );
      return;
    }

    setCapacityMessage(null);
    const newComp: CabinetCompartment = {
      id: createCompartmentId(),
      type,
      bay: targetBay,
      heightUnits: check.fitHeightUnits,
    };
    commitDesign((prev) => ({
      ...prev,
      templateId: undefined,
      compartments: [...prev.compartments, newComp],
    }));
    setSelectedId(newComp.id);
  };

  const handleRemoveSelected = () => {
    if (!selectedComp) return;
    const removeId = selectedComp.id;
    const remaining = design.compartments.filter((c) => c.id !== removeId);
    setCapacityMessage(null);
    commitDesign((prev) => ({
      ...prev,
      templateId: undefined,
      compartments: prev.compartments.filter((c) => c.id !== removeId),
    }));
    setSelectedId(remaining[0]?.id ?? null);
  };

  const handleResizeSelected = (delta: number) => {
    if (!selectedComp) return;
    // Use neighbor-aware bottom-edge resize so '+' can also smoothly borrow space from a neighbor above minimum
    const result = resizeCompartmentByEdge(
      design,
      selectedComp.id,
      'bottom',
      delta
    );
    if (!result.changed) {
      // Fallback: if growing and bottom neighbor is at min, try borrowing from top neighbor
      if (delta > 0) {
        const topTry = resizeCompartmentByEdge(
          design,
          selectedComp.id,
          'top',
          delta
        );
        if (topTry.changed) {
          setCapacityMessage(null);
          commitDesign(() => topTry.design);
          return;
        }
      }
      if (result.reason) showCapacityNotice(result.reason);
      return;
    }
    setCapacityMessage(null);
    commitDesign(() => result.design);
  };

  const handleBeginEdgeResize = () => {
    resizeSnapshotRef.current = cloneDesign(design);
    resizeDirtyRef.current = false;
  };

  const handleEdgeResizeStep = (
    id: string,
    edge: 'top' | 'bottom',
    deltaUnits: number
  ) => {
    setDesign((prev) => {
      const result = resizeCompartmentByEdge(prev, id, edge, deltaUnits);
      if (!result.changed) {
        if (result.reason) showCapacityNotice(result.reason);
        return prev;
      }
      resizeDirtyRef.current = true;
      setCapacityMessage(null);
      setJustSaved(false);
      return result.design;
    });
  };

  const handleResizeBaySplit = (nextRatio: number) => {
    const clamped = clampBaySplitRatio(nextRatio);
    setDesign((prev) => {
      if (prev.baySplitRatio === clamped) return prev;
      resizeDirtyRef.current = true;
      setCapacityMessage(null);
      setJustSaved(false);
      return {
        ...prev,
        baySplitRatio: clamped,
        templateId: undefined,
      };
    });
  };

  const handleEndEdgeResize = () => {
    if (resizeDirtyRef.current && resizeSnapshotRef.current) {
      const snap = resizeSnapshotRef.current;
      setPast((h) => [...h.slice(-24), snap]);
      setFuture([]);
    }
    resizeSnapshotRef.current = null;
    resizeDirtyRef.current = false;
  };

  const handleReorderCompartment = (
    id: string,
    direction: 'up' | 'down' | 'swap-bay'
  ) => {
    const target = design.compartments.find((c) => c.id === id);
    if (!target) return;

    if (direction === 'swap-bay') {
      const nextBay: 0 | 1 = target.bay === 0 ? 1 : 0;
      const moveCheck = canMoveCompartmentToBay(design, id, nextBay);
      if (!moveCheck.valid) {
        showCapacityNotice(
          moveCheck.reason ?? 'Not enough space in the other bay.'
        );
        return;
      }
      setCapacityMessage(null);
      setActiveBay(nextBay);
      commitDesign((prev) => ({
        ...prev,
        templateId: undefined,
        compartments: prev.compartments.map((c) =>
          c.id === id ? { ...c, bay: nextBay } : c
        ),
      }));
      return;
    }

    commitDesign((prev) => {
      const bayList = prev.compartments.filter((c) => c.bay === target.bay);
      const otherList = prev.compartments.filter((c) => c.bay !== target.bay);
      const idx = bayList.findIndex((c) => c.id === id);
      const nextIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || nextIdx < 0 || nextIdx >= bayList.length) return prev;

      const reordered = [...bayList];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(nextIdx, 0, moved);

      return {
        ...prev,
        templateId: undefined,
        compartments:
          target.bay === 0
            ? [...reordered, ...otherList]
            : [...otherList, ...reordered],
      };
    });
  };

  // Responsive cabinet height so the cabinet remains the unmistakable hero
  const previewHeight = Math.max(300, Math.min(430, Math.round(windowHeight * 0.48)));

  const selectedMeta = selectedComp
    ? getCompartmentMeta(selectedComp.type)
    : null;

  const activeTargetBay: 0 | 1 = design.columns === 1 ? 0 : activeBay;
  const activeBayCapacity = getBayCapacity(design, activeTargetBay);
  const canGrowSelected = selectedComp
    ? resizeCompartmentByEdge(design, selectedComp.id, 'bottom', 1).changed ||
      resizeCompartmentByEdge(design, selectedComp.id, 'top', 1).changed
    : false;
  const canShrinkSelected = selectedComp
    ? canResizeCompartment(design, selectedComp.id, -1).valid
    : false;
  const canSwapSelectedBay =
    selectedComp && design.columns === 2
      ? canMoveCompartmentToBay(
          design,
          selectedComp.id,
          selectedComp.bay === 0 ? 1 : 0
        ).valid
      : false;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Top Studio Header */}
      <View style={styles.header}>
        <Pressable
          onPress={navigateBack}
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.iconCircleBtn,
            pressed && styles.pressed,
          ]}
        >
          <MaterialCommunityIcons
            name="arrow-left"
            size={19}
            color={colors.onSurface}
          />
        </Pressable>

        <Text style={styles.headerTitle}>Cabinet Studio</Text>

        <View style={styles.headerRight}>
          <Pressable
            onPress={handleUndo}
            disabled={past.length === 0}
            accessibilityLabel="Undo"
            style={({ pressed }) => [
              styles.smallIconBtn,
              past.length === 0 && styles.disabledBtn,
              pressed && styles.pressed,
            ]}
          >
            <MaterialCommunityIcons
              name="undo"
              size={17}
              color={colors.onSurface}
            />
          </Pressable>

          <Pressable
            onPress={handleRedo}
            disabled={future.length === 0}
            accessibilityLabel="Redo"
            style={({ pressed }) => [
              styles.smallIconBtn,
              future.length === 0 && styles.disabledBtn,
              pressed && styles.pressed,
            ]}
          >
            <MaterialCommunityIcons
              name="redo"
              size={17}
              color={colors.onSurface}
            />
          </Pressable>

          <Pressable
            onPress={() => void handleSave()}
            style={({ pressed }) => [
              styles.savePill,
              justSaved && styles.savePillDone,
              pressed && styles.pressed,
            ]}
          >
            {justSaved ? (
              <MaterialCommunityIcons
                name="check"
                size={14}
                color={colors.onPrimary}
              />
            ) : null}
            <Text style={styles.savePillText}>
              {justSaved ? 'Saved' : 'Save'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Main Studio Stage — Dominant Architectural Cabinet Preview */}
      <View style={styles.studioStage}>
        {design.style !== 'open' && (
          <View style={styles.stageTopControls}>
            <Pressable
              onPress={() => setDoorPreviewOpen((prev) => !prev)}
              style={({ pressed }) => [
                styles.doorTogglePill,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name={
                  design.style === 'sliding'
                    ? 'door-sliding'
                    : doorPreviewOpen
                      ? 'door-closed'
                      : 'door-open'
                }
                size={14}
                color={colors.onSurface}
              />
              <Text style={styles.doorToggleText}>
                {doorPreviewOpen ? 'Close Doors' : 'Open Doors'}
              </Text>
            </Pressable>
          </View>
        )}

        <CabinetFurniturePreview
          design={design}
          selectedId={selectedId}
          activeBay={activeBay}
          onSelectCompartment={setSelectedId}
          onSelectBay={setActiveBay}
          onReorderCompartment={handleReorderCompartment}
          onBeginResize={handleBeginEdgeResize}
          onResizeEdgeStep={handleEdgeResizeStep}
          onResizeBaySplit={handleResizeBaySplit}
          onEndResize={handleEndEdgeResize}
          doorPreviewOpen={doorPreviewOpen}
          onToggleDoorPreview={() => setDoorPreviewOpen((prev) => !prev)}
          height={previewHeight}
        />

        {/* Physical Capacity Feedback Banner */}
        {capacityMessage && (
          <View style={styles.capacityBanner}>
            <MaterialCommunityIcons
              name="alert-circle-outline"
              size={14}
              color={colors.secondary}
            />
            <Text style={styles.capacityBannerText} numberOfLines={2}>
              {capacityMessage}
            </Text>
          </View>
        )}

        {/* Contextual Selected Compartment Editing Bar */}
        {selectedComp && selectedMeta ? (
          <View style={styles.contextBar}>
            <View style={styles.contextInfo}>
              <View style={styles.contextDot} />
              <Text style={styles.contextTitle} numberOfLines={1}>
                {selectedMeta.label}
              </Text>
              <Text style={styles.contextSize}>
                {unitsToCm(selectedComp.heightUnits)} ×{' '}
                {getBayWidthCm(design, selectedComp.bay)} cm
              </Text>
            </View>

            <View style={styles.contextActions}>
              <Pressable
                onPress={() => handleReorderCompartment(selectedComp.id, 'up')}
                disabled={selectedIndexInBay <= 0}
                accessibilityLabel="Move compartment up"
                style={({ pressed }) => [
                  styles.ctxBtn,
                  selectedIndexInBay <= 0 && styles.disabledBtn,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name="arrow-up"
                  size={15}
                  color={colors.onSurface}
                />
              </Pressable>

              <Pressable
                onPress={() =>
                  handleReorderCompartment(selectedComp.id, 'down')
                }
                disabled={
                  selectedIndexInBay < 0 ||
                  selectedIndexInBay >= selectedBayItems.length - 1
                }
                accessibilityLabel="Move compartment down"
                style={({ pressed }) => [
                  styles.ctxBtn,
                  (selectedIndexInBay < 0 ||
                    selectedIndexInBay >= selectedBayItems.length - 1) &&
                    styles.disabledBtn,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name="arrow-down"
                  size={15}
                  color={colors.onSurface}
                />
              </Pressable>

              {design.columns === 2 && (
                <Pressable
                  onPress={() =>
                    handleReorderCompartment(selectedComp.id, 'swap-bay')
                  }
                  accessibilityLabel="Move to other side"
                  style={({ pressed }) => [
                    styles.ctxBtn,
                    !canSwapSelectedBay && styles.disabledBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="swap-horizontal"
                    size={15}
                    color={colors.onSurface}
                  />
                </Pressable>
              )}

              <View style={styles.ctxDivider} />

              <Pressable
                onPress={() => handleResizeSelected(-1)}
                accessibilityLabel="Make shorter"
                style={({ pressed }) => [
                  styles.ctxBtn,
                  !canShrinkSelected && styles.disabledBtn,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name="minus"
                  size={15}
                  color={colors.onSurface}
                />
              </Pressable>

              <Pressable
                onPress={() => handleResizeSelected(1)}
                accessibilityLabel="Make taller"
                style={({ pressed }) => [
                  styles.ctxBtn,
                  !canGrowSelected && styles.disabledBtn,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name="plus"
                  size={15}
                  color={colors.onSurface}
                />
              </Pressable>

              <Pressable
                onPress={handleRemoveSelected}
                accessibilityLabel="Remove compartment"
                style={({ pressed }) => [
                  styles.ctxBtnDanger,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name="trash-can-outline"
                  size={15}
                  color={colors.secondary}
                />
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.contextHintBar}>
            <Text style={styles.contextHintText}>
              Tap any section to resize or reorder · Hold &amp; drag to move
            </Text>
          </View>
        )}
      </View>

      {/* Bottom Compact Customization Dock */}
      <View style={styles.bottomDock}>
        {/* Tab Bar */}
        <View style={styles.tabRow}>
          {STUDIO_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
              >
                <Text
                  style={[styles.tabLabel, active && styles.tabLabelActive]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Tab Content */}
        <View style={styles.dockBody}>
          {activeTab === 'layout' && (
            <View style={styles.dockSection}>
              <View style={styles.dockSubHeader}>
                <Text style={styles.dockSubLabel}>TEMPLATES</Text>
                <View style={styles.baySwitchRow}>
                  <Pressable
                    onPress={() => handleSetColumns(1)}
                    style={[
                      styles.baySwitchChip,
                      design.columns === 1 && styles.baySwitchChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.baySwitchText,
                        design.columns === 1 && styles.baySwitchTextActive,
                      ]}
                    >
                      1-Bay
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleSetColumns(2)}
                    style={[
                      styles.baySwitchChip,
                      design.columns === 2 && styles.baySwitchChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.baySwitchText,
                        design.columns === 2 && styles.baySwitchTextActive,
                      ]}
                    >
                      2-Bay
                    </Text>
                  </Pressable>
                </View>
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalList}
              >
                {CABINET_TEMPLATES.map((tpl) => {
                  const isCurrent = design.templateId === tpl.id;
                  return (
                    <Pressable
                      key={tpl.id}
                      onPress={() => handleApplyTemplate(tpl)}
                      style={({ pressed }) => [
                        styles.templateCard,
                        isCurrent && styles.templateCardActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <TemplateBlueprintMini template={tpl} />
                      <Text style={styles.templateName} numberOfLines={1}>
                        {tpl.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {activeTab === 'compartments' && (
            <View style={styles.dockSection}>
              <View style={styles.dockSubHeader}>
                <View style={styles.capacityHeaderGroup}>
                  <Text style={styles.dockSubLabel}>ADD MODULE</Text>
                  <Text
                    style={[
                      styles.capacityMeterText,
                      activeBayCapacity.isFull && styles.capacityMeterFull,
                    ]}
                  >
                    {activeBayCapacity.isFull
                      ? `Full · ${activeBayCapacity.maxCm} cm`
                      : `${activeBayCapacity.remainingCm} cm free`}
                  </Text>
                </View>
                {design.columns === 2 && (
                  <View style={styles.baySwitchRow}>
                    <Pressable
                      onPress={() => setActiveBay(0)}
                      style={[
                        styles.baySwitchChip,
                        activeBay === 0 && styles.baySwitchChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.baySwitchText,
                          activeBay === 0 && styles.baySwitchTextActive,
                        ]}
                      >
                        Left Bay
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setActiveBay(1)}
                      style={[
                        styles.baySwitchChip,
                        activeBay === 1 && styles.baySwitchChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.baySwitchText,
                          activeBay === 1 && styles.baySwitchTextActive,
                        ]}
                      >
                        Right Bay
                      </Text>
                    </Pressable>
                  </View>
                )}
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.horizontalList}
              >
                {COMPARTMENT_CATALOG.map((item) => {
                  const fits = canAddCompartmentToBay(
                    design,
                    item.type,
                    activeTargetBay
                  ).canAdd;
                  return (
                    <Pressable
                      key={item.type}
                      onPress={() => handleAddCompartment(item.type)}
                      style={({ pressed }) => [
                        styles.moduleTile,
                        !fits && styles.moduleTileUnavailable,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.moduleIconBox}>
                        <MaterialCommunityIcons
                          name={COMPARTMENT_ICONS[item.type]}
                          size={20}
                          color={
                            fits ? colors.onSurface : colors.warmTaupe
                          }
                        />
                      </View>
                      <Text style={styles.moduleLabel} numberOfLines={1}>
                        {item.label}
                      </Text>
                      <Text
                        style={[
                          styles.moduleSub,
                          !fits && styles.moduleSubNoSpace,
                        ]}
                        numberOfLines={1}
                      >
                        {fits
                          ? `Min ${unitsToCm(item.minHeight)} cm`
                          : 'Not enough space'}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {activeTab === 'materials' && (
            <View style={styles.materialsWrap}>
              <View style={styles.swatchGroup}>
                <Text style={styles.dockSubLabel}>WOOD &amp; FINISH</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.swatchRow}
                >
                  {CABINET_MATERIALS.map((mat) => {
                    const active = design.material === mat.id;
                    return (
                      <Pressable
                        key={mat.id}
                        onPress={() =>
                          commitDesign((prev) => ({
                            ...prev,
                            material: mat.id,
                          }))
                        }
                        style={styles.swatchItem}
                      >
                        <View
                          style={[
                            styles.swatchRing,
                            active && styles.swatchRingActive,
                          ]}
                        >
                          <View
                            style={[
                              styles.woodSwatch,
                              { backgroundColor: mat.frameBase },
                            ]}
                          >
                            <View
                              style={[
                                styles.woodGrainStripe,
                                { backgroundColor: mat.grainColor },
                              ]}
                            />
                            <View
                              style={[
                                styles.woodGrainStripe2,
                                { backgroundColor: mat.frameHighlight },
                              ]}
                            />
                          </View>
                        </View>
                        <Text
                          style={[
                            styles.swatchLabel,
                            active && styles.swatchLabelActive,
                          ]}
                          numberOfLines={1}
                        >
                          {mat.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              <View style={styles.swatchGroup}>
                <Text style={styles.dockSubLabel}>INTERIOR LINING</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.swatchRow}
                >
                  {CABINET_INTERIORS.map((intSpec) => {
                    const active = design.interior === intSpec.id;
                    return (
                      <Pressable
                        key={intSpec.id}
                        onPress={() =>
                          commitDesign((prev) => ({
                            ...prev,
                            interior: intSpec.id,
                          }))
                        }
                        style={styles.swatchItem}
                      >
                        <View
                          style={[
                            styles.swatchRing,
                            active && styles.swatchRingActive,
                          ]}
                        >
                          <View
                            style={[
                              styles.interiorSwatch,
                              { backgroundColor: intSpec.wallColor },
                            ]}
                          />
                        </View>
                        <Text
                          style={[
                            styles.swatchLabel,
                            active && styles.swatchLabelActive,
                          ]}
                          numberOfLines={1}
                        >
                          {intSpec.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </View>
          )}

          {activeTab === 'style' && (
            <View style={styles.styleRow}>
              {CABINET_STYLES.map((st) => {
                const active = design.style === st.id;
                return (
                  <Pressable
                    key={st.id}
                    onPress={() => {
                      commitDesign((prev) => ({ ...prev, style: st.id }));
                      setDoorPreviewOpen(st.id === 'open');
                    }}
                    style={({ pressed }) => [
                      styles.styleCard,
                      active && styles.styleCardActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <StyleSchematicMini styleId={st.id} active={active} />
                    <Text
                      style={[
                        styles.styleCardTitle,
                        active && styles.styleCardTitleActive,
                      ]}
                      numberOfLines={1}
                    >
                      {st.label}
                    </Text>
                    <Text style={styles.styleCardSub} numberOfLines={1}>
                      {st.subtitle}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

function TemplateBlueprintMini({ template }: { template: CabinetTemplate }) {
  const cols = template.design.columns;
  const left = template.design.compartments.filter((c) => c.bay === 0);
  const right =
    cols === 2 ? template.design.compartments.filter((c) => c.bay === 1) : [];

  return (
    <View style={styles.miniBlueprint}>
      <View style={styles.miniBay}>
        {left.length === 0 ? (
          <View style={styles.miniEmpty} />
        ) : (
          left.map((c) => (
            <View
              key={c.id}
              style={[
                styles.miniCell,
                { flex: c.heightUnits },
                c.type === 'drawers' && styles.miniCellFilled,
              ]}
            />
          ))
        )}
      </View>
      {cols === 2 && (
        <View style={styles.miniBay}>
          {right.length === 0 ? (
            <View style={styles.miniEmpty} />
          ) : (
            right.map((c) => (
              <View
                key={c.id}
                style={[
                  styles.miniCell,
                  { flex: c.heightUnits },
                  c.type === 'drawers' && styles.miniCellFilled,
                ]}
              />
            ))
          )}
        </View>
      )}
    </View>
  );
}

function StyleSchematicMini({
  styleId,
  active,
}: {
  styleId: CabinetStyleId;
  active: boolean;
}) {
  const stroke = active ? colors.primary : colors.warmTaupe;
  return (
    <View style={[styles.schematicBox, { borderColor: stroke }]}>
      {styleId === 'open' && (
        <View style={styles.schematicOpen}>
          <View style={[styles.schematicLine, { backgroundColor: stroke }]} />
          <View style={[styles.schematicLine, { backgroundColor: stroke }]} />
        </View>
      )}
      {styleId === 'sliding' && (
        <View style={styles.schematicSliding}>
          <View
            style={[
              styles.schematicSlidePane,
              {
                borderColor: stroke,
                backgroundColor: active
                  ? 'rgba(36,32,28,0.08)'
                  : 'rgba(140,135,126,0.1)',
              },
            ]}
          />
        </View>
      )}
      {styleId === 'hinged' && (
        <View style={styles.schematicHinged}>
          <View
            style={[
              styles.schematicDoorHalf,
              { borderRightWidth: 1, borderRightColor: stroke },
            ]}
          >
            <View
              style={[styles.schematicKnob, { backgroundColor: stroke }]}
            />
          </View>
          <View style={styles.schematicDoorHalf}>
            <View
              style={[styles.schematicKnob, { backgroundColor: stroke }]}
            />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F7F5F0',
  },
  header: {
    paddingHorizontal: spacing.pageMargin,
    paddingVertical: spacing.gutterSm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E5DFD5',
    backgroundColor: '#FAF8F4',
  },
  iconCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...typography.headlineMd,
    fontSize: 20,
    color: colors.onSurface,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  smallIconBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  savePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  savePillDone: {
    backgroundColor: '#454838',
  },
  savePillText: {
    ...typography.labelMd,
    color: colors.onPrimary,
  },
  studioStage: {
    flex: 1,
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.gutterSm,
    paddingBottom: spacing.gutterSm,
    justifyContent: 'center',
    gap: spacing.gutterSm,
    position: 'relative',
  },
  stageTopControls: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: -2,
  },
  doorTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
  },
  doorToggleText: {
    ...typography.labelSm,
    fontSize: 11,
    color: colors.onSurface,
  },
  contextBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 7,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
    gap: spacing.gutterSm,
  },
  contextInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  contextDot: {
    width: 7,
    height: 7,
    borderRadius: radius.full,
    backgroundColor: colors.secondary,
  },
  contextTitle: {
    ...typography.labelMd,
    color: colors.onSurface,
    flexShrink: 1,
  },
  contextSize: {
    ...typography.monoSm,
    fontSize: 11,
    color: colors.warmTaupe,
  },
  contextActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ctxBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    backgroundColor: '#FAF8F4',
    borderWidth: 1,
    borderColor: '#E5DFD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctxBtnDanger: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    backgroundColor: colors.secondaryContainer,
    borderWidth: 1,
    borderColor: 'rgba(196, 18, 26, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctxDivider: {
    width: 1,
    height: 16,
    backgroundColor: '#E5DFD5',
    marginHorizontal: 2,
  },
  contextHintBar: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  contextHintText: {
    ...typography.bodySm,
    fontSize: 11,
    color: colors.warmTaupe,
  },
  capacityBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 7,
    borderRadius: radius.default,
    backgroundColor: colors.secondaryContainer,
    borderWidth: 1,
    borderColor: 'rgba(196, 18, 26, 0.24)',
  },
  capacityBannerText: {
    ...typography.bodySm,
    fontSize: 11,
    lineHeight: 15,
    color: colors.secondary,
    flex: 1,
  },
  capacityHeaderGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  capacityMeterText: {
    ...typography.monoSm,
    fontSize: 10,
    color: colors.onSurfaceVariant,
  },
  capacityMeterFull: {
    color: colors.secondary,
    fontWeight: '600',
  },
  moduleTileUnavailable: {
    opacity: 0.5,
  },
  moduleSubNoSpace: {
    color: colors.secondary,
  },
  bottomDock: {
    backgroundColor: '#FAF8F4',
    borderTopWidth: 1,
    borderTopColor: '#E5DFD5',
    paddingTop: spacing.gutterSm,
    paddingBottom: spacing.gutterSm,
  },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.pageMargin,
    gap: spacing.gutterSm,
    borderBottomWidth: 1,
    borderBottomColor: '#ECE6DC',
    paddingBottom: spacing.gutterSm,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {
    backgroundColor: colors.primary,
  },
  tabLabel: {
    ...typography.labelSm,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  tabLabelActive: {
    color: colors.onPrimary,
  },
  dockBody: {
    paddingTop: spacing.gutterSm + 2,
    minHeight: 138,
    justifyContent: 'center',
  },
  dockSection: {
    gap: spacing.gutterSm,
  },
  dockSubHeader: {
    paddingHorizontal: spacing.pageMargin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dockSubLabel: {
    ...typography.labelSm,
    fontSize: 10,
    letterSpacing: 1.1,
    color: colors.warmTaupe,
  },
  baySwitchRow: {
    flexDirection: 'row',
    gap: 6,
  },
  baySwitchChip: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
  },
  baySwitchChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  baySwitchText: {
    ...typography.labelSm,
    fontSize: 10,
    color: colors.onSurfaceVariant,
  },
  baySwitchTextActive: {
    color: colors.onPrimary,
  },
  horizontalList: {
    paddingHorizontal: spacing.pageMargin,
    gap: spacing.gutterSm + 2,
  },
  templateCard: {
    width: 112,
    padding: 8,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
    alignItems: 'center',
    gap: 6,
  },
  templateCardActive: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  miniBlueprint: {
    width: 58,
    height: 62,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#5C4028',
    backgroundColor: '#F2ECE2',
    flexDirection: 'row',
    padding: 3,
    gap: 3,
  },
  miniBay: {
    flex: 1,
    gap: 2,
  },
  miniCell: {
    borderWidth: 1,
    borderColor: '#C8A97E',
    borderRadius: 2,
    backgroundColor: '#FAF8F4',
  },
  miniCellFilled: {
    backgroundColor: '#DFD2BE',
  },
  miniEmpty: {
    flex: 1,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#C8A97E',
    borderRadius: 2,
  },
  templateName: {
    ...typography.labelSm,
    fontSize: 10,
    color: colors.onSurface,
    textAlign: 'center',
  },
  moduleTile: {
    width: 104,
    padding: 9,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
    alignItems: 'center',
    gap: 4,
  },
  moduleIconBox: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: '#F3EFE8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  moduleLabel: {
    ...typography.labelSm,
    fontSize: 11,
    color: colors.onSurface,
    textAlign: 'center',
  },
  moduleSub: {
    ...typography.bodySm,
    fontSize: 9,
    lineHeight: 12,
    color: colors.warmTaupe,
    textAlign: 'center',
  },
  materialsWrap: {
    gap: 10,
  },
  swatchGroup: {
    gap: 6,
    paddingHorizontal: spacing.pageMargin,
  },
  swatchRow: {
    gap: 14,
    paddingRight: spacing.pageMargin,
  },
  swatchItem: {
    alignItems: 'center',
    gap: 4,
    width: 62,
  },
  swatchRing: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    padding: 2.5,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  swatchRingActive: {
    borderColor: colors.primary,
  },
  woodSwatch: {
    flex: 1,
    borderRadius: radius.full,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.12)',
    position: 'relative',
  },
  woodGrainStripe: {
    position: 'absolute',
    top: 8,
    left: 0,
    right: 0,
    height: 2,
  },
  woodGrainStripe2: {
    position: 'absolute',
    bottom: 8,
    left: 0,
    right: 0,
    height: 2,
    opacity: 0.45,
  },
  interiorSwatch: {
    flex: 1,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.14)',
  },
  swatchLabel: {
    ...typography.bodySm,
    fontSize: 10,
    color: colors.warmTaupe,
    textAlign: 'center',
  },
  swatchLabelActive: {
    color: colors.onSurface,
    fontWeight: '600',
  },
  styleRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.pageMargin,
    gap: spacing.gutterSm,
  },
  styleCard: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
    alignItems: 'center',
    gap: 5,
  },
  styleCardActive: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  schematicBox: {
    width: 44,
    height: 46,
    borderRadius: 4,
    borderWidth: 1.5,
    backgroundColor: '#F7F5F0',
    overflow: 'hidden',
  },
  schematicOpen: {
    flex: 1,
    justifyContent: 'space-evenly',
    paddingHorizontal: 4,
  },
  schematicLine: {
    height: 1.5,
    borderRadius: 1,
    opacity: 0.65,
  },
  schematicSliding: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  schematicSlidePane: {
    width: '54%',
    height: '100%',
    borderLeftWidth: 1.5,
  },
  schematicHinged: {
    flex: 1,
    flexDirection: 'row',
  },
  schematicDoorHalf: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  schematicKnob: {
    width: 2.5,
    height: 10,
    borderRadius: 2,
  },
  styleCardTitle: {
    ...typography.labelSm,
    fontSize: 11,
    color: colors.onSurface,
    textAlign: 'center',
  },
  styleCardTitleActive: {
    fontWeight: '600',
  },
  styleCardSub: {
    ...typography.bodySm,
    fontSize: 9,
    lineHeight: 12,
    color: colors.warmTaupe,
    textAlign: 'center',
  },
  disabledBtn: {
    opacity: 0.35,
  },
  pressed: {
    opacity: 0.82,
  },
});
