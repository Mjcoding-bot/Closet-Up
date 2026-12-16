import { Image } from 'expo-image';
import React, { useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { colors, radius } from '@/theme/tokens';
import { ClothingItem, OutfitLayer } from '@/types/wardrobe';

interface OutfitCanvasPreviewProps {
  layers: OutfitLayer[];
  itemsById: Record<string, ClothingItem>;
  backgroundColor: string;
  aspectRatio?: number;
}

/**
 * Renders a faithful, responsive flat-lay preview of a saved outfit using
 * the user's real clothing photos at their saved normalized positions.
 */
export function OutfitCanvasPreview({
  layers,
  itemsById,
  backgroundColor,
  aspectRatio = 4 / 5,
}: OutfitCanvasPreviewProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width !== size.width || height !== size.height) {
      setSize({ width, height });
    }
  };

  const sortedLayers = [...layers].sort((a, b) => a.zIndex - b.zIndex);
  const baseWidth = size.width * 0.43;

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.canvas,
        { backgroundColor: backgroundColor || colors.surfaceContainer, aspectRatio },
      ]}
    >
      {size.width > 0 &&
        sortedLayers.map((layer) => {
          const item = itemsById[layer.itemId];
          if (!item) return null;

          const isCompact =
            item.category === 'Shoes' ||
            item.category === 'Bags' ||
            item.category === 'Accessories';
          const cardW = baseWidth * (isCompact ? 0.82 : 1) * layer.scale;
          const cardH = cardW * (isCompact ? 0.92 : 1.24);
          const left = layer.x * size.width - cardW / 2;
          const top = layer.y * size.height - cardH / 2;
          const cardBg = layer.cardColor ?? colors.surfaceContainer;
          const hasCustomCardColor =
            Boolean(layer.cardColor) && layer.cardColor !== '#FFFFFF';
          const imgUri = hasCustomCardColor
            ? (item.transparentCutoutUri ?? item.imageUri)
            : item.imageUri;

          return (
            <View
              key={layer.layerId}
              style={[
                styles.layerCard,
                {
                  width: cardW,
                  height: cardH,
                  left,
                  top,
                  zIndex: layer.zIndex,
                  backgroundColor: cardBg,
                  transform: [{ rotate: `${layer.rotation}deg` }],
                },
              ]}
            >
              <Image
                source={{ uri: imgUri }}
                style={styles.layerImage}
                contentFit={hasCustomCardColor ? 'contain' : 'cover'}
              />
            </View>
          );
        })}
    </View>
  );
}

const styles = StyleSheet.create({
  canvas: {
    width: '100%',
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    position: 'relative',
  },
  layerCard: {
    position: 'absolute',
    backgroundColor: colors.surfaceContainer,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'rgba(28, 28, 28, 0.08)',
    padding: 2,
    shadowColor: '#1C1C1C',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  layerImage: {
    width: '100%',
    height: '100%',
    borderRadius: 4,
  },
});
