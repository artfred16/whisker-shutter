/**
 * Central design tokens for Whisker Shutter. Dark, photo-friendly palette so the
 * canvas/image is always the brightest thing on screen.
 */
export const colors = {
  bg: '#0B0E14',
  surface: '#151A23',
  surfaceAlt: '#1E2530',
  surfaceHigh: '#28313F',
  border: '#2A323F',
  text: '#F5F7FA',
  textDim: '#9AA6B5',
  textFaint: '#5F6B7A',
  primary: '#4F8CFF',
  primaryDim: '#2C4A80',
  accent: '#B98CFF',
  danger: '#FF5D5D',
  success: '#3ECF8E',
  warning: '#FFBE4F',
  overlay: 'rgba(0,0,0,0.6)',
  checkerA: '#20262F',
  checkerB: '#171C24',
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
