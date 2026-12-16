import { TextStyle } from 'react-native';

/**
 * Closet Up Atelier — Design System Tokens
 * Pure White Studio, Ink Black, Crimson Red & Deep Navy palette.
 */
export const colors = {
  // Brand Palette (preserving token keys for seamless usage across screens)
  warmIvory: '#F7F7F7',
  creamSurface: '#FAFAFA',
  walnutWood: '#C61118',
  walnutDeep: '#990D12',
  oakWood: '#C7C5C6',
  oakLight: '#E3E1E2',
  mutedOlive: '#004883',
  warmTaupe: '#777777',
  espressoInk: '#1C1C1C',
  subtleBeige: '#E3E1E2',

  // Semantic Surfaces
  surface: '#F7F7F7',
  onSurface: '#1C1C1C',
  surfaceContainer: '#FFFFFF',
  surfaceContainerLow: '#FAFAFA',
  surfaceContainerHigh: '#EFEFEF',
  onSurfaceVariant: '#555555',

  // Primary & Secondary
  primary: '#1C1C1C',
  onPrimary: '#FFFFFF',
  primaryContainer: '#EFEFEF',
  onPrimaryContainer: '#1C1C1C',
  secondary: '#C61118',
  onSecondary: '#FFFFFF',
  secondaryContainer: '#FFECEB',
  onSecondaryContainer: '#1C1C1C',

  // Borders & Status
  outline: '#777777',
  outlineVariant: '#E3E1E2',
  error: '#BA1A1A',
  onError: '#FFFFFF',
  success: '#004883',
  onSuccess: '#FFFFFF',
} as const;

export const radius = {
  sm: 6,
  default: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export const spacing = {
  gutterXs: 4,
  gutterSm: 8,
  gutterMd: 12,
  gutterLg: 16,
  gutterXl: 24,
  section: 32,
  pageMargin: 20,
} as const;

export const fontFamilies = {
  display: 'PlayfairDisplay_500Medium',
  displayRegular: 'PlayfairDisplay_400Regular',
  displaySemiBold: 'PlayfairDisplay_600SemiBold',
  displayItalic: 'PlayfairDisplay_500Medium_Italic',
  body: 'Poppins_400Regular',
  bodyLight: 'Poppins_300Light',
  bodyMedium: 'Poppins_500Medium',
  bodySemiBold: 'Poppins_600SemiBold',
  mono: 'SourceCodePro_400Regular',
  monoMedium: 'SourceCodePro_500Medium',
} as const;

export const typography: Record<string, TextStyle> = {
  displayLg: {
    fontFamily: fontFamilies.display,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -0.5,
  },
  displayLgMobile: {
    fontFamily: fontFamilies.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.4,
  },
  headlineLg: {
    fontFamily: fontFamilies.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.25,
  },
  headlineMd: {
    fontFamily: fontFamilies.display,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.15,
  },
  titleLg: {
    fontFamily: fontFamilies.display,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: 0,
  },
  titleMd: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  bodyMd: {
    fontFamily: fontFamilies.body,
    fontSize: 14,
    lineHeight: 21,
    letterSpacing: 0,
  },
  bodySm: {
    fontFamily: fontFamilies.body,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 0.1,
  },
  labelLg: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.2,
  },
  labelMd: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.25,
  },
  labelSm: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.8,
  },
  monoSm: {
    fontFamily: fontFamilies.mono,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0,
  },
};

export const theme = {
  colors,
  radius,
  spacing,
  fontFamilies,
  typography,
} as const;
