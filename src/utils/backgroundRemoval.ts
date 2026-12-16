export interface BackgroundRemovalOptions {
  fillBackgroundColor?: string;
  tightCrop?: boolean;
}

export interface BackgroundRemovalResult {
  uri: string;
  removed: boolean;
}

/**
 * Native fallback: returns original image untouched without faking a cutout.
 * Full native ML segmentation requires a custom development build.
 */
export async function removeGarmentBackground(
  sourceUri: string,
  _options?: BackgroundRemovalOptions
): Promise<BackgroundRemovalResult> {
  return { uri: sourceUri, removed: false };
}

export async function generateTransparentCutout(
  sourceUri: string
): Promise<BackgroundRemovalResult> {
  return removeGarmentBackground(sourceUri, { tightCrop: true });
}
