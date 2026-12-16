import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FilterChip } from '@/components/FilterChip';
import { OutfitCanvasPreview } from '@/components/OutfitCanvasPreview';
import { useWardrobe } from '@/context/WardrobeContext';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import {
  ClothingItem,
  Outfit,
  OUTFIT_OCCASIONS,
  OutfitOccasion,
} from '@/types/wardrobe';

type OutfitFilter = 'All' | 'Favorites' | OutfitOccasion;

export default function SavedOutfitsScreen() {
  const {
    items,
    outfits,
    isLoading,
    refresh,
    toggleOutfitFavorite,
    logOutfitWear,
    removeOutfit,
  } = useWardrobe();

  const [filter, setFilter] = useState<OutfitFilter>('All');
  const [outfitToDelete, setOutfitToDelete] = useState<Outfit | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (!outfitToDelete || isDeleting) return;
    try {
      setIsDeleting(true);
      await removeOutfit(outfitToDelete.id);
      setOutfitToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const itemsById = useMemo(() => {
    const map: Record<string, ClothingItem> = {};
    for (const item of items) {
      map[item.id] = item;
    }
    return map;
  }, [items]);

  const filteredOutfits = useMemo(() => {
    const list = outfits.filter((outfit) => {
      if (filter === 'All') return true;
      if (filter === 'Favorites') return outfit.isFavorite;
      return outfit.occasion === filter;
    });

    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [outfits, filter]);

  const openNewLook = () => {
    router.push('/outfit-builder');
  };

  const openEditLook = (outfitId: string) => {
    router.push({
      pathname: '/outfit-builder',
      params: { outfitId },
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Editorial Header */}
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Saved Outfits</Text>
          <Text style={styles.subtitle}>
            {outfits.length} {outfits.length === 1 ? 'curated look' : 'curated looks'}
          </Text>
        </View>

        <Pressable
          onPress={openNewLook}
          style={({ pressed }) => [
            styles.newLookPill,
            pressed && styles.pressed,
          ]}
        >
          <MaterialCommunityIcons
            name="plus"
            size={16}
            color={colors.onPrimary}
          />
          <Text style={styles.newLookPillText}>New Look</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={() => void refresh()}
            tintColor={colors.secondary}
          />
        }
      >
        {/* Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterChipsRow}
        >
          <FilterChip
            label="All"
            selected={filter === 'All'}
            onPress={() => setFilter('All')}
          />
          <FilterChip
            label="Favorites"
            selected={filter === 'Favorites'}
            onPress={() => setFilter('Favorites')}
          />
          {OUTFIT_OCCASIONS.map((occ) => (
            <FilterChip
              key={occ}
              label={occ}
              selected={filter === occ}
              onPress={() => setFilter(occ)}
            />
          ))}
        </ScrollView>

        {/* Empty State */}
        {filteredOutfits.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <MaterialCommunityIcons
                name="layers-triple-outline"
                size={26}
                color={colors.secondary}
              />
            </View>
            <Text style={styles.emptyTitle}>
              {outfits.length === 0
                ? 'Compose Your First Look'
                : 'No outfits match this filter'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {outfits.length === 0
                ? items.length > 0
                  ? `You have ${items.length} ${
                      items.length === 1 ? 'piece' : 'pieces'
                    } ready in your closet. Arrange them on the Outfit Builder canvas.`
                  : 'Add a few clothes to My Closet, then arrange them together on the Outfit Builder canvas.'
                : 'Try switching back to All or create a new outfit for this occasion.'}
            </Text>
            <View style={styles.emptyActions}>
              <Pressable
                onPress={openNewLook}
                style={({ pressed }) => [
                  styles.newLookPill,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name="layers-plus"
                  size={16}
                  color={colors.onPrimary}
                />
                <Text style={styles.newLookPillText}>Create an Outfit</Text>
              </Pressable>

              {items.length === 0 && (
                <Pressable
                  onPress={() => router.push('/add-item')}
                  style={({ pressed }) => [
                    styles.outlinePill,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.outlinePillText}>Add Clothing</Text>
                </Pressable>
              )}
            </View>
          </View>
        ) : (
          <View style={styles.outfitsList}>
            {filteredOutfits.map((outfit) => (
              <FeaturedOutfitCard
                key={outfit.id}
                outfit={outfit}
                itemsById={itemsById}
                onToggleFavorite={() => void toggleOutfitFavorite(outfit.id)}
                onLogWear={() => void logOutfitWear(outfit.id)}
                onEdit={() => openEditLook(outfit.id)}
                onDelete={() => setOutfitToDelete(outfit)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Editorial Delete Outfit Confirmation Modal */}
      <Modal
        visible={outfitToDelete !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isDeleting) setOutfitToDelete(null);
        }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => {
            if (!isDeleting) setOutfitToDelete(null);
          }}
        >
          <Pressable
            style={styles.modalCard}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalIconCircle}>
              <MaterialCommunityIcons
                name="trash-can-outline"
                size={22}
                color={colors.secondary}
              />
            </View>
            <Text style={styles.modalTitle}>Delete Outfit?</Text>
            <Text style={styles.modalBody}>
              Remove &ldquo;{outfitToDelete?.name}&rdquo; from your saved
              outfits? Your clothing pieces will remain in My Closet.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setOutfitToDelete(null)}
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
                  {isDeleting ? 'Deleting…' : 'Delete'}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function FeaturedOutfitCard({
  outfit,
  itemsById,
  onToggleFavorite,
  onLogWear,
  onEdit,
  onDelete,
}: {
  outfit: Outfit;
  itemsById: Record<string, ClothingItem>;
  onToggleFavorite: () => void;
  onLogWear: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const pieceItems = outfit.layers
    .map((l) => itemsById[l.itemId])
    .filter((item): item is ClothingItem => Boolean(item));

  return (
    <View style={styles.featuredCard}>
      {/* Top Meta Row */}
      <View style={styles.featuredTopRow}>
        <View style={styles.featuredMetaLeft}>
          <View style={styles.crimsonAccentBar} />
          <Text style={styles.featuredMetaText}>
            {outfit.occasion.toUpperCase()} · {outfit.layers.length}{' '}
            {outfit.layers.length === 1 ? 'PIECE' : 'PIECES'}
          </Text>
        </View>

        <View style={styles.cardActionIcons}>
          <Pressable
            onPress={onDelete}
            accessibilityLabel={`Delete ${outfit.name}`}
            style={({ pressed }) => [
              styles.heartCircle,
              pressed && styles.pressed,
            ]}
          >
            <MaterialCommunityIcons
              name="trash-can-outline"
              size={16}
              color={colors.onSurfaceVariant}
            />
          </Pressable>

          <Pressable
            onPress={onToggleFavorite}
            accessibilityLabel="Toggle outfit favorite"
            style={({ pressed }) => [
              styles.heartCircle,
              pressed && styles.pressed,
            ]}
          >
            <MaterialCommunityIcons
              name={outfit.isFavorite ? 'heart' : 'heart-outline'}
              size={17}
              color={
                outfit.isFavorite ? colors.secondary : colors.onSurfaceVariant
              }
            />
          </Pressable>
        </View>
      </View>

      {/* Main Split Row: Flat-Lay Preview + Details */}
      <View style={styles.featuredSplit}>
        <Pressable onPress={onEdit} style={styles.featuredPreviewCol}>
          <OutfitCanvasPreview
            layers={outfit.layers}
            itemsById={itemsById}
            backgroundColor={outfit.canvasBackground}
            aspectRatio={4 / 5}
          />
        </Pressable>

        <View style={styles.featuredInfoCol}>
          <View style={styles.featuredTextBlock}>
            <Text style={styles.featuredTitle} numberOfLines={2}>
              {outfit.name}
            </Text>
            {outfit.description ? (
              <Text style={styles.featuredDesc} numberOfLines={3}>
                {outfit.description}
              </Text>
            ) : (
              <Text style={styles.featuredDesc} numberOfLines={2}>
                {pieceItems.map((p) => p.name).slice(0, 3).join(' · ') ||
                  'Custom flat-lay composition.'}
              </Text>
            )}
          </View>

          {pieceItems.length > 0 && (
            <View style={styles.miniPiecesRow}>
              {pieceItems.slice(0, 4).map((piece) => (
                <View key={piece.id} style={styles.miniPieceFrame}>
                  <Image
                    source={{ uri: piece.imageUri }}
                    style={styles.miniPieceImg}
                    contentFit="cover"
                  />
                </View>
              ))}
            </View>
          )}

          <View style={styles.featuredFooter}>
            <Pressable
              onPress={onLogWear}
              accessibilityLabel="Increment worn count"
              style={({ pressed }) => [
                styles.wornButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.wornText}>Worn {outfit.wornCount}×</Text>
            </Pressable>

            <Pressable
              onPress={onEdit}
              style={({ pressed }) => [
                styles.editLink,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.editLinkText}>Edit</Text>
              <MaterialCommunityIcons
                name="arrow-right"
                size={14}
                color={colors.onSurface}
              />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    width: '100%',
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.gutterMd,
    paddingBottom: spacing.gutterMd,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLow,
  },
  headerText: {
    flex: 1,
    paddingRight: spacing.gutterSm,
  },
  title: {
    ...typography.headlineLg,
    fontSize: 24,
    lineHeight: 30,
    color: colors.onSurface,
  },
  subtitle: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
  },
  newLookPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.gutterMd + 2,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  newLookPillText: {
    ...typography.labelMd,
    color: colors.onPrimary,
  },
  outlinePill: {
    paddingHorizontal: spacing.gutterMd + 2,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  outlinePillText: {
    ...typography.labelMd,
    color: colors.onSurface,
  },
  scroll: {
    flex: 1,
  },
  content: {
    width: '100%',
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.gutterMd,
    paddingBottom: spacing.section,
    gap: spacing.gutterMd,
  },
  filterChipsRow: {
    gap: 6,
    paddingRight: spacing.gutterSm,
  },
  featuredCard: {
    padding: spacing.gutterMd + 2,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    gap: spacing.gutterMd,
  },
  featuredTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  featuredMetaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  crimsonAccentBar: {
    width: 3,
    height: 14,
    borderRadius: 2,
    backgroundColor: colors.secondary,
  },
  featuredMetaText: {
    ...typography.labelSm,
    color: colors.secondary,
    letterSpacing: 1.0,
  },
  heartCircle: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featuredSplit: {
    flexDirection: 'row',
    gap: spacing.gutterMd,
  },
  featuredPreviewCol: {
    width: '44%',
    maxWidth: 230,
  },
  featuredInfoCol: {
    flex: 1,
    justifyContent: 'space-between',
    gap: spacing.gutterSm,
  },
  featuredTextBlock: {
    gap: 4,
  },
  featuredTitle: {
    ...typography.headlineMd,
    fontSize: 19,
    lineHeight: 24,
    color: colors.onSurface,
  },
  featuredDesc: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
  },
  miniPiecesRow: {
    flexDirection: 'row',
    gap: 6,
  },
  miniPieceFrame: {
    width: 30,
    height: 34,
    borderRadius: 5,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  miniPieceImg: {
    width: '100%',
    height: '100%',
  },
  featuredFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.gutterXs,
    borderTopWidth: 1,
    borderTopColor: colors.outlineVariant,
  },
  wornButton: {
    paddingVertical: 2,
  },
  wornText: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
  },
  editLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  editLinkText: {
    ...typography.labelMd,
    color: colors.onSurface,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.gutterMd,
  },
  compactCard: {
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    overflow: 'hidden',
    padding: spacing.gutterSm,
    gap: spacing.gutterSm,
  },
  compactBody: {
    gap: 5,
    paddingHorizontal: 2,
  },
  compactBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  occasionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  occasionBadgeNavy: {
    backgroundColor: colors.success,
  },
  occasionBadgeBlush: {
    backgroundColor: colors.secondaryContainer,
  },
  occasionBadgeNeutral: {
    backgroundColor: colors.primaryContainer,
  },
  occasionBadgeText: {
    ...typography.labelSm,
    fontSize: 9,
    letterSpacing: 0.7,
  },
  occasionBadgeTextLight: {
    color: colors.onSuccess,
  },
  occasionBadgeTextCrimson: {
    color: colors.secondary,
  },
  occasionBadgeTextDark: {
    color: colors.onSurface,
  },
  compactTitle: {
    ...typography.titleLg,
    fontSize: 15,
    lineHeight: 20,
    color: colors.onSurface,
  },
  compactFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  compactMeta: {
    ...typography.bodySm,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  emptyCard: {
    padding: spacing.gutterXl,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    gap: spacing.gutterSm,
    marginTop: spacing.gutterSm,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    backgroundColor: colors.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.gutterXs,
  },
  emptyTitle: {
    ...typography.headlineMd,
    fontSize: 20,
    color: colors.onSurface,
    textAlign: 'center',
  },
  emptySubtitle: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    maxWidth: 280,
    marginBottom: spacing.gutterSm,
  },
  emptyActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  pressed: {
    opacity: 0.85,
  },
  outfitsList: {
    gap: spacing.gutterLg,
  },
  cardActionIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  compactCardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
    gap: spacing.gutterMd,
  },
  modalIconCircle: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.secondaryContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    ...typography.headlineMd,
    fontSize: 20,
    color: colors.onSurface,
  },
  modalBody: {
    ...typography.bodyMd,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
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
  modalDeleteBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radius.full,
    backgroundColor: colors.secondary,
    alignItems: 'center',
  },
  modalDeleteText: {
    ...typography.labelMd,
    color: colors.onSecondary,
  },
});
