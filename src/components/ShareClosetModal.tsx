import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useWardrobe } from '@/context/WardrobeContext';
import {
  buildPublicSnapshot,
  buildShareUrl,
  generateSecureToken,
  publishSharedCloset,
  revokeSharedCloset,
} from '@/storage/shareService';
import { colors, radius, spacing, typography } from '@/theme/tokens';
import { ShareClosetState } from '@/types/share';

interface ShareClosetModalProps {
  visible: boolean;
  onClose: () => void;
}

export function ShareClosetModal({ visible, onClose }: ShareClosetModalProps) {
  const { items, preferences, updatePreferences } = useWardrobe();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const shareState = preferences.shareCloset;
  const isEnabled = Boolean(shareState?.enabled && shareState?.token);
  const includeDisplayName = shareState?.includeDisplayName ?? true;
  const shareUrl = isEnabled && shareState ? buildShareUrl(shareState.token) : '';

  const publishWithState = async (
    nextState: ShareClosetState,
    customNotice?: string
  ) => {
    setBusy(true);
    setStatusMessage(null);
    try {
      const snapshot = await buildPublicSnapshot({
        cabinetDesign: preferences.cabinetDesign,
        items,
        displayName: preferences.displayName,
        includeDisplayName: nextState.includeDisplayName,
      });
      const result = await publishSharedCloset(
        nextState.token,
        nextState.ownerKey,
        snapshot
      );
      if (!result.ok) {
        setStatusMessage(result.error ?? 'Could not enable sharing right now.');
        return;
      }
      await updatePreferences({
        shareCloset: {
          ...nextState,
          lastSyncedAt: snapshot.updatedAt,
        },
      });
      if (customNotice) {
        setStatusMessage(customNotice);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSharing = async (enable: boolean) => {
    if (busy) return;
    setCopied(false);

    if (enable) {
      const token = shareState?.token || generateSecureToken(18);
      const ownerKey = shareState?.ownerKey || generateSecureToken(24);
      await publishWithState(
        {
          enabled: true,
          token,
          ownerKey,
          includeDisplayName,
        },
        'Your digital wardrobe is now shareable.'
      );
      return;
    }

    // Disable sharing & immediately revoke public access
    setBusy(true);
    setStatusMessage(null);
    try {
      if (shareState?.token && shareState?.ownerKey) {
        await revokeSharedCloset(shareState.token, shareState.ownerKey);
      }
      await updatePreferences({
        shareCloset: shareState
          ? { ...shareState, enabled: false }
          : undefined,
      });
      setStatusMessage('Sharing disabled. Previous link is no longer active.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDisplayName = async (nextInclude: boolean) => {
    if (busy) return;
    if (!isEnabled || !shareState) {
      await updatePreferences({
        shareCloset: {
          enabled: false,
          token: shareState?.token ?? generateSecureToken(18),
          ownerKey: shareState?.ownerKey ?? generateSecureToken(24),
          includeDisplayName: nextInclude,
        },
      });
      return;
    }

    await publishWithState({
      ...shareState,
      includeDisplayName: nextInclude,
    });
  };

  const handleRevokeAndRegenerate = async () => {
    if (busy) return;
    setBusy(true);
    setCopied(false);
    setStatusMessage(null);
    try {
      if (shareState?.token && shareState?.ownerKey) {
        await revokeSharedCloset(shareState.token, shareState.ownerKey);
      }
      const freshState: ShareClosetState = {
        enabled: true,
        token: generateSecureToken(18),
        ownerKey: generateSecureToken(24),
        includeDisplayName,
      };
      const snapshot = await buildPublicSnapshot({
        cabinetDesign: preferences.cabinetDesign,
        items,
        displayName: preferences.displayName,
        includeDisplayName: freshState.includeDisplayName,
      });
      const result = await publishSharedCloset(
        freshState.token,
        freshState.ownerKey,
        snapshot
      );
      if (!result.ok) {
        setStatusMessage(result.error ?? 'Could not regenerate link.');
        return;
      }
      await updatePreferences({
        shareCloset: {
          ...freshState,
          lastSyncedAt: snapshot.updatedAt,
        },
      });
      setStatusMessage('Old link revoked. New private share link generated.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
        return;
      } catch {
        // Fallback below
      }
    }
    try {
      await Share.share({
        message: shareUrl,
        url: shareUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handlePreviewSharedPage = () => {
    if (!shareState?.token) return;
    onClose();
    router.push(`/share/${shareState.token}`);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.sheetHeader}>
            <View>
              <Text style={styles.eyebrow}>FLEX MY CLOSET</Text>
              <Text style={styles.title}>Share Your Wardrobe</Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityLabel="Close share modal"
              style={({ pressed }) => [
                styles.closeBtn,
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name="close"
                size={18}
                color={colors.onSurface}
              />
            </Pressable>
          </View>

          {/* Master Sharing Toggle */}
          <View style={styles.toggleCard}>
            <View style={styles.toggleRow}>
              <View style={styles.toggleCopy}>
                <Text style={styles.toggleTitle}>Public Wardrobe Link</Text>
                <Text style={styles.toggleSub}>
                  Anyone with your link can explore your cabinet in read-only
                  mode.
                </Text>
              </View>
              {busy ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Switch
                  value={isEnabled}
                  onValueChange={(val) => void handleToggleSharing(val)}
                  trackColor={{
                    false: colors.outlineVariant,
                    true: colors.primary,
                  }}
                  thumbColor={colors.surfaceContainer}
                />
              )}
            </View>

            <View style={styles.divider} />

            <View style={styles.toggleRow}>
              <View style={styles.toggleCopy}>
                <Text style={styles.toggleTitle}>Show Display Name</Text>
                <Text style={styles.toggleSub}>
                  Display “{preferences.displayName}” on your shared page.
                </Text>
              </View>
              <Switch
                value={includeDisplayName}
                disabled={busy}
                onValueChange={(val) => void handleToggleDisplayName(val)}
                trackColor={{
                  false: colors.outlineVariant,
                  true: colors.primary,
                }}
                thumbColor={colors.surfaceContainer}
              />
            </View>
          </View>

          {/* Active Share Link Controls */}
          {isEnabled && (
            <View style={styles.linkSection}>
              <Text style={styles.linkLabel}>UNIQUE SHARE LINK</Text>
              <View style={styles.urlBox}>
                <Text style={styles.urlText} numberOfLines={1}>
                  {shareUrl}
                </Text>
              </View>

              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => void handleCopyLink()}
                  disabled={busy}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    copied && styles.copiedBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <MaterialCommunityIcons
                    name={copied ? 'check' : 'content-copy'}
                    size={15}
                    color={colors.onPrimary}
                  />
                  <Text style={styles.primaryBtnText}>
                    {copied ? 'Link Copied' : 'Copy Link'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handlePreviewSharedPage}
                  disabled={busy}
                  style={({ pressed }) => [
                    styles.outlineBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="eye-outline"
                    size={15}
                    color={colors.onSurface}
                  />
                  <Text style={styles.outlineBtnText}>Preview</Text>
                </Pressable>
              </View>

              <Pressable
                onPress={() => void handleRevokeAndRegenerate()}
                disabled={busy}
                style={({ pressed }) => [
                  styles.revokeBtn,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name="refresh"
                  size={14}
                  color={colors.secondary}
                />
                <Text style={styles.revokeBtnText}>
                  Revoke &amp; Generate New Link
                </Text>
              </Pressable>
            </View>
          )}

          {statusMessage ? (
            <Text style={styles.statusText}>{statusMessage}</Text>
          ) : null}

          <View style={styles.privacyRow}>
            <MaterialCommunityIcons
              name="shield-lock-outline"
              size={14}
              color={colors.warmTaupe}
            />
            <Text style={styles.privacyText}>
              Read-only showcase. Private notes, settings, and account details
              are never shared.
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(27, 28, 28, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.pageMargin,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    borderRadius: radius.lg,
    backgroundColor: '#FAF8F4',
    borderWidth: 1,
    borderColor: '#E5DFD5',
    padding: spacing.gutterLg,
    gap: spacing.gutterMd,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  eyebrow: {
    ...typography.labelSm,
    fontSize: 10,
    letterSpacing: 1.3,
    color: colors.secondary,
  },
  title: {
    ...typography.headlineMd,
    fontSize: 22,
    color: colors.onSurface,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleCard: {
    borderRadius: radius.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
    overflow: 'hidden',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.gutterMd,
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: spacing.gutterMd,
  },
  toggleCopy: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    ...typography.titleMd,
    color: colors.onSurface,
  },
  toggleSub: {
    ...typography.bodySm,
    fontSize: 11,
    color: colors.warmTaupe,
  },
  divider: {
    height: 1,
    backgroundColor: '#ECE6DC',
    marginLeft: spacing.gutterMd,
  },
  linkSection: {
    gap: spacing.gutterSm,
  },
  linkLabel: {
    ...typography.labelSm,
    fontSize: 10,
    letterSpacing: 1.1,
    color: colors.warmTaupe,
  },
  urlBox: {
    paddingHorizontal: spacing.gutterMd,
    paddingVertical: 10,
    borderRadius: radius.default,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
  },
  urlText: {
    ...typography.monoSm,
    fontSize: 11,
    color: colors.onSurface,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.gutterSm,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
  copiedBtn: {
    backgroundColor: '#454838',
  },
  primaryBtnText: {
    ...typography.labelMd,
    color: colors.onPrimary,
  },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: '#E5DFD5',
  },
  outlineBtnText: {
    ...typography.labelMd,
    color: colors.onSurface,
  },
  revokeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
  },
  revokeBtnText: {
    ...typography.labelSm,
    color: colors.secondary,
  },
  statusText: {
    ...typography.bodySm,
    fontSize: 11,
    color: colors.onSurfaceVariant,
    textAlign: 'center',
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 2,
  },
  privacyText: {
    ...typography.bodySm,
    fontSize: 10,
    color: colors.warmTaupe,
    flex: 1,
  },
  pressed: {
    opacity: 0.85,
  },
});
