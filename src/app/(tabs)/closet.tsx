import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FilterChip } from '@/components/FilterChip';
import { useWardrobe } from '@/context/WardrobeContext';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { CLOTHING_CATEGORIES, ClothingCategory } from '@/types/wardrobe';

export default function MyClosetCatalogScreen() {
  const { width } = useWindowDimensions();
  const { items, outfits, isLoading, refresh } = useWardrobe();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    'All' | ClothingCategory
  >('All');

  const numColumns = width >= 820 ? 5 : width >= 540 ? 4 : 3;
  const gridGap = spacing.gutterSm + 2;
  const cardWidth = useMemo(() => {
    const available = Math.max(240, width - spacing.pageMargin * 2);
    return Math.floor((available - gridGap * (numColumns - 1)) / numColumns);
  }, [width, numColumns, gridGap]);

  // Count pieces per category for chip badges
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) {
      counts[item.category] = (counts[item.category] ?? 0) + 1;
    }
    return counts;
  }, [items]);

  // Real wardrobe catalog stats
  const catalogStats = useMemo(() => {
    const usageCount: Record<string, number> = {};
    for (const outfit of outfits) {
      for (const layer of outfit.layers) {
        usageCount[layer.itemId] = (usageCount[layer.itemId] ?? 0) + 1;
      }
    }

    let mostStyledName = '—';
    let highestUsage = 0;
    for (const item of items) {
      const count = usageCount[item.id] ?? 0;
      if (count > highestUsage) {
        highestUsage = count;
        mostStyledName = item.name;
      }
    }

    if (highestUsage === 0 && items.length > 0) {
      const fav = items.find((i) => i.isFavorite);
      mostStyledName = fav ? fav.name : items[0].name;
    }

    const styledIds = new Set(Object.keys(usageCount));
    const styledCount = items.filter((i) => styledIds.has(i.id)).length;
    const rotationPercent =
      items.length > 0 ? Math.round((styledCount / items.length) * 100) : 0;

    return {
      mostStyledLabel: highestUsage > 0 ? 'Most Styled' : 'Featured',
      mostStyledName,
      rotationPercent,
    };
  }, [items, outfits]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCategory =
        categoryFilter === 'All' || item.category === categoryFilter;
      if (!matchesCategory) return false;
      if (!q) return true;

      return (
        item.name.toLowerCase().includes(q) ||
        item.primaryColor.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q) ||
        item.seasons.some((s) => s.toLowerCase().includes(q)) ||
        item.occasions.some((o) => o.toLowerCase().includes(q))
      );
    });
  }, [items, categoryFilter, searchQuery]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Editorial Header */}
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>My Closet</Text>
          <Text style={styles.subtitle}>
            Catalog · {items.length} {items.length === 1 ? 'piece' : 'pieces'}
          </Text>
        </View>

        <Pressable
          onPress={() => router.push('/add-item')}
          style={({ pressed }) => [
            styles.primaryPill,
            pressed && styles.pressed,
          ]}
        >
          <MaterialCommunityIcons
            name="plus"
            size={16}
            color={colors.onPrimary}
          />
          <Text style={styles.primaryPillText}>Add Piece</Text>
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
        {/* Search Bar */}
        <View style={styles.searchBar}>
          <MaterialCommunityIcons
            name="magnify"
            size={18}
            color={colors.warmTaupe}
          />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search pieces, fabrics, or colors..."
            placeholderTextColor={colors.warmTaupe}
            style={styles.searchInput}
          />
          {searchQuery.length > 0 && (
            <Pressable
              onPress={() => setSearchQuery('')}
              accessibilityLabel="Clear search"
              hitSlop={8}
            >
              <MaterialCommunityIcons
                name="close-circle"
                size={16}
                color={colors.warmTaupe}
              />
            </Pressable>
          )}
        </View>

        {/* Category Filter Chips with Live Counts */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          <FilterChip
            label={`All (${items.length})`}
            selected={categoryFilter === 'All'}
            onPress={() => setCategoryFilter('All')}
          />
          {CLOTHING_CATEGORIES.map((category) => {
            const count = categoryCounts[category] ?? 0;
            return (
              <FilterChip
                key={category}
                label={count > 0 ? `${category} (${count})` : category}
                selected={categoryFilter === category}
                onPress={() => setCategoryFilter(category)}
              />
            );
          })}
        </ScrollView>

        {/* Compact 3-Column Wardrobe Stats & Cabinet Shortcut Bar */}
        <View style={styles.statsCard}>
          <View style={styles.statCell}>
            <Text style={styles.statLabel}>{catalogStats.mostStyledLabel}</Text>
            <Text style={styles.statValue} numberOfLines={1}>
              {catalogStats.mostStyledName}
            </Text>
          </View>

          <View style={styles.statDivider} />

          <View style={styles.statCell}>
            <Text style={styles.statLabel}>Rotation</Text>
            <Text style={styles.statValue}>{catalogStats.rotationPercent}%</Text>
          </View>

          <View style={styles.statDivider} />

          <Pressable
            onPress={() => router.push('/(tabs)')}
            style={({ pressed }) => [
              styles.statCell,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.statLabel}>Cabinet</Text>
            <Text style={styles.statLink}>Home</Text>
          </Pressable>
        </View>

        {/* Catalog Grid Header */}
        <View style={styles.gridHeader}>
          <Text style={styles.gridCountLabel}>
            Showing {filteredItems.length}{' '}
            {filteredItems.length === 1 ? 'piece' : 'pieces'}
          </Text>
          <Pressable onPress={() => router.push('/outfit-builder')}>
            <Text style={styles.buildOutfitLink}>Build Outfit</Text>
          </Pressable>
        </View>

        {/* Large 3-Column Catalog Grid */}
        {filteredItems.length > 0 ? (
          <View style={styles.grid}>
            {filteredItems.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => router.push(`/item/${item.id}`)}
                style={({ pressed }) => [
                  styles.catalogCard,
                  { width: cardWidth },
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.catalogImageFrame}>
                  <Image
                    source={{ uri: item.imageUri }}
                    style={styles.catalogImage}
                    contentFit="cover"
                    transition={180}
                  />
                  {item.isFavorite && (
                    <View style={styles.favoriteBadge}>
                      <MaterialCommunityIcons
                        name="heart"
                        size={12}
                        color={colors.secondary}
                      />
                    </View>
                  )}
                </View>
                <Text style={styles.catalogName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.catalogMeta} numberOfLines={1}>
                  {item.primaryColor || item.category}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <View style={styles.emptyCatalog}>
            <Text style={styles.emptyCatalogTitle}>
              {items.length === 0
                ? 'Your catalog is empty'
                : 'No matching pieces found'}
            </Text>
            <Text style={styles.emptyCatalogSub}>
              {items.length === 0
                ? 'Add photos from your camera or gallery to build your digital wardrobe.'
                : 'Try another search term or switch back to All categories.'}
            </Text>
            <Pressable
              onPress={() =>
                items.length === 0
                  ? router.push('/add-item')
                  : (setSearchQuery(''), setCategoryFilter('All'))
              }
              style={({ pressed }) => [
                styles.primaryPill,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name={items.length === 0 ? 'plus' : 'filter-off-outline'}
                size={16}
                color={colors.onPrimary}
              />
              <Text style={styles.primaryPillText}>
                {items.length === 0 ? 'Add Clothing' : 'Reset Filters'}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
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
  primaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.gutterMd + 2,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  primaryPillText: {
    ...typography.labelMd,
    color: colors.onPrimary,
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
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
    paddingHorizontal: spacing.gutterMd + 2,
    paddingVertical: 10,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  searchInput: {
    flex: 1,
    ...typography.bodyMd,
    color: colors.onSurface,
    padding: 0,
  },
  chipRow: {
    gap: spacing.gutterSm,
    paddingRight: spacing.gutterMd,
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.gutterSm + 4,
    paddingHorizontal: spacing.gutterSm,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 2,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.outlineVariant,
  },
  statLabel: {
    ...typography.bodySm,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  statValue: {
    ...typography.titleMd,
    color: colors.onSurface,
  },
  statLink: {
    ...typography.titleMd,
    color: colors.secondary,
  },
  gridHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.gutterXs,
  },
  gridCountLabel: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
  },
  buildOutfitLink: {
    ...typography.labelMd,
    color: colors.secondary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.gutterSm + 2,
  },
  catalogCard: {
    gap: 5,
    marginBottom: spacing.gutterSm,
  },
  catalogImageFrame: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: radius.default,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: 4,
    position: 'relative',
  },
  catalogImage: {
    width: '100%',
    height: '100%',
    borderRadius: 5,
  },
  favoriteBadge: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 22,
    height: 22,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catalogName: {
    ...typography.labelMd,
    color: colors.onSurface,
  },
  catalogMeta: {
    ...typography.bodySm,
    fontSize: 11,
    color: colors.warmTaupe,
    marginTop: -2,
  },
  emptyCatalog: {
    padding: spacing.gutterXl,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  emptyCatalogTitle: {
    ...typography.titleLg,
    color: colors.onSurface,
  },
  emptyCatalogSub: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    marginBottom: spacing.gutterXs,
  },
  pressed: {
    opacity: 0.85,
  },
});
