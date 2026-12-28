import { Platform, useWindowDimensions } from 'react-native';

/**
 * Computers, and phones held sideways, show the photo next to its controls instead of above
 * them. Only in the browser: the phone app is always upright.
 */
export function useWideLayout(): { wide: boolean; panelWidth: number } {
  const { width, height } = useWindowDimensions();
  const wide = Platform.OS === 'web' && (width >= 900 || (width >= 700 && width > height * 1.2));
  return { wide, panelWidth: 360 };
}
