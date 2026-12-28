import { matchFont, type SkFont } from '@shopify/react-native-skia';
import { Platform } from 'react-native';

export type FontKey = 'sans' | 'serif' | 'mono' | 'rounded';

// Cross-platform font families (matchFont falls back to the system default if a
// family isn't present on the device).
export const FONT_FAMILY: Record<FontKey, string> = {
  sans: Platform.select({ ios: 'Helvetica', android: 'sans-serif', default: 'sans-serif' }) as string,
  serif: Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' }) as string,
  mono: Platform.select({ ios: 'Courier', android: 'monospace', default: 'monospace' }) as string,
  rounded: Platform.select({
    ios: 'Arial Rounded MT Bold',
    android: 'sans-serif-medium',
    default: 'sans-serif',
  }) as string,
};

export function boldFont(fontFamily: string, fontSize: number): SkFont {
  return matchFont({ fontFamily, fontSize, fontWeight: 'bold' });
}

export function textWidth(font: SkFont, text: string): number {
  return font.measureText(text).width;
}
