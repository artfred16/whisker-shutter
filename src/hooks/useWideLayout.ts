import { Platform, useWindowDimensions } from 'react-native';

/**
 * Computers, and phones held sideways, show the photo next to its controls instead of above
 * them, and so do iPads. The phone app is always upright.
 */
export function useWideLayout(): { wide: boolean; panelWidth: number } {
  const { width, height } = useWindowDimensions();
  const canBeWide = Platform.OS === 'web' || (Platform.OS === 'ios' && Platform.isPad);
  const wide = canBeWide && (width >= 900 || (width >= 700 && width > height * 1.2));
  return { wide, panelWidth: 360 };
}
