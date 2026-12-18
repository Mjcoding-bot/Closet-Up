import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useWardrobe } from '@/context/WardrobeContext';
import {
  exportWardrobeBackup,
  pickAndImportWardrobeBackup,
} from '@/storage/backup';
import { formatStorageBytes } from '@/storage/imageStorage';
import { colors, fontFamilies, radius, spacing, typography } from '@/theme/tokens';
import { SEASON_OPTIONS } from '@/types/wardrobe';
import { removeGarmentBackground } from '@/utils/backgroundRemoval';

const CANVAS_SURFACES = [
  'Warm Ivory',
  'Studio White',
  'Subtle Beige',
  'Oak Light',
] as const;

export default function ProfileSettingsScreen() {
  const {
    items,
    outfits,
    preferences,
    storageBytes,
    refresh,
    updateItem,
    updatePreferences,
  } = useWardrobe();
  const [editingProfile, setEditingProfile] = useState(false);
  const [nameDraft, setNameDraft] = useState(preferences.displayName);
  const [locationDraft, setLocationDraft] = useState(preferences.location);
  const [isStandardizing, setIsStandardizing] = useState(false);
  const [standardizedDone, setStandardizedDone] = useState(false);
  const [backupBusy, setBackupBusy] = useState<'export' | 'import' | null>(
    null
  );
  const [backupStatusMsg, setBackupStatusMsg] = useState<string | null>(null);

  const handleExportBackup = async () => {
    if (backupBusy) return;
    try {
      setBackupBusy('export');
      setBackupStatusMsg(null);
      const ok = await exportWardrobeBackup(items, outfits, preferences);
      setBackupStatusMsg(
        ok
          ? `Exported ${items.length} ${items.length === 1 ? 'piece' : 'pieces'} & ${outfits.length} ${outfits.length === 1 ? 'outfit' : 'outfits'}.`
          : 'Export is available in the web/PWA app.'
      );
    } catch {
      setBackupStatusMsg('Could not export your wardrobe backup.');
    } finally {
      setBackupBusy(null);
    }
  };

  const handleImportBackup = async () => {
    if (backupBusy) return;
    try {
      setBackupBusy('import');
      setBackupStatusMsg(null);
      const result = await pickAndImportWardrobeBackup();
      if (result.cancelled) return;
      await refresh();
      setBackupStatusMsg(
        `Imported ${result.importedItems} ${result.importedItems === 1 ? 'piece' : 'pieces'} & ${result.importedOutfits} ${result.importedOutfits === 1 ? 'outfit' : 'outfits'}.`
      );
    } catch (err) {
      setBackupStatusMsg(
        err instanceof Error
          ? err.message
          : 'Could not import that backup file.'
      );
    } finally {
      setBackupBusy(null);
    }
  };

  const handleStandardizeAll = async () => {
    if (isStandardizing || items.length === 0) return;
    try {
      setIsStandardizing(true);
      setStandardizedDone(false);
      for (const item of items) {
        const result = await removeGarmentBackground(item.imageUri, {
          fillBackgroundColor: preferences.uniformWhiteBackground
            ? '#FFFFFF'
            : undefined,
        });
        if (result.removed && result.uri !== item.imageUri) {
          await updateItem(item.id, { imageUri: result.uri });
        }
      }
      setStandardizedDone(true);
    } finally {
      setIsStandardizing(false);
    }
  };

  const initials = useMemo(() => {
    const parts = preferences.displayName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'CU';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [preferences.displayName]);

  const cycleSeason = () => {
    const currentIdx = SEASON_OPTIONS.indexOf(
      preferences.activeSeason as (typeof SEASON_OPTIONS)[number]
    );
    const next = SEASON_OPTIONS[(currentIdx + 1) % SEASON_OPTIONS.length];
    void updatePreferences({ activeSeason: next });
  };

  const cycleCanvasSurface = () => {
    const currentIdx = CANVAS_SURFACES.indexOf(
      preferences.defaultCanvasSurface as (typeof CANVAS_SURFACES)[number]
    );
    const next = CANVAS_SURFACES[(currentIdx + 1) % CANVAS_SURFACES.length];
    void updatePreferences({ defaultCanvasSurface: next });
  };

  const toggleGridDensity = () => {
    void updatePreferences({
      closetGridDensity: preferences.closetGridDensity === 3 ? 4 : 3,
    });
  };

  const handleSaveProfile = () => {
    void updatePreferences({
      displayName: nameDraft.trim() || preferences.displayName,
      location: locationDraft.trim() || preferences.location,
    });
    setEditingProfile(false);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Profile</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Identity Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>

          {editingProfile ? (
            <View style={styles.profileEditFields}>
              <TextInput
                value={nameDraft}
                onChangeText={setNameDraft}
                placeholder="Your name"
                placeholderTextColor={colors.warmTaupe}
                style={styles.inlineInput}
              />
              <TextInput
                value={locationDraft}
                onChangeText={setLocationDraft}
                placeholder="City or label"
                placeholderTextColor={colors.warmTaupe}
                style={styles.inlineInput}
              />
              <Pressable
                onPress={handleSaveProfile}
                style={styles.saveSmallPill}
              >
                <Text style={styles.saveSmallPillText}>Save</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.profileMeta}>
              <Text style={styles.profileName}>{preferences.displayName}</Text>
              <Text style={styles.profileSub}>
                {preferences.handle} · {preferences.location}
              </Text>
              <Text style={styles.profileStats}>
                {items.length} {items.length === 1 ? 'piece' : 'pieces'} ·{' '}
                {outfits.length}{' '}
                {outfits.length === 1 ? 'saved look' : 'saved looks'}
              </Text>
            </View>
          )}

          {!editingProfile && (
            <Pressable
              onPress={() => {
                setNameDraft(preferences.displayName);
                setLocationDraft(preferences.location);
                setEditingProfile(true);
              }}
              accessibilityLabel="Edit profile"
              style={styles.editIconBtn}
            >
              <MaterialCommunityIcons
                name="pencil-outline"
                size={16}
                color={colors.onSurfaceVariant}
              />
            </Pressable>
          )}
        </View>

        {/* LOCAL BACKUP — EXPORT & IMPORT WARDROBE */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>WARDROBE BACKUP</Text>
          <View style={styles.cloudCard}>
            <View style={styles.cloudSignedInWrap}>
              <View style={styles.cloudNoticeRow}>
                <MaterialCommunityIcons
                  name="folder-zip-outline"
                  size={18}
                  color={colors.onSurfaceVariant}
                />
                <View style={styles.settingCopy}>
                  <Text style={styles.settingTitle}>
                    Local Storage Backup
                  </Text>
                  <Text style={styles.settingSub}>
                    Export all clothes &amp; outfits to a JSON file, or import a
                    backup from another device.
                  </Text>
                </View>
              </View>

              <View style={styles.cloudBtnRow}>
                <Pressable
                  onPress={() => void handleExportBackup()}
                  disabled={backupBusy !== null}
                  style={({ pressed }) => [
                    styles.cloudPrimaryBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  {backupBusy === 'export' ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <Text style={styles.cloudPrimaryBtnText}>
                      Export Backup
                    </Text>
                  )}
                </Pressable>

                <Pressable
                  onPress={() => void handleImportBackup()}
                  disabled={backupBusy !== null}
                  style={({ pressed }) => [
                    styles.cloudOutlineBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  {backupBusy === 'import' ? (
                    <ActivityIndicator size="small" color={colors.onSurface} />
                  ) : (
                    <Text style={styles.cloudOutlineBtnText}>
                      Import Backup
                    </Text>
                  )}
                </Pressable>
              </View>

              {backupStatusMsg ? (
                <Text style={styles.cloudStatusText}>{backupStatusMsg}</Text>
              ) : null}
            </View>
          </View>
        </View>

        {/* WARDROBE PREFERENCES */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>WARDROBE PREFERENCES</Text>
          <View style={styles.groupCard}>
            <Pressable onPress={cycleSeason} style={styles.settingRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Active Season</Text>
                <Text style={styles.settingSub}>
                  Prioritize seasonal pieces first
                </Text>
              </View>
              <Text style={styles.settingValue}>{preferences.activeSeason}</Text>
            </Pressable>

            <View style={styles.divider} />

            <View style={styles.settingRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>
                  Uniform White Background
                </Text>
                <Text style={styles.settingSub}>
                  Place imported clothes on a pure white studio background
                </Text>
              </View>
              <Switch
                value={preferences.uniformWhiteBackground}
                onValueChange={(value) =>
                  void updatePreferences({ uniformWhiteBackground: value })
                }
                trackColor={{
                  false: colors.outlineVariant,
                  true: colors.primary,
                }}
                thumbColor={colors.surfaceContainer}
              />
            </View>

            <View style={styles.divider} />

            <Pressable
              onPress={() => void handleStandardizeAll()}
              disabled={isStandardizing || items.length === 0}
              style={styles.settingRow}
            >
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>
                  Align All Existing Photos
                </Text>
                <Text style={styles.settingSub}>
                  Center and match all closet items to the same studio frame
                </Text>
              </View>
              <Text style={styles.settingValue}>
                {isStandardizing
                  ? 'Aligning…'
                  : standardizedDone
                    ? 'Done'
                    : 'Run'}
              </Text>
            </Pressable>

            <View style={styles.divider} />

            <View style={styles.settingRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Auto Background Removal</Text>
                <Text style={styles.settingSub}>
                  Clean cutouts automatically on garment import
                </Text>
              </View>
              <Switch
                value={preferences.autoBackgroundRemoval}
                onValueChange={(value) =>
                  void updatePreferences({ autoBackgroundRemoval: value })
                }
                trackColor={{
                  false: colors.outlineVariant,
                  true: colors.primary,
                }}
                thumbColor={colors.surfaceContainer}
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.settingRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Auto Category & Color Tags</Text>
                <Text style={styles.settingSub}>
                  Automatically detect garment category and color
                </Text>
              </View>
              <Switch
                value={preferences.aiCategoryTags}
                onValueChange={(value) =>
                  void updatePreferences({ aiCategoryTags: value })
                }
                trackColor={{
                  false: colors.outlineVariant,
                  true: colors.primary,
                }}
                thumbColor={colors.surfaceContainer}
              />
            </View>
          </View>
        </View>

        {/* APP APPEARANCE */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>APP APPEARANCE</Text>
          <View style={styles.groupCard}>
            <View style={styles.settingRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Theme</Text>
              </View>
              <Text style={styles.settingValue}>Pure White Studio</Text>
            </View>

            <View style={styles.divider} />

            <Pressable onPress={cycleCanvasSurface} style={styles.settingRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Default Canvas Surface</Text>
              </View>
              <Text style={styles.settingValue}>
                {preferences.defaultCanvasSurface}
              </Text>
            </Pressable>

            <View style={styles.divider} />

            <Pressable onPress={toggleGridDensity} style={styles.settingRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Closet Grid Density</Text>
              </View>
              <Text style={styles.settingValue}>
                {preferences.closetGridDensity} Columns
              </Text>
            </Pressable>
          </View>
        </View>

        {/* STORAGE & DATA */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>STORAGE & DATA</Text>
          <View style={styles.groupCard}>
            <View style={styles.settingRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Local Photo Library</Text>
                <Text style={styles.settingSub}>
                  On-device wardrobe photography
                </Text>
              </View>
              <Text style={styles.monoValue}>
                {formatStorageBytes(storageBytes)}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.settingRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Storage Mode</Text>
                <Text style={styles.settingSub}>
                  Private local-first SQLite archive
                </Text>
              </View>
              <Text style={styles.settingValue}>On Device</Text>
            </View>
          </View>
        </View>

        {/* GENERAL */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>GENERAL</Text>
          <View style={styles.groupCard}>
            <View style={styles.settingRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>Outfit Reminders</Text>
              </View>
              <Switch
                value={preferences.outfitReminders}
                onValueChange={(value) =>
                  void updatePreferences({ outfitReminders: value })
                }
                trackColor={{
                  false: colors.outlineVariant,
                  true: colors.primary,
                }}
                thumbColor={colors.surfaceContainer}
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.settingRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>About Closet Up</Text>
              </View>
              <Text style={styles.monoValue}>v1.0.0</Text>
            </View>
          </View>
        </View>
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
    paddingHorizontal: spacing.pageMargin,
    paddingVertical: spacing.gutterMd,
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLow,
  },
  title: {
    ...typography.headlineMd,
    color: colors.onSurface,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.pageMargin,
    paddingTop: spacing.gutterLg,
    paddingBottom: spacing.section,
    gap: spacing.gutterXl,
  },
  profileCard: {
    padding: spacing.gutterLg,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterMd,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: radius.full,
    backgroundColor: colors.primaryContainer,
    borderWidth: 1.5,
    borderColor: colors.oakWood,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fontFamilies.displaySemiBold,
    fontSize: 18,
    color: colors.onSurface,
  },
  profileMeta: {
    flex: 1,
    gap: 2,
  },
  profileName: {
    ...typography.titleLg,
    color: colors.onSurface,
  },
  profileSub: {
    ...typography.bodySm,
    color: colors.warmTaupe,
  },
  profileStats: {
    ...typography.labelMd,
    color: colors.onSurfaceVariant,
    marginTop: 2,
  },
  editIconBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileEditFields: {
    flex: 1,
    gap: spacing.gutterSm,
  },
  inlineInput: {
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.gutterSm,
    paddingVertical: 6,
    ...typography.bodySm,
    color: colors.onSurface,
  },
  saveSmallPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  saveSmallPillText: {
    ...typography.labelSm,
    color: colors.onPrimary,
  },
  section: {
    gap: spacing.gutterSm,
  },
  sectionLabel: {
    ...typography.labelSm,
    color: colors.warmTaupe,
    letterSpacing: 1.2,
    paddingHorizontal: 2,
  },
  groupCard: {
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    overflow: 'hidden',
  },
  settingRow: {
    paddingHorizontal: spacing.gutterLg,
    paddingVertical: spacing.gutterMd,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.gutterMd,
  },
  settingCopy: {
    flex: 1,
    gap: 2,
  },
  settingTitle: {
    ...typography.titleMd,
    color: colors.onSurface,
  },
  settingSub: {
    ...typography.bodySm,
    color: colors.warmTaupe,
  },
  settingValue: {
    ...typography.labelMd,
    color: colors.secondary,
  },
  monoValue: {
    ...typography.monoSm,
    color: colors.onSurfaceVariant,
  },
  divider: {
    height: 1,
    backgroundColor: colors.outlineVariant,
    marginLeft: spacing.gutterLg,
  },
  cloudCard: {
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    padding: spacing.gutterLg,
  },
  cloudNoticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.gutterMd,
  },
  cloudSignedInWrap: {
    gap: spacing.gutterMd,
  },
  cloudAuthForm: {
    gap: spacing.gutterSm,
  },
  cloudModeRow: {
    flexDirection: 'row',
    gap: spacing.gutterSm,
    marginBottom: 2,
  },
  cloudModePill: {
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  cloudModePillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  cloudModeText: {
    ...typography.labelSm,
    color: colors.onSurfaceVariant,
  },
  cloudModeTextActive: {
    color: colors.onPrimary,
  },
  cloudInput: {
    backgroundColor: colors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    borderRadius: radius.default,
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 10,
    ...typography.bodyMd,
    color: colors.onSurface,
  },
  cloudBtnRow: {
    flexDirection: 'row',
    gap: spacing.gutterSm,
  },
  cloudPrimaryBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cloudPrimaryBtnText: {
    ...typography.labelMd,
    color: colors.onPrimary,
  },
  cloudOutlineBtn: {
    paddingHorizontal: spacing.gutterLg,
    paddingVertical: 11,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cloudOutlineBtnText: {
    ...typography.labelMd,
    color: colors.onSurface,
  },
  cloudStatusText: {
    ...typography.bodySm,
    color: colors.onSurfaceVariant,
  },
  pressed: {
    opacity: 0.85,
  },
});
