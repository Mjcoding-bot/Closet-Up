import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AtelierCabinet, CabinetMode } from '@/components/AtelierCabinet';
import { ShareClosetModal } from '@/components/ShareClosetModal';
import { useWardrobe } from '@/context/WardrobeContext';
import {
  buildPublicSnapshot,
  publishSharedCloset,
} from '@/storage/shareService';
import {
  colors,
  fontFamilies,
  radius,
  spacing,
  typography,
} from '@/theme/tokens';
import { DEFAULT_CABINET_DESIGN } from '@/types/cabinetStudio';

export default function HomeDashboardScreen() {
  const {
    items,
    preferences,
    isLoading,
    refresh,
    reorderItemsByIds,
    moveItemToCompartment,
  } = useWardrobe();
  const [cabinetMode, setCabinetMode] = useState<CabinetMode>('open');
  const [isDraggingCard, setIsDraggingCard] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  // Keep active public share link synced with latest saved cabinet & clothes
  useEffect(() => {
    const share = preferences.shareCloset;
    if (!share?.enabled || !share.token || !share.ownerKey) return;

    const timer = setTimeout(() => {
      void buildPublicSnapshot({
        cabinetDesign: preferences.cabinetDesign,
        items,
        displayName: preferences.displayName,
        includeDisplayName: share.includeDisplayName,
      }).then((snapshot) =>
        publishSharedCloset(share.token, share.ownerKey, snapshot)
      );
    }, 600);

    return () => clearTimeout(timer);
  }, [
    items,
    preferences.cabinetDesign,
    preferences.displayName,
    preferences.shareCloset,
  ]);

  const recentItems = useMemo(
    () =>
      [...items]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 4),
    [items]
  );

  const initials = useMemo(() => {
    const parts = preferences.displayName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'CU';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [preferences.displayName]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Minimal Editorial Masthead */}
      <View style={styles.masthead}>
        <View style={styles.brandRow}>
          <Image
            source={require('../../../assets/icon.png')}
            style={styles.brandLogo}
            contentFit="cover"
          />
          <Text style={styles.brandTitle}>Closet Up</Text>
          <View style={styles.editBadge}>
            <Text style={styles.editBadgeText}>Edit</Text>
          </View>
        </View>

        <View style={styles.mastheadRight}>
          <Pressable
            onPress={() => setIsShareModalOpen(true)}
            accessibilityLabel="Share Closet"
            style={({ pressed }) => [
              styles.sharePillBtn,
              preferences.shareCloset?.enabled && styles.sharePillBtnActive,
              pressed && styles.pressed,
            ]}
          >
            <MaterialCommunityIcons
              name="share-variant-outline"
              size={14}
              color={
                preferences.shareCloset?.enabled
                  ? colors.onPrimary
                  : colors.onSurface
              }
            />
            <Text
              style={[
                styles.sharePillText,
                preferences.shareCloset?.enabled && styles.sharePillTextActive,
              ]}
            >
              Share Closet
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push('/(tabs)/profile')}
            accessibilityLabel="Profile and settings"
            style={({ pressed }) => [
              styles.avatarButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.avatarInitials}>{initials}</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        scrollEnabled={!isDraggingCard}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isLoading}
            onRefresh={() => void refresh()}
            tintColor={colors.secondary}
          />
        }
      >
        {/* Editorial Welcome */}
        <View style={styles.welcomeSection}>
          <View style={styles.eyebrowRow}>
            <View style={styles.eyebrowRule} />
            <Text style={styles.eyebrowText}>PERSONAL STYLE JOURNAL</Text>
          </View>
          <Text style={styles.heroHeading}>
            Your wardrobe,{' '}
            <Text style={styles.heroHeadingItalic}>your style.</Text>
          </Text>
          <Text style={styles.heroSubtitle}>
            Discover new ways to wear what you own.
          </Text>
        </View>

        {/* Physical Digital Wardrobe Cabinet (Shared with Cabinet Studio) */}
        <AtelierCabinet
          design={preferences.cabinetDesign ?? DEFAULT_CABINET_DESIGN}
          mode={cabinetMode}
          activeFilter="all"
          items={items}
          onChangeMode={setCabinetMode}
          onSelectItem={(item) => router.push(`/item/${item.id}`)}
          onAddPress={(defaultCategory) =>
            router.push({
              pathname: '/add-item',
              params: defaultCategory ? { category: defaultCategory } : undefined,
            })
          }
          onReorderItems={(orderedIds) => void reorderItemsByIds(orderedIds)}
          onMoveItemToCompartment={(itemId, compartmentId) =>
            void moveItemToCompartment(itemId, compartmentId)
          }
          onDragStateChange={setIsDraggingCard}
          onOpenStudio={() => router.push('/cabinet-studio')}
          showCrownDoorToggle
        />

        {/* Recently Added */}
        <View style={styles.recentCard}>
          <View style={styles.recentHeader}>
            <View style={styles.recentTitleRow}>
              <View style={styles.recentDot} />
              <Text style={styles.recentHeading}>RECENTLY ADDED</Text>
            </View>
            <Pressable onPress={() => router.push('/(tabs)/closet')}>
              <Text style={styles.viewAllText}>View all</Text>
            </Pressable>
          </View>

          {recentItems.length > 0 ? (
            <View style={styles.recentGrid}>
              {recentItems.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => router.push(`/item/${item.id}`)}
                  style={({ pressed }) => [
                    styles.recentSlot,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.recentImageFrame}>
                    <Image
                      source={{ uri: item.imageUri }}
                      style={styles.recentImage}
                      contentFit="cover"
                      transition={180}
                    />
                  </View>
                  <Text style={styles.recentName} numberOfLines={2}>
                    {item.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Pressable
              onPress={() => router.push('/add-item')}
              style={({ pressed }) => [
                styles.emptyRecentBox,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name="plus-circle-outline"
                size={20}
                color={colors.secondary}
              />
              <Text style={styles.emptyRecentText}>
                Add your first clothing item from camera or gallery
              </Text>
            </Pressable>
          )}
        </View>
      </ScrollView>

      <ShareClosetModal
        visible={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  masthead: {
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
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  brandLogo: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  brandTitle: {
    ...typography.headlineMd,
    color: colors.onSurface,
  },
  editBadge: {
    paddingHorizontal: spacing.gutterSm,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: colors.primaryContainer,
  },
  editBadgeText: {
    ...typography.labelSm,
    fontSize: 11,
    letterSpacing: 0.3,
    color: colors.onPrimaryContainer,
  },
  avatarButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.secondaryContainer,
    borderWidth: 2,
    borderColor: colors.oakWood,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mastheadRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  sharePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  sharePillBtnActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  sharePillText: {
    ...typography.labelSm,
    fontSize: 11,
    color: colors.onSurface,
  },
  sharePillTextActive: {
    color: colors.onPrimary,
  },
  avatarInitials: {
    ...typography.labelMd,
    fontSize: 12,
    color: colors.onSurface,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    width: '100%',
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.gutterLg,
    paddingBottom: spacing.section,
    gap: spacing.gutterXl,
  },
  welcomeSection: {
    gap: spacing.gutterXs,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  eyebrowRule: {
    width: 20,
    height: 1,
    backgroundColor: colors.secondary,
  },
  eyebrowText: {
    ...typography.labelSm,
    color: colors.secondary,
    letterSpacing: 1.4,
  },
  heroHeading: {
    ...typography.displayLgMobile,
    color: colors.onSurface,
  },
  heroHeadingItalic: {
    fontFamily: fontFamilies.displayItalic,
    color: colors.secondary,
  },
  heroSubtitle: {
    ...typography.bodyMd,
    color: colors.onSurfaceVariant,
  },
  recentCard: {
    padding: spacing.gutterMd,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    gap: spacing.gutterMd,
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recentTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  recentDot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
    backgroundColor: colors.secondary,
  },
  recentHeading: {
    ...typography.labelMd,
    color: colors.onSurface,
    letterSpacing: 1.2,
  },
  viewAllText: {
    ...typography.labelMd,
    color: colors.secondary,
  },
  recentGrid: {
    flexDirection: 'row',
    gap: spacing.gutterSm,
  },
  recentSlot: {
    flex: 1,
    maxWidth: 140,
    gap: spacing.gutterXs,
  },
  recentImageFrame: {
    width: '100%',
    aspectRatio: 3 / 4,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  recentImage: {
    width: '100%',
    height: '100%',
  },
  recentName: {
    ...typography.bodySm,
    fontSize: 11,
    lineHeight: 15,
    color: colors.onSurface,
  },
  emptyRecentBox: {
    paddingVertical: spacing.gutterLg,
    paddingHorizontal: spacing.gutterMd,
    borderRadius: radius.default,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.oakWood,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.gutterSm,
  },
  emptyRecentText: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
  },
  pressed: {
    opacity: 0.85,
  },
});
