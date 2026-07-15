/**
 * Central design tokens for Whisker Shutter. A light, cream palette derived from
 * the app icon (the tabby's golden orange + the badge's navy ring), with warm
 * neutral surfaces. All text pairings are WCAG-checked for legibility on cream.
 */
export const colors = {
  bg: '#F4EDDF',
  surface: '#FCF8EF',
  surfaceAlt: '#EBE3D1',
  surfaceHigh: '#E0D7C2',
  border: '#DBD0BA',
  text: '#2A2620',
  textDim: '#6A6357',
  textFaint: '#8B8271',
  // Brand colors from the icon: the tabby's golden orange (primary, on filled
  // buttons/active states) and the badge ring's navy (accent, on text links/icons
  // where a light orange would be illegible on cream).
  primary: '#F2A23E',
  primaryDim: '#F6DCAC',
  accent: '#1E5A82',
  danger: '#CE3A33',
  success: '#2E9A61',
  warning: '#AC7615',
  overlay: 'rgba(0,0,0,0.5)',
  checkerA: '#E7E0D0',
  checkerB: '#F1EADB',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 26,
  pill: 999,
};

export const font = {
  h1: 28,
  h2: 22,
  h3: 18,
  body: 15,
  small: 13,
  tiny: 11,
};

export type FeatureKey = 'Convert' | 'Crop' | 'Color' | 'Retouch' | 'Watermark';
