import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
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
import { removeGarmentBackground } from '@/utils/backgroundRemoval';
import { getCabinetPlacementOptions } from '@/utils/cabinetAssignment';
import { sanitizeCabinetDesign } from '@/utils/cabinetLayout';

export default function ClothingItemDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, preferences, updateItem, removeItem, toggleFavorite } =
    useWardrobe();

  const item = items.find((entry) => entry.id === id);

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

  const [isEditing, setIsEditing] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState<ClothingCategory>(
    item?.category ?? 'Tops'
  );
  const [cabinetSection, setCabinetSection] = useState<CabinetSection>(
    item?.cabinetSection ?? 'hanging'
  );
  const [compartmentId, setCompartmentId] = useState<string | undefined>(
    item?.compartmentId
  );
  const [primaryColor, setPrimaryColor] = useState(item?.primaryColor ?? '');
  const [seasons, setSeasons] = useState<string[]>(item?.seasons ?? []);
  const [occasions, setOccasions] = useState<string[]>(item?.occasions ?? []);
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [draftImageUri, setDraftImageUri] = useState(item?.imageUri ?? '');
  const [draftCutoutUri, setDraftCutoutUri] = useState<string | undefined>(
    item?.cutoutImageUri
  );
  const [useCutout, setUseCutout] = useState<boolean>(
    Boolean(item?.cutoutImageUri && item.imageUri === item.cutoutImageUri)
  );
  const [isGeneratingCutout, setIsGeneratingCutout] = useState(false);

  const navigateBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/closet');
    }
  };

  const startEditing = () => {
    if (!item) return;
    setName(item.name);
    setCategory(item.category);
    setCabinetSection(item.cabinetSection);
    setCompartmentId(item.compartmentId);
    setPrimaryColor(item.primaryColor);
    setSeasons(item.seasons);
    setOccasions(item.occasions);
    setNotes(item.notes);
    setDraftImageUri(item.imageUri);
    setDraftCutoutUri(item.cutoutImageUri);
    setUseCutout(
      Boolean(item.cutoutImageUri && item.imageUri === item.cutoutImageUri)
    );
    setIsEditing(true);
  };

  if (!item) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable onPress={navigateBack} style={styles.iconButton}>
            <MaterialCommunityIcons
              name="arrow-left"
              size={20}
              color={colors.onSurface}
            />
          </Pressable>
          <Text style={styles.headerTitle}>Piece</Text>
          <View style={styles.headerSpacer} />
        </View>
        <View style={styles.notFoundBox}>
          <Text style={styles.notFoundTitle}>Piece not found</Text>
          <Text style={styles.notFoundSub}>
            This garment may have been removed from your wardrobe.
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const handleSwitchPhotoMode = async (wantCutout: boolean) => {
    if (!item || isGeneratingCutout) return;
    const originalUri = item.originalImageUri ?? item.imageUri;

    if (!wantCutout) {
      setUseCutout(false);
      setDraftImageUri(originalUri);
      return;
    }

    if (draftCutoutUri) {
      setUseCutout(true);
      setDraftImageUri(draftCutoutUri);
      return;
    }

    try {
      setIsGeneratingCutout(true);
      const result = await removeGarmentBackground(originalUri, {
        fillBackgroundColor: preferences.uniformWhiteBackground
          ? '#FFFFFF'
          : undefined,
      });
      if (result.removed) {
        setDraftCutoutUri(result.uri);
        setDraftImageUri(result.uri);
        setUseCutout(true);
      }
    } finally {
      setIsGeneratingCutout(false);
    }
  };

  const handleSaveChanges = async () => {
    const originalUri = item.originalImageUri ?? item.imageUri;
    await updateItem(item.id, {
      name: name.trim() || item.name,
      category,
      cabinetSection,
      compartmentId,
      primaryColor: primaryColor.trim() || item.primaryColor,
      seasons,
      occasions,
      notes,
      imageUri: draftImageUri || item.imageUri,
      originalImageUri: originalUri,
      cutoutImageUri: draftCutoutUri,
    });
    setIsEditing(false);
  };

  const handleDelete = () => {
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (isDeleting) return;
    try {
      setIsDeleting(true);
      await removeItem(item.id);
      setIsDeleteModalOpen(false);
      navigateBack();
    } finally {
      setIsDeleting(false);
    }
  };

  const toggleSelection = (
    list: string[],
    setter: (next: string[]) => void,
    value: string
  ) => {
    setter(
      list.includes(value)
        ? list.filter((entry) => entry !== value)
        : [...list, value]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={navigateBack}
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.iconButton,
            pressed && styles.pressed,
          ]}
        >
          <MaterialCommunityIcons
            name="arrow-left"
            size={20}
            color={colors.onSurface}
          />
        </Pressable>

        <Text style={styles.headerTitle} numberOfLines={1}>
          {isEditing ? 'Edit Piece' : item.category}
        </Text>

        <Pressable
          onPress={() => {
            if (isEditing) {
              void handleSaveChanges();
            } else {
              startEditing();
            }
          }}
          style={({ pressed }) => [
            styles.editHeaderPill,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.editHeaderPillText}>
            {isEditing ? 'Save' : 'Edit'}
          </Text>
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Garment Photo */}
          <View style={styles.photoCard}>
            <Image
              source={{ uri: isEditing ? draftImageUri || item.imageUri : item.imageUri }}
              style={styles.photo}
              contentFit="cover"
              transition={200}
            />
            <Pressable
              onPress={() => void toggleFavorite(item.id)}
              accessibilityLabel="Toggle favorite"
              style={({ pressed }) => [
                styles.favoriteFloating,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name={item.isFavorite ? 'heart' : 'heart-outline'}
                size={20}
                color={item.isFavorite ? colors.secondary : colors.onSurface}
              />
            </Pressable>
          </View>

          {!isEditing ? (
            <View style={styles.detailsCard}>
              <View style={styles.titleBlock}>
                <Text style={styles.itemTitle}>{item.name}</Text>
                <Text style={styles.itemMeta}>
                  {placementOptions.find(
                    (opt) => opt.compartmentId === item.compartmentId
                  )?.label ?? CABINET_SECTION_META[item.cabinetSection].label}
                  {item.primaryColor ? ` · ${item.primaryColor}` : ''}
                </Text>
              </View>

              {item.seasons.length > 0 && (
                <View style={styles.tagSection}>
                  <Text style={styles.tagHeading}>SEASON</Text>
                  <View style={styles.tagRow}>
                    {item.seasons.map((season) => (
                      <View key={season} style={styles.readOnlyPill}>
                        <Text style={styles.readOnlyPillText}>{season}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {item.occasions.length > 0 && (
                <View style={styles.tagSection}>
                  <Text style={styles.tagHeading}>OCCASION</Text>
                  <View style={styles.tagRow}>
                    {item.occasions.map((occasion) => (
                      <View key={occasion} style={styles.readOnlyPill}>
                        <Text style={styles.readOnlyPillText}>{occasion}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {item.notes ? (
                <View style={styles.tagSection}>
                  <Text style={styles.tagHeading}>NOTES</Text>
                  <Text style={styles.notesText}>{item.notes}</Text>
                </View>
              ) : null}

              <Pressable
                onPress={handleDelete}
                style={({ pressed }) => [
                  styles.deleteButton,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name="trash-can-outline"
                  size={17}
                  color={colors.error}
                />
                <Text style={styles.deleteButtonText}>Remove from Closet</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.detailsCard}>
              {/* Photo Version Switcher (Studio Cutout vs Original) */}
              <View style={styles.photoModeBar}>
                <View style={styles.photoModeLeft}>
                  <MaterialCommunityIcons
                    name="auto-fix"
                    size={16}
                    color={colors.secondary}
                  />
                  <Text style={styles.photoModeLabel}>
                    {isGeneratingCutout ? 'Processing…' : 'Photo Background'}
                  </Text>
                </View>
                <View style={styles.photoModeToggleGroup}>
                  <Pressable
                    onPress={() => void handleSwitchPhotoMode(true)}
                    disabled={isGeneratingCutout}
                    style={({ pressed }) => [
                      styles.photoModePill,
                      useCutout && styles.photoModePillActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.photoModePillText,
                        useCutout && styles.photoModePillTextActive,
                      ]}
                    >
                      Clean Cutout
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void handleSwitchPhotoMode(false)}
                    disabled={isGeneratingCutout}
                    style={({ pressed }) => [
                      styles.photoModePill,
                      !useCutout && styles.photoModePillActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.photoModePillText,
                        !useCutout && styles.photoModePillTextActive,
                      ]}
                    >
                      Original
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.tagHeading}>PIECE NAME</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  style={styles.textInput}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.tagHeading}>CATEGORY</Text>
                <View style={styles.tagRow}>
                  {CLOTHING_CATEGORIES.map((cat) => (
                    <FilterChip
                      key={cat}
                      label={cat}
                      selected={category === cat}
                      onPress={() => {
                        setCategory(cat);
                        setCabinetSection(
                          defaultCabinetSectionForCategory(cat)
                        );
                      }}
                    />
                  ))}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.tagHeading}>CABINET PLACEMENT</Text>
                <View style={styles.tagRow}>
                  {placementOptions.length > 0
                    ? placementOptions.map((opt) => (
                        <FilterChip
                          key={opt.compartmentId}
                          label={opt.label}
                          selected={
                            compartmentId
                              ? compartmentId === opt.compartmentId
                              : cabinetSection === opt.cabinetSection
                          }
                          onPress={() => {
                            setCompartmentId(opt.compartmentId);
                            setCabinetSection(opt.cabinetSection);
                          }}
                        />
                      ))
                    : (
                        Object.keys(CABINET_SECTION_META) as CabinetSection[]
                      ).map((sec) => (
                        <FilterChip
                          key={sec}
                          label={CABINET_SECTION_META[sec].label}
                          selected={cabinetSection === sec}
                          onPress={() => {
                            setCompartmentId(undefined);
                            setCabinetSection(sec);
                          }}
                        />
                      ))}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.tagHeading}>PRIMARY COLOR</Text>
                <TextInput
                  value={primaryColor}
                  onChangeText={setPrimaryColor}
                  style={styles.textInput}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.tagHeading}>SEASON</Text>
                <View style={styles.tagRow}>
                  {SEASON_OPTIONS.map((season) => (
                    <FilterChip
                      key={season}
                      label={season}
                      selected={seasons.includes(season)}
                      onPress={() =>
                        toggleSelection(seasons, setSeasons, season)
                      }
                    />
                  ))}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.tagHeading}>OCCASION</Text>
                <View style={styles.tagRow}>
                  {OCCASION_OPTIONS.map((occasion) => (
                    <FilterChip
                      key={occasion}
                      label={occasion}
                      selected={occasions.includes(occasion)}
                      onPress={() =>
                        toggleSelection(occasions, setOccasions, occasion)
                      }
                    />
                  ))}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.tagHeading}>NOTES</Text>
                <TextInput
                  value={notes}
                  onChangeText={setNotes}
                  multiline
                  numberOfLines={3}
                  style={[styles.textInput, styles.textArea]}
                />
              </View>

              <View style={styles.editFooterRow}>
                <Pressable
                  onPress={() => setIsEditing(false)}
                  style={styles.cancelButton}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleSaveChanges()}
                  style={styles.saveButton}
                >
                  <Text style={styles.saveButtonText}>Save Changes</Text>
                </Pressable>
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Editorial In-App Delete Confirmation Modal */}
      <Modal
        visible={isDeleteModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsDeleteModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => {
            if (!isDeleting) setIsDeleteModalOpen(false);
          }}
        >
          <Pressable
            style={styles.modalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalIconCircle}>
              <MaterialCommunityIcons
                name="trash-can-outline"
                size={20}
                color={colors.secondary}
              />
            </View>
            <Text style={styles.modalTitle}>Remove from Closet?</Text>
            <Text style={styles.modalBody}>
              “{item.name}” will be permanently removed from your digital
              wardrobe.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setIsDeleteModalOpen(false)}
                disabled={isDeleting}
                style={({ pressed }) => [
                  styles.modalCancelBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void handleConfirmDelete()}
                disabled={isDeleting}
                style={({ pressed }) => [
                  styles.modalDeleteBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.modalDeleteText}>
                  {isDeleting ? 'Removing…' : 'Remove'}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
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
  iconButton: {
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
  headerSpacer: {
    width: 40,
  },
  editHeaderPill: {
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  editHeaderPillText: {
    ...typography.labelMd,
    color: colors.onPrimary,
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
  photoCard: {
    width: '100%',
    aspectRatio: 4 / 5,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    position: 'relative',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  favoriteFloating: {
    position: 'absolute',
    top: spacing.gutterMd,
    right: spacing.gutterMd,
    width: 42,
    height: 42,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailsCard: {
    padding: spacing.gutterLg,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    gap: spacing.gutterLg,
  },
  titleBlock: {
    gap: spacing.gutterXs,
  },
  itemTitle: {
    ...typography.headlineMd,
    color: colors.onSurface,
  },
  itemMeta: {
    ...typography.bodyMd,
    color: colors.secondary,
  },
  tagSection: {
    gap: spacing.gutterSm,
  },
  tagHeading: {
    ...typography.labelSm,
    color: colors.warmTaupe,
    letterSpacing: 1.1,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.gutterSm,
  },
  readOnlyPill: {
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  readOnlyPillText: {
    ...typography.labelMd,
    color: colors.onSurface,
  },
  notesText: {
    ...typography.bodyMd,
    color: colors.onSurfaceVariant,
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.gutterSm,
    paddingVertical: 12,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(185, 28, 28, 0.25)',
    backgroundColor: 'rgba(185, 28, 28, 0.05)',
    marginTop: spacing.gutterSm,
  },
  deleteButtonText: {
    ...typography.labelMd,
    color: colors.error,
  },
  fieldGroup: {
    gap: spacing.gutterSm,
  },
  photoModeBar: {
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: spacing.gutterSm + 2,
    borderRadius: radius.default,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.gutterSm,
  },
  photoModeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
    flexShrink: 1,
  },
  photoModeLabel: {
    ...typography.labelMd,
    color: colors.onSurface,
  },
  photoModeToggleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  photoModePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  photoModePillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  photoModePillText: {
    ...typography.labelMd,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  photoModePillTextActive: {
    color: colors.onPrimary,
  },
  textInput: {
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: radius.default,
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 10,
    ...typography.bodyMd,
    color: colors.onSurface,
  },
  textArea: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  editFooterRow: {
    flexDirection: 'row',
    gap: spacing.gutterSm,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
  },
  cancelButtonText: {
    ...typography.labelMd,
    color: colors.onSurfaceVariant,
  },
  saveButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
  },
  saveButtonText: {
    ...typography.labelMd,
    color: colors.onPrimary,
  },
  notFoundBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.gutterXl,
    gap: spacing.gutterSm,
  },
  notFoundTitle: {
    ...typography.headlineMd,
    color: colors.onSurface,
  },
  notFoundSub: {
    ...typography.bodyMd,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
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
    maxWidth: 340,
    backgroundColor: colors.surfaceContainer,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: spacing.gutterXl,
    alignItems: 'center',
    gap: spacing.gutterSm,
    shadowColor: '#1C1C1C',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 8,
  },
  modalIconCircle: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: colors.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.gutterXs,
  },
  modalTitle: {
    ...typography.headlineMd,
    fontSize: 20,
    lineHeight: 26,
    color: colors.onSurface,
    textAlign: 'center',
  },
  modalBody: {
    ...typography.bodyMd,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    marginBottom: spacing.gutterSm,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.gutterSm,
    width: '100%',
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    ...typography.labelMd,
    color: colors.onSurface,
  },
  modalDeleteBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radius.full,
    backgroundColor: colors.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDeleteText: {
    ...typography.labelMd,
    color: colors.onSecondary,
  },
  pressed: {
    opacity: 0.85,
  },
});
