import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AtelierCabinet, CabinetMode } from '@/components/AtelierCabinet';
import { fetchPublicSharedCloset } from '@/storage/shareService';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { PublicSharedItem, SharedClosetSnapshot } from '@/types/share';
import { ClothingItem } from '@/types/wardrobe';

function toReadOnlyClothingItem(item: PublicSharedItem): ClothingItem {
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    cabinetSection: item.cabinetSection,
    compartmentId: item.compartmentId,
    garmentType: item.category,
    primaryColor: item.primaryColor,
    seasons: item.seasons,
    occasions: item.occasions,
    imageUri: item.imageUri,
    notes: '',
    isFavorite: false,
    sortOrder: item.sortOrder,
    createdAt: '',
    updatedAt: '',
  };
}

export default function PublicSharedClosetScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const token = typeof params.token === 'string' ? params.token : '';

  const [snapshot, setSnapshot] = useState<SharedClosetSnapshot | null>(null);
  const [loadedToken, setLoadedToken] = useState<string | null>(null);
  const [cabinetMode, setCabinetMode] = useState<CabinetMode>('open');
  const [inspectedItem, setInspectedItem] = useState<ClothingItem | null>(null);

  const loading = loadedToken !== token;

  useEffect(() => {
    let cancelled = false;
    void fetchPublicSharedCloset(token).then((result) => {
      if (!cancelled) {
        setSnapshot(result);
        setLoadedToken(token);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const clothingItems = useMemo(
    () => (snapshot ? snapshot.items.map(toReadOnlyClothingItem) : []),
    [snapshot]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Minimal Closet Up Public Branding Header */}
      <View style={styles.header}>
        <View style={styles.headerInner}>
          <Pressable
            onPress={() => router.replace('/(tabs)')}
            style={styles.brandRow}
          >
            <Image
              source={require('../../../assets/icon.png')}
              style={styles.brandLogo}
              contentFit="cover"
            />
            <Text style={styles.brandTitle}>Closet Up</Text>
          </Pressable>

          <View style={styles.readOnlyPill}>
            <MaterialCommunityIcons
              name="eye-outline"
              size={12}
              color={colors.onSurfaceVariant}
            />
            <Text style={styles.readOnlyText}>Shared Wardrobe</Text>
          </View>
        </View>
      </View>

      {loading ? (
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.stateSub}>Opening digital wardrobe…</Text>
        </View>
      ) : !snapshot ? (
        <View style={styles.centeredState}>
          <View style={styles.unavailableIcon}>
            <MaterialCommunityIcons
              name="wardrobe-outline"
              size={28}
              color={colors.onSurfaceVariant}
            />
          </View>
          <Text style={styles.stateTitle}>Wardrobe Unavailable</Text>
          <Text style={styles.stateSub}>
            This wardrobe is private, disabled, or the share link has been
            revoked.
          </Text>
          <Pressable
            onPress={() => router.replace('/(tabs)')}
            style={({ pressed }) => [
              styles.homeCta,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.homeCtaText}>Explore Closet Up</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.pageContainer}>
            {/* Clean Showcase Masthead */}
            <View style={styles.ownerHeader}>
              <View style={styles.eyebrowRow}>
                <View style={styles.eyebrowRule} />
                <Text style={styles.eyebrowText}>DIGITAL WARDROBE</Text>
              </View>
              <Text style={styles.ownerTitle}>
                {snapshot.displayName
                  ? `${snapshot.displayName}’s Closet`
                  : 'Curated Closet'}
              </Text>
              <Text style={styles.ownerMeta}>
                {clothingItems.length}{' '}
                {clothingItems.length === 1 ? 'piece' : 'pieces'} · Slide rails,
                open sections, or tap any piece to inspect
              </Text>
            </View>

            {/* Interactive Read-Only Cabinet Centerpiece */}
            <AtelierCabinet
              design={snapshot.cabinetDesign}
              mode={cabinetMode}
              items={clothingItems}
              onChangeMode={setCabinetMode}
              onSelectItem={(item) => setInspectedItem(item)}
              showCrownDoorToggle
              readOnly
            />
          </View>
        </ScrollView>
      )}

      {/* Read-Only Item Inspection Modal */}
      <Modal
        visible={inspectedItem !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setInspectedItem(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setInspectedItem(null)}
          />
          {inspectedItem && (
            <View style={styles.detailCard}>
              <View style={styles.detailHeader}>
                <Text style={styles.detailCategory}>
                  {inspectedItem.category.toUpperCase()}
                </Text>
                <Pressable
                  onPress={() => setInspectedItem(null)}
                  accessibilityLabel="Close item details"
                  style={({ pressed }) => [
                    styles.detailCloseBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="close"
                    size={17}
                    color={colors.onSurface}
                  />
                </Pressable>
              </View>

              <View style={styles.detailImageBox}>
                <Image
                  source={{ uri: inspectedItem.imageUri }}
                  style={styles.detailImage}
                  contentFit="contain"
                />
              </View>

              <View style={styles.detailBody}>
                <Text style={styles.detailName}>{inspectedItem.name}</Text>

                <View style={styles.detailMetaRow}>
                  {inspectedItem.primaryColor ? (
                    <View style={styles.metaChip}>
                      <Text style={styles.metaChipText}>
                        {inspectedItem.primaryColor}
                      </Text>
                    </View>
                  ) : null}
                  {inspectedItem.seasons.map((season) => (
                    <View key={season} style={styles.metaChip}>
                      <Text style={styles.metaChipText}>{season}</Text>
                    </View>
                  ))}
                  {inspectedItem.occasions.map((occ) => (
                    <View key={occ} style={styles.metaChip}>
                      <Text style={styles.metaChipText}>{occ}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F7F5F0',
  },
  header: {
    borderBottomWidth: 1,
    borderBottomColor: '#E5DFD5',
    backgroundColor: '#FAF8F4',
    paddingHorizontal: spacing.pageMargin,
    paddingVertical: spacing.gutterMd,
  },
  headerInner: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  brandLogo: {
    width: 28,
    height: 28,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#E5DFD5',
  },
  brandTitle: {
    ...typography.headlineMd,
    fontSize: 20,
    color: colors.onSurface,
  },
  readOnlyPill: {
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
  readOnlyText: {
    ...typography.labelSm,
    fontSize: 10,
    color: colors.onSurfaceVariant,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.gutterLg,
    paddingBottom: spacing.section + 16,
  },
  pageContainer: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    gap: spacing.gutterLg,
  },
  ownerHeader: {
    gap: 4,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterSm,
  },
  eyebrowRule: {
    width: 18,
    height: 1,
    backgroundColor: colors.secondary,
  },
  eyebrowText: {
    ...typography.labelSm,
    fontSize: 10,
    letterSpacing: 1.4,
    color: colors.secondary,
  },
  ownerTitle: {
    ...typography.headlineLg,
    color: colors.onSurface,
  },
  ownerMeta: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
  },
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.gutterXl,
    gap: spacing.gutterSm,
  },
  unavailableIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stateTitle: {
    ...typography.headlineMd,
    color: colors.onSurface,
    textAlign: 'center',
  },
  stateSub: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
    maxWidth: 300,
  },
  homeCta: {
    marginTop: spacing.gutterSm,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  homeCtaText: {
    ...typography.labelMd,
    color: colors.onPrimary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(27, 28, 28, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.pageMargin,
  },
  detailCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radius.lg,
    backgroundColor: '#FAF8F4',
    borderWidth: 1,
    borderColor: '#E5DFD5',
    padding: spacing.gutterLg,
    gap: spacing.gutterMd,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailCategory: {
    ...typography.labelSm,
    letterSpacing: 1.2,
    color: colors.secondary,
  },
  detailCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailImageBox: {
    width: '100%',
    height: 260,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
    padding: spacing.gutterMd,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailImage: {
    width: '100%',
    height: '100%',
  },
  detailBody: {
    gap: spacing.gutterSm,
  },
  detailName: {
    ...typography.headlineMd,
    fontSize: 20,
    color: colors.onSurface,
  },
  detailMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
  },
  metaChipText: {
    ...typography.labelSm,
    fontSize: 11,
    color: colors.onSurfaceVariant,
  },
  pressed: {
    opacity: 0.85,
  },
});
