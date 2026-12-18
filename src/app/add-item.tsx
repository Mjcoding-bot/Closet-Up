import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FilterChip } from '@/components/FilterChip';
import { useWardrobe } from '@/context/WardrobeContext';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { DEFAULT_CABINET_DESIGN } from '@/types/cabinetStudio';
import {
  CABINET_SECTION_META,
  CabinetSection,
  CLOTHING_CATEGORIES,
  ClothingCategory,
  defaultCabinetSectionForCategory,
  OCCASION_OPTIONS,
  SEASON_OPTIONS,
} from '@/types/wardrobe';
import {
  generateTransparentCutout,
  removeGarmentBackground,
} from '@/utils/backgroundRemoval';
import { getCabinetPlacementOptions } from '@/utils/cabinetAssignment';
import { sanitizeCabinetDesign } from '@/utils/cabinetLayout';
import { detectDominantGarmentColor } from '@/utils/colorDetection';
import {
  detectGarmentFromCutout,
  detectGarmentFromName,
} from '@/utils/garmentDetection';

interface QueuedGarmentDraft {
  draftId: string;
  imageUri: string;
  originalImageUri: string;
  cutoutImageUri?: string;
  transparentCutoutUri?: string;
  useCutout: boolean;
  isRemovingBackground?: boolean;
  name: string;
  category: ClothingCategory;
  cabinetSection: CabinetSection;
  compartmentId?: string;
  hasManualPlacement?: boolean;
  autoDetectedRail?: boolean;
  primaryColor: string;
  detectedColorHex?: string;
  isDetectingColor?: boolean;
  seasons: string[];
  occasions: string[];
  notes: string;
}

function createDraft(
  imageUri: string,
  defaultCategory: ClothingCategory
): QueuedGarmentDraft {
  return {
    draftId: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    imageUri,
    originalImageUri: imageUri,
    cutoutImageUri: undefined,
    transparentCutoutUri: undefined,
    useCutout: false,
    isRemovingBackground: false,
    name: '',
    category: defaultCategory,
    cabinetSection: defaultCabinetSectionForCategory(defaultCategory),
    primaryColor: '',
    detectedColorHex: undefined,
    isDetectingColor: true,
    seasons: ['All-Season'],
    occasions: ['Everyday'],
    notes: '',
  };
}

export default function AddClothingScreen() {
  const params = useLocalSearchParams<{ category?: string }>();
  const initialCategory: ClothingCategory = useMemo(() => {
    if (
      params.category &&
      CLOTHING_CATEGORIES.includes(params.category as ClothingCategory)
    ) {
      return params.category as ClothingCategory;
    }
    return 'Tops';
  }, [params.category]);

  const { addItem, addItemsBatch, preferences } = useWardrobe();

  const activeCabinetDesign = useMemo(
    () =>
      sanitizeCabinetDesign(
        preferences.cabinetDesign ?? DEFAULT_CABINET_DESIGN
      ),
    [preferences.cabinetDesign]
  );
  const placementOptions = useMemo(
    () => getCabinetPlacementOptions(activeCabinetDesign),
    [activeCabinetDesign]
  );

  const findMatchingCompartmentId = (
    category: ClothingCategory,
    section: CabinetSection
  ): string | undefined => {
    const hangingRails = placementOptions.filter((o) => o.type === 'hanging');
    if (category === 'Shoes') {
      return (
        placementOptions.find((o) => o.type === 'shoes')?.compartmentId ??
        placementOptions.find((o) => o.type === 'shelves')?.compartmentId
      );
    }
    if (category === 'Bags') {
      return (
        placementOptions.find((o) => o.type === 'bags')?.compartmentId ??
        placementOptions.find((o) => o.type === 'shelves')?.compartmentId ??
        placementOptions.find(
          (o) => o.type === 'drawers' || o.type === 'accessories'
        )?.compartmentId
      );
    }
    if (category === 'Accessories') {
      return (
        placementOptions.find((o) => o.type === 'accessories')?.compartmentId ??
        placementOptions.find((o) => o.type === 'drawers')?.compartmentId ??
        placementOptions.find((o) => o.type === 'shelves')?.compartmentId
      );
    }
    if (category === 'Bottoms') {
      return (
        placementOptions.find((o) => o.type === 'shelves')?.compartmentId ??
        hangingRails[1]?.compartmentId ??
        hangingRails[0]?.compartmentId
      );
    }
    if (category === 'Knitwear') {
      return (
        placementOptions.find((o) => o.type === 'shelves')?.compartmentId ??
        hangingRails[0]?.compartmentId
      );
    }
    return (
      placementOptions.find((o) => o.cabinetSection === section)
        ?.compartmentId ?? hangingRails[0]?.compartmentId
    );
  };

  const [queue, setQueue] = useState<QueuedGarmentDraft[]>([]);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [showMoreDetails, setShowMoreDetails] = useState<boolean>(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [showUrlInput, setShowUrlInput] = useState<boolean>(false);
  const [imageUrlInput, setImageUrlInput] = useState<string>('');
  const [urlError, setUrlError] = useState<string | null>(null);

  const navigateBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/closet');
    }
  };

  const activeDraft = queue[activeIndex] ?? null;

  const updateActiveDraft = (patch: Partial<QueuedGarmentDraft>) => {
    setQueue((prev) =>
      prev.map((draft, idx) =>
        idx === activeIndex ? { ...draft, ...patch } : draft
      )
    );
  };

  const runCutoutForDraft = async (draftId: string, sourceUri: string) => {
    setQueue((prev) =>
      prev.map((entry) =>
        entry.draftId === draftId
          ? { ...entry, isRemovingBackground: true }
          : entry
      )
    );

    const [studioResult, transparentResult] = await Promise.all([
      removeGarmentBackground(sourceUri, {
        fillBackgroundColor: preferences.uniformWhiteBackground
          ? '#FFFFFF'
          : undefined,
      }),
      generateTransparentCutout(sourceUri),
    ]);

    setQueue((prev) =>
      prev.map((entry) => {
        if (entry.draftId !== draftId) return entry;
        const transparentUri = transparentResult.removed
          ? transparentResult.uri
          : entry.transparentCutoutUri;

        if (!studioResult.removed) {
          return {
            ...entry,
            isRemovingBackground: false,
            useCutout: false,
            imageUri: entry.originalImageUri,
            transparentCutoutUri: transparentUri,
          };
        }
        return {
          ...entry,
          isRemovingBackground: false,
          cutoutImageUri: studioResult.uri,
          transparentCutoutUri: transparentUri,
          useCutout: true,
          imageUri: studioResult.uri,
        };
      })
    );

    if (transparentResult.removed) {
      const detectedGarment = await detectGarmentFromCutout(
        transparentResult.uri
      );
      if (detectedGarment) {
        setQueue((prev) =>
          prev.map((entry) =>
            entry.draftId === draftId &&
            !entry.hasManualPlacement &&
            !entry.autoDetectedRail
              ? {
                  ...entry,
                  category: detectedGarment.category,
                  cabinetSection: detectedGarment.cabinetSection,
                  compartmentId: findMatchingCompartmentId(
                    detectedGarment.category,
                    detectedGarment.cabinetSection
                  ),
                  autoDetectedRail: true,
                }
              : entry
          )
        );
      }
    }

    if (studioResult.removed) {
      const detected = await detectDominantGarmentColor(studioResult.uri);
      if (detected) {
        setQueue((prev) =>
          prev.map((entry) =>
            entry.draftId === draftId
              ? {
                  ...entry,
                  detectedColorHex: detected.hex,
                  primaryColor: entry.primaryColor.trim()
                    ? entry.primaryColor
                    : detected.name,
                }
              : entry
          )
        );
      }
    }
  };

  const handleToggleBackgroundMode = (wantCutout: boolean) => {
    if (!activeDraft || activeDraft.isRemovingBackground) return;
    if (!wantCutout) {
      updateActiveDraft({
        useCutout: false,
        imageUri: activeDraft.originalImageUri,
      });
      return;
    }

    if (activeDraft.cutoutImageUri) {
      updateActiveDraft({
        useCutout: true,
        imageUri: activeDraft.cutoutImageUri,
      });
      return;
    }

    void runCutoutForDraft(activeDraft.draftId, activeDraft.originalImageUri);
  };

  const detectColorForDrafts = (drafts: QueuedGarmentDraft[]) => {
    drafts.forEach((draft) => {
      void detectDominantGarmentColor(draft.imageUri).then((detected) => {
        setQueue((prev) =>
          prev.map((entry) => {
            if (entry.draftId !== draft.draftId) return entry;
            return {
              ...entry,
              isDetectingColor: false,
              detectedColorHex: detected?.hex,
              primaryColor: entry.primaryColor.trim()
                ? entry.primaryColor
                : (detected?.name ?? ''),
            };
          })
        );
      });

      if (Platform.OS === 'web') {
        if (
          preferences.uniformWhiteBackground ||
          preferences.autoBackgroundRemoval
        ) {
          void runCutoutForDraft(draft.draftId, draft.originalImageUri);
        } else {
          // Always prepare a cached transparent cutout for Mannequin Preview
          // even when wardrobe thumbnails keep their original photo background.
          void generateTransparentCutout(draft.originalImageUri).then(
            async (transparentResult) => {
              if (!transparentResult.removed) return;
              const detectedGarment = await detectGarmentFromCutout(
                transparentResult.uri
              );
              setQueue((prev) =>
                prev.map((entry) => {
                  if (entry.draftId !== draft.draftId) return entry;
                  const shouldApplyDetection =
                    Boolean(detectedGarment) &&
                    !entry.hasManualPlacement &&
                    !entry.autoDetectedRail;
                  return {
                    ...entry,
                    transparentCutoutUri: transparentResult.uri,
                    ...(shouldApplyDetection && detectedGarment
                      ? {
                          category: detectedGarment.category,
                          cabinetSection: detectedGarment.cabinetSection,
                          compartmentId: findMatchingCompartmentId(
                            detectedGarment.category,
                            detectedGarment.cabinetSection
                          ),
                          autoDetectedRail: true,
                        }
                      : {}),
                  };
                })
              );
            }
          );
        }
      }
    });
  };

  const handlePickFromGallery = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Photo Library Access Needed',
        'Please allow photo library access to import existing clothing images.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: 10,
      quality: 0.88,
    });

    if (result.canceled || !result.assets.length) {
      return;
    }

    const newDrafts = result.assets.map((asset) => {
      const draft = createDraft(asset.uri, initialCategory);
      const fileHint = asset.fileName
        ? detectGarmentFromName(asset.fileName.replace(/[-_]+/g, ' '))
        : null;
      if (fileHint) {
        return {
          ...draft,
          category: fileHint.category,
          cabinetSection: fileHint.cabinetSection,
          compartmentId: findMatchingCompartmentId(
            fileHint.category,
            fileHint.cabinetSection
          ),
          autoDetectedRail: true,
        };
      }
      return {
        ...draft,
        compartmentId: findMatchingCompartmentId(
          draft.category,
          draft.cabinetSection
        ),
      };
    });

    setQueue((prev) => {
      const updated = [...prev, ...newDrafts];
      if (prev.length === 0) {
        setActiveIndex(0);
      }
      return updated;
    });
    detectColorForDrafts(newDrafts);
  };

  const handleAddFromUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) {
      setUrlError('Paste an image URL (https://...) first.');
      return;
    }

    const isValid =
      /^https?:\/\/\S+$/i.test(trimmed) || /^data:image\/[a-z0-9.+-]+;base64,/i.test(trimmed);
    if (!isValid) {
      setUrlError('Please enter a valid http(s):// or data:image URL.');
      return;
    }

    const baseDraft = createDraft(trimmed, initialCategory);
    const urlHint = detectGarmentFromName(
      trimmed.replace(/[/\-_?&=.%]+/g, ' ')
    );
    const draft: QueuedGarmentDraft = urlHint
      ? {
          ...baseDraft,
          category: urlHint.category,
          cabinetSection: urlHint.cabinetSection,
          compartmentId: findMatchingCompartmentId(
            urlHint.category,
            urlHint.cabinetSection
          ),
          autoDetectedRail: true,
        }
      : {
          ...baseDraft,
          compartmentId: findMatchingCompartmentId(
            baseDraft.category,
            baseDraft.cabinetSection
          ),
        };
    setUrlError(null);
    setImageUrlInput('');
    setShowUrlInput(false);

    setQueue((prev) => {
      const updated = [...prev, draft];
      setActiveIndex(updated.length - 1);
      return updated;
    });
    detectColorForDrafts([draft]);
  };

  const handleRemoveDraft = (indexToRemove: number) => {
    setQueue((prev) => {
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      if (activeIndex >= next.length) {
        setActiveIndex(Math.max(0, next.length - 1));
      }
      return next;
    });
  };

  const toggleTag = (field: 'seasons' | 'occasions', tag: string) => {
    if (!activeDraft) return;
    const current = activeDraft[field];
    const exists = current.includes(tag);
    const next = exists
      ? current.filter((item) => item !== tag)
      : [...current, tag];
    updateActiveDraft({ [field]: next });
  };

  const handleSaveActive = async () => {
    if (!activeDraft || isSaving) return;

    const trimmedName = activeDraft.name.trim();
    if (!trimmedName) {
      setNameError('Please enter a name for this piece.');
      return;
    }
    setNameError(null);

    try {
      setIsSaving(true);
      await addItem({
        name: trimmedName,
        category: activeDraft.category,
        cabinetSection: activeDraft.cabinetSection,
        compartmentId: activeDraft.compartmentId,
        garmentType: activeDraft.category,
        primaryColor: activeDraft.primaryColor.trim() || 'Neutral',
        seasons:
          activeDraft.seasons.length > 0 ? activeDraft.seasons : ['All-Season'],
        occasions:
          activeDraft.occasions.length > 0
            ? activeDraft.occasions
            : ['Everyday'],
        imageUri: activeDraft.imageUri,
        originalImageUri: activeDraft.originalImageUri,
        cutoutImageUri: activeDraft.cutoutImageUri,
        transparentCutoutUri: activeDraft.transparentCutoutUri,
        notes: activeDraft.notes,
      });

      const remaining = queue.filter((_, idx) => idx !== activeIndex);
      if (remaining.length === 0) {
        navigateBack();
      } else {
        setQueue(remaining);
        setActiveIndex(Math.min(activeIndex, remaining.length - 1));
      }
    } catch {
      Alert.alert(
        'Could Not Save Piece',
        'There was a problem saving this garment to your closet.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAll = async () => {
    if (queue.length === 0 || isSaving) return;
    const missingNameIdx = queue.findIndex((draft) => !draft.name.trim());
    if (missingNameIdx !== -1) {
      setActiveIndex(missingNameIdx);
      setNameError('Please enter a name for each piece before saving all.');
      return;
    }
    setNameError(null);

    try {
      setIsSaving(true);
      await addItemsBatch(
        queue.map((draft) => ({
          name: draft.name.trim(),
          category: draft.category,
          cabinetSection: draft.cabinetSection,
          compartmentId: draft.compartmentId,
          garmentType: draft.category,
          primaryColor: draft.primaryColor.trim() || 'Neutral',
          seasons: draft.seasons.length > 0 ? draft.seasons : ['All-Season'],
          occasions:
            draft.occasions.length > 0 ? draft.occasions : ['Everyday'],
          imageUri: draft.imageUri,
          originalImageUri: draft.originalImageUri,
          cutoutImageUri: draft.cutoutImageUri,
          transparentCutoutUri: draft.transparentCutoutUri,
          notes: draft.notes,
        }))
      );
      navigateBack();
    } catch {
      Alert.alert(
        'Could Not Save Items',
        'There was a problem saving your garments.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Contextual Task Header */}
      <View style={styles.header}>
        <Pressable
          onPress={navigateBack}
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
        >
          <MaterialCommunityIcons
            name="arrow-left"
            size={20}
            color={colors.onSurface}
          />
        </Pressable>

        <Text style={styles.headerTitle}>Add Clothing</Text>

        <Text style={styles.counterText}>
          {queue.length > 0 ? `${activeIndex + 1} of ${queue.length}` : 'New'}
        </Text>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Multi-Photo Gallery & Paste URL Bar */}
          <View style={styles.sourceBar}>
            <View style={styles.sourceButtons}>
              <Pressable
                onPress={() => void handlePickFromGallery()}
                style={({ pressed }) => [
                  styles.sourcePillPrimary,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name="image-multiple-outline"
                  size={16}
                  color={colors.onPrimary}
                />
                <Text style={styles.sourcePillPrimaryText}>
                  {queue.length > 0 ? `Gallery (${queue.length})` : 'Gallery'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setShowUrlInput((prev) => !prev);
                  setUrlError(null);
                }}
                style={({ pressed }) => [
                  showUrlInput
                    ? styles.sourcePillActiveOutline
                    : styles.sourcePillOutline,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name="link-variant"
                  size={16}
                  color={showUrlInput ? colors.secondary : colors.onSurface}
                />
                <Text
                  style={[
                    styles.sourcePillOutlineText,
                    showUrlInput && styles.sourcePillActiveText,
                  ]}
                >
                  Paste URL
                </Text>
              </Pressable>
            </View>

            {showUrlInput && (
              <View style={styles.urlImportBox}>
                <View style={styles.urlInputRow}>
                  <TextInput
                    value={imageUrlInput}
                    onChangeText={(text) => {
                      if (urlError) setUrlError(null);
                      setImageUrlInput(text);
                    }}
                    placeholder="Paste image URL (https://...)"
                    placeholderTextColor={colors.warmTaupe}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    returnKeyType="done"
                    onSubmitEditing={handleAddFromUrl}
                    style={[
                      styles.urlInput,
                      urlError ? styles.urlInputError : null,
                    ]}
                  />
                  <Pressable
                    onPress={handleAddFromUrl}
                    style={({ pressed }) => [
                      styles.urlAddBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.urlAddBtnText}>Add</Text>
                  </Pressable>
                </View>
                {urlError && <Text style={styles.urlErrorText}>{urlError}</Text>}
              </View>
            )}
          </View>

          {/* Multi-Image Thumbnail Queue */}
          {queue.length > 1 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.queueRow}
            >
              {queue.map((draft, idx) => (
                <Pressable
                  key={draft.draftId}
                  onPress={() => setActiveIndex(idx)}
                  style={[
                    styles.queueThumbWrap,
                    idx === activeIndex && styles.queueThumbActive,
                  ]}
                >
                  <Image
                    source={{ uri: draft.imageUri }}
                    style={styles.queueThumb}
                    contentFit="cover"
                  />
                </Pressable>
              ))}
            </ScrollView>
          )}

          {/* Main Preview Area */}
          {activeDraft ? (
            <View style={styles.previewGroup}>
              <View
                style={[
                  styles.previewCard,
                  activeDraft.useCutout &&
                    (preferences.uniformWhiteBackground
                      ? styles.previewCardWhiteStudio
                      : styles.previewCardCutout),
                ]}
              >
                <Image
                  source={{ uri: activeDraft.imageUri }}
                  style={styles.previewImage}
                  contentFit={activeDraft.useCutout ? 'contain' : 'cover'}
                  transition={180}
                />
                {activeDraft.useCutout && !activeDraft.isRemovingBackground && (
                  <View style={styles.cutoutReadyBadge}>
                    <MaterialCommunityIcons
                      name="check-circle-outline"
                      size={13}
                      color={colors.onPrimary}
                    />
                    <Text style={styles.cutoutReadyText}>
                      {preferences.uniformWhiteBackground
                        ? 'White Studio'
                        : 'Clean Cutout'}
                    </Text>
                  </View>
                )}
                {activeDraft.isRemovingBackground && (
                  <View style={styles.processingOverlay}>
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                    <Text style={styles.processingText}>
                      Removing background…
                    </Text>
                  </View>
                )}
                <Pressable
                  onPress={() => handleRemoveDraft(activeIndex)}
                  accessibilityLabel="Remove photo from queue"
                  style={({ pressed }) => [
                    styles.removePhotoButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="close"
                    size={16}
                    color={colors.onSurface}
                  />
                </Pressable>
              </View>

              {/* Background Removal Toggle Bar */}
              <View style={styles.bgRemovalBar}>
                <View style={styles.bgRemovalLeft}>
                  <MaterialCommunityIcons
                    name="auto-fix"
                    size={16}
                    color={colors.secondary}
                  />
                  <Text style={styles.bgRemovalLabel}>Background Removal</Text>
                </View>
                <View style={styles.bgRemovalToggleGroup}>
                  <Pressable
                    onPress={() => handleToggleBackgroundMode(true)}
                    disabled={activeDraft.isRemovingBackground}
                    style={({ pressed }) => [
                      styles.bgTogglePill,
                      activeDraft.useCutout && styles.bgTogglePillActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.bgToggleText,
                        activeDraft.useCutout && styles.bgToggleTextActive,
                      ]}
                    >
                      Clean Cutout
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleToggleBackgroundMode(false)}
                    disabled={activeDraft.isRemovingBackground}
                    style={({ pressed }) => [
                      styles.bgTogglePill,
                      !activeDraft.useCutout && styles.bgTogglePillActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.bgToggleText,
                        !activeDraft.useCutout && styles.bgToggleTextActive,
                      ]}
                    >
                      Original
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.emptyUploadCard}>
              <View style={styles.emptyUploadIcon}>
                <MaterialCommunityIcons
                  name="hanger"
                  size={30}
                  color={colors.secondary}
                />
              </View>
              <Text style={styles.emptyUploadTitle}>Upload Garments</Text>
              <Text style={styles.emptyUploadSubtitle}>
                Import clothing photos from your library or paste a direct image
                URL.
              </Text>
              <View style={styles.emptyCtaRow}>
                <Pressable
                  onPress={() => void handlePickFromGallery()}
                  style={({ pressed }) => [
                    styles.sourcePillPrimary,
                    pressed && styles.pressed,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="image-multiple-outline"
                    size={16}
                    color={colors.onPrimary}
                  />
                  <Text style={styles.sourcePillPrimaryText}>
                    Choose Photos
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setShowUrlInput(true);
                    setUrlError(null);
                  }}
                  style={({ pressed }) => [
                    styles.sourcePillOutline,
                    pressed && styles.pressed,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="link-variant"
                    size={16}
                    color={colors.onSurface}
                  />
                  <Text style={styles.sourcePillOutlineText}>Paste URL</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Item Details Form — Fast Essentials + Optional Details */}
          {activeDraft && (
            <View style={styles.formSection}>
              {/* Piece Name */}
              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <Text style={styles.fieldLabel}>
                    Piece Name <Text style={styles.requiredMark}>*</Text>
                  </Text>
                </View>
                <TextInput
                  value={activeDraft.name}
                  onChangeText={(text) => {
                    if (nameError && text.trim()) setNameError(null);
                    const nameMatch = !activeDraft.hasManualPlacement
                      ? detectGarmentFromName(text)
                      : null;
                    updateActiveDraft({
                      name: text,
                      ...(nameMatch
                        ? {
                            category: nameMatch.category,
                            cabinetSection: nameMatch.cabinetSection,
                            compartmentId: findMatchingCompartmentId(
                              nameMatch.category,
                              nameMatch.cabinetSection
                            ),
                            autoDetectedRail: true,
                          }
                        : {}),
                    });
                  }}
                  placeholder="e.g., White Cotton Tee or Black Pants"
                  placeholderTextColor={colors.warmTaupe}
                  style={[
                    styles.textInput,
                    nameError && styles.textInputError,
                  ]}
                />
                {nameError ? (
                  <Text style={styles.fieldErrorText}>{nameError}</Text>
                ) : null}
              </View>

              {/* Category — single horizontal row, auto-maps cabinet rail */}
              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <Text style={styles.fieldLabel}>Category</Text>
                  <Text style={styles.detectStatusText}>
                    →{' '}
                    {placementOptions.find(
                      (o) => o.compartmentId === activeDraft.compartmentId
                    )?.label ??
                      CABINET_SECTION_META[activeDraft.cabinetSection].label}
                  </Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.presetRow}
                >
                  {CLOTHING_CATEGORIES.map((category) => (
                    <FilterChip
                      key={category}
                      label={category}
                      selected={activeDraft.category === category}
                      onPress={() => {
                        const nextSection =
                          defaultCabinetSectionForCategory(category);
                        updateActiveDraft({
                          category,
                          cabinetSection: nextSection,
                          compartmentId: findMatchingCompartmentId(
                            category,
                            nextSection
                          ),
                          hasManualPlacement: true,
                          autoDetectedRail: false,
                        });
                      }}
                    />
                  ))}
                </ScrollView>
              </View>

              {/* Cabinet Placement — matches user's actual Cabinet Studio compartments */}
              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <Text style={styles.fieldLabel}>Cabinet Placement</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.presetRow}
                >
                  {placementOptions.length > 0
                    ? placementOptions.map((opt) => (
                        <FilterChip
                          key={opt.compartmentId}
                          label={opt.label}
                          selected={
                            activeDraft.compartmentId
                              ? activeDraft.compartmentId === opt.compartmentId
                              : activeDraft.cabinetSection ===
                                opt.cabinetSection
                          }
                          onPress={() =>
                            updateActiveDraft({
                              compartmentId: opt.compartmentId,
                              cabinetSection: opt.cabinetSection,
                              hasManualPlacement: true,
                              autoDetectedRail: false,
                            })
                          }
                        />
                      ))
                    : (
                        Object.keys(CABINET_SECTION_META) as CabinetSection[]
                      ).map((section) => (
                        <FilterChip
                          key={section}
                          label={CABINET_SECTION_META[section].label}
                          selected={activeDraft.cabinetSection === section}
                          onPress={() =>
                            updateActiveDraft({
                              compartmentId: undefined,
                              cabinetSection: section,
                              hasManualPlacement: true,
                              autoDetectedRail: false,
                            })
                          }
                        />
                      ))}
                </ScrollView>
              </View>

              {/* Primary Color — auto-detected from photo, freely editable */}
              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <Text style={styles.fieldLabel}>Color</Text>
                  {activeDraft.detectedColorHex ? (
                    <View
                      style={[
                        styles.colorSwatchDot,
                        { backgroundColor: activeDraft.detectedColorHex },
                      ]}
                    />
                  ) : null}
                </View>
                <TextInput
                  value={activeDraft.primaryColor}
                  onChangeText={(text) =>
                    updateActiveDraft({ primaryColor: text })
                  }
                  placeholder={
                    activeDraft.isDetectingColor
                      ? 'Detecting garment color…'
                      : 'e.g., Navy Blue, Black, White'
                  }
                  placeholderTextColor={colors.warmTaupe}
                  style={styles.textInput}
                />
              </View>

              {/* Collapsible Optional Details */}
              <Pressable
                onPress={() => setShowMoreDetails((prev) => !prev)}
                style={({ pressed }) => [
                  styles.moreDetailsToggle,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.moreDetailsLeft}>
                  <Text style={styles.moreDetailsTitle}>
                    More details (Optional)
                  </Text>
                  <Text style={styles.moreDetailsSub} numberOfLines={1}>
                    {CABINET_SECTION_META[activeDraft.cabinetSection].label}
                    {' · '}
                    {activeDraft.seasons[0] ?? 'All-Season'}
                    {' · '}
                    {activeDraft.occasions[0] ?? 'Everyday'}
                  </Text>
                </View>
                <MaterialCommunityIcons
                  name={showMoreDetails ? 'chevron-up' : 'chevron-down'}
                  size={20}
                  color={colors.onSurfaceVariant}
                />
              </Pressable>

              {showMoreDetails && (
                <View style={styles.moreDetailsBody}>

                  {/* Season */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Season</Text>
                    <View style={styles.wrapChips}>
                      {SEASON_OPTIONS.map((season) => (
                        <FilterChip
                          key={season}
                          label={season}
                          selected={activeDraft.seasons.includes(season)}
                          onPress={() => toggleTag('seasons', season)}
                        />
                      ))}
                    </View>
                  </View>

                  {/* Occasion */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Occasion</Text>
                    <View style={styles.wrapChips}>
                      {OCCASION_OPTIONS.map((occasion) => (
                        <FilterChip
                          key={occasion}
                          label={occasion}
                          selected={activeDraft.occasions.includes(occasion)}
                          onPress={() => toggleTag('occasions', occasion)}
                        />
                      ))}
                    </View>
                  </View>

                  {/* Notes */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Notes</Text>
                    <TextInput
                      value={activeDraft.notes}
                      onChangeText={(text) =>
                        updateActiveDraft({ notes: text })
                      }
                      placeholder="Fabric, fit, or styling notes..."
                      placeholderTextColor={colors.warmTaupe}
                      multiline
                      numberOfLines={3}
                      style={[styles.textInput, styles.textArea]}
                    />
                  </View>
                </View>
              )}

              {/* Primary Save CTA */}
              <View style={styles.saveActions}>
                <Pressable
                  onPress={() => void handleSaveActive()}
                  disabled={isSaving}
                  style={({ pressed }) => [
                    styles.savePrimaryButton,
                    pressed && styles.pressed,
                    isSaving && styles.disabled,
                  ]}
                >
                  {isSaving ? (
                    <ActivityIndicator color={colors.onPrimary} />
                  ) : (
                    <Text style={styles.savePrimaryText}>
                      {queue.length > 1
                        ? `Save Piece (${activeIndex + 1} of ${queue.length})`
                        : 'Save to Closet'}
                    </Text>
                  )}
                </Pressable>

                {queue.length > 1 && (
                  <Pressable
                    onPress={() => void handleSaveAll()}
                    disabled={isSaving}
                    style={({ pressed }) => [
                      styles.saveSecondaryButton,
                      pressed && styles.pressed,
                      isSaving && styles.disabled,
                    ]}
                  >
                    <Text style={styles.saveSecondaryText}>
                      Save All {queue.length} Pieces to Closet
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  flex: {
    flex: 1,
  },
  header: {
    paddingHorizontal: spacing.pageMargin,
    paddingVertical: spacing.gutterMd,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLow,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...typography.headlineMd,
    color: colors.onSurface,
  },
  counterText: {
    ...typography.labelMd,
    color: colors.onSurfaceVariant,
    minWidth: 44,
    textAlign: 'right',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.gutterLg,
    paddingBottom: spacing.section,
    gap: spacing.gutterLg,
  },
  sourceBar: {
    flexDirection: 'column',
    gap: spacing.gutterSm,
  },
  sourceButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  sourcePillOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterXs,
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: spacing.gutterSm,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  sourcePillOutlineText: {
    ...typography.labelMd,
    color: colors.onSurface,
  },
  sourcePillPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterXs,
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: spacing.gutterSm,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  sourcePillPrimaryText: {
    ...typography.labelMd,
    color: colors.onPrimary,
  },
  queueRow: {
    gap: spacing.gutterSm,
  },
  queueThumbWrap: {
    width: 56,
    height: 70,
    borderRadius: radius.sm,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainer,
  },
  queueThumbActive: {
    borderColor: colors.secondary,
    borderWidth: 2,
  },
  queueThumb: {
    width: '100%',
    height: '100%',
  },
  previewGroup: {
    gap: spacing.gutterSm + 2,
  },
  previewCard: {
    width: '100%',
    aspectRatio: 4 / 5,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    position: 'relative',
  },
  previewCardCutout: {
    backgroundColor: '#E5E1D9',
    padding: spacing.gutterMd,
  },
  previewCardWhiteStudio: {
    backgroundColor: '#FFFFFF',
    padding: spacing.gutterMd,
  },
  cutoutReadyBadge: {
    position: 'absolute',
    top: spacing.gutterMd,
    left: spacing.gutterMd,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(28, 28, 28, 0.82)',
  },
  cutoutReadyText: {
    ...typography.labelSm,
    fontSize: 10,
    letterSpacing: 0.4,
    color: colors.onPrimary,
  },
  processingOverlay: {
    position: 'absolute',
    bottom: spacing.gutterMd,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: 'rgba(28, 28, 28, 0.86)',
  },
  processingText: {
    ...typography.labelMd,
    fontSize: 11,
    color: colors.onPrimary,
  },
  bgRemovalBar: {
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: spacing.gutterSm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.gutterSm,
  },
  bgRemovalLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
    flexShrink: 1,
  },
  bgRemovalLabel: {
    ...typography.labelMd,
    color: colors.onSurface,
  },
  bgRemovalToggleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bgTogglePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  bgTogglePillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  bgToggleText: {
    ...typography.labelMd,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  bgToggleTextActive: {
    color: colors.onPrimary,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  removePhotoButton: {
    position: 'absolute',
    top: spacing.gutterMd,
    right: spacing.gutterMd,
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyUploadCard: {
    paddingVertical: 48,
    paddingHorizontal: spacing.gutterXl,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.oakWood,
    alignItems: 'center',
    gap: spacing.gutterMd,
  },
  emptyUploadIcon: {
    width: 60,
    height: 60,
    borderRadius: radius.full,
    backgroundColor: colors.primaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyUploadTitle: {
    ...typography.headlineMd,
    fontSize: 20,
    color: colors.onSurface,
    textAlign: 'center',
  },
  emptyUploadSubtitle: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    maxWidth: 260,
  },
  emptyCtaRow: {
    flexDirection: 'row',
    gap: spacing.gutterSm,
    marginTop: spacing.gutterXs,
  },
  formSection: {
    gap: spacing.gutterLg,
  },
  formHeading: {
    ...typography.headlineMd,
    fontSize: 20,
    color: colors.onSurface,
  },
  fieldGroup: {
    gap: spacing.gutterSm,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fieldLabel: {
    ...typography.labelMd,
    color: colors.onSurfaceVariant,
  },
  requiredMark: {
    color: colors.secondary,
  },
  textInputError: {
    borderColor: colors.error,
  },
  fieldErrorText: {
    ...typography.bodySm,
    color: colors.error,
  },
  detectStatusText: {
    ...typography.bodySm,
    color: colors.warmTaupe,
  },
  detectedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  colorSwatchDot: {
    width: 10,
    height: 10,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(28, 28, 28, 0.18)',
  },
  detectedBadgeText: {
    ...typography.labelSm,
    fontSize: 10,
    letterSpacing: 0.4,
    color: colors.onSurfaceVariant,
  },
  moreDetailsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: spacing.gutterMd,
    borderRadius: radius.default,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    gap: spacing.gutterSm,
  },
  moreDetailsLeft: {
    flex: 1,
    gap: 2,
  },
  moreDetailsTitle: {
    ...typography.labelLg,
    color: colors.onSurface,
  },
  moreDetailsSub: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
  },
  moreDetailsBody: {
    gap: spacing.gutterLg,
    padding: spacing.gutterMd,
    borderRadius: radius.default,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  textInput: {
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: radius.default,
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 11,
    ...typography.bodyMd,
    color: colors.onSurface,
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.gutterSm,
  },
  presetRow: {
    gap: spacing.gutterSm,
    paddingTop: spacing.gutterXs,
  },
  saveActions: {
    gap: spacing.gutterSm,
    paddingTop: spacing.gutterSm,
  },
  savePrimaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savePrimaryText: {
    ...typography.labelLg,
    color: colors.onPrimary,
  },
  saveSecondaryButton: {
    backgroundColor: colors.primaryContainer,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.oakWood,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveSecondaryText: {
    ...typography.labelMd,
    color: colors.onPrimaryContainer,
  },
  cameraModal: {
    flex: 1,
    backgroundColor: colors.espressoInk,
  },
  cameraTopBar: {
    paddingHorizontal: spacing.pageMargin,
    paddingVertical: spacing.gutterMd,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cameraIconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraTitle: {
    ...typography.titleLg,
    color: colors.onPrimary,
  },
  cameraViewport: {
    flex: 1,
    marginHorizontal: spacing.pageMargin,
    borderRadius: radius.md,
    overflow: 'hidden',
    position: 'relative',
  },
  cameraView: {
    flex: 1,
  },
  cameraFrameGuide: {
    position: 'absolute',
    inset: 24,
    borderWidth: 1,
    borderColor: 'rgba(247, 245, 240, 0.45)',
    borderRadius: radius.md,
  },
  cameraControls: {
    paddingHorizontal: spacing.pageMargin,
    paddingVertical: spacing.gutterXl,
    alignItems: 'center',
    gap: spacing.gutterMd,
  },
  cameraHint: {
    ...typography.bodySm,
    color: colors.oakLight,
    textAlign: 'center',
  },
  shutterOuter: {
    width: 74,
    height: 74,
    borderRadius: radius.full,
    borderWidth: 3,
    borderColor: colors.warmIvory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: radius.full,
    backgroundColor: colors.warmIvory,
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.6,
  },
  sourcePillActiveOutline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterXs + 2,
    paddingHorizontal: spacing.gutterMd + 2,
    paddingVertical: spacing.gutterSm + 1,
    borderRadius: radius.full,
    backgroundColor: colors.secondaryContainer,
    borderWidth: 1,
    borderColor: colors.secondary,
  },
  sourcePillActiveText: {
    color: colors.secondary,
  },
  urlImportBox: {
    width: '100%',
    gap: 6,
    paddingTop: spacing.gutterSm,
  },
  urlInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  urlInput: {
    flex: 1,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: radius.default,
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 10,
    ...typography.bodyMd,
    color: colors.onSurface,
  },
  urlInputError: {
    borderColor: colors.error,
  },
  urlAddBtn: {
    paddingHorizontal: spacing.gutterLg,
    paddingVertical: 10,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  urlAddBtnText: {
    ...typography.labelMd,
    color: colors.onPrimary,
  },
  urlErrorText: {
    ...typography.bodySm,
    color: colors.error,
  },
});
