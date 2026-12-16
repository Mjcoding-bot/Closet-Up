export interface DetectedColor {
  name: string;
  hex: string;
}

/**
 * Native fallback until Phase 4 on-device/AI vision detection is added.
 * Returns null so the app never guesses an inaccurate placeholder color.
 */
export async function detectDominantGarmentColor(
  _imageUri: string
): Promise<DetectedColor | null> {
  return null;
}
