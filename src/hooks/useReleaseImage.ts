import type { SkImage } from '@shopify/react-native-skia';
import { useEffect } from 'react';

import { releaseImage } from '../utils/surface';

/** Free a full-size image once the screen has moved on to another one (web only). */
export function useReleaseImage(image: SkImage | null) {
  useEffect(() => {
    if (!image) return;
    return () => {
      // The canvas may still draw one last frame with it.
      setTimeout(() => releaseImage(image), 1000);
    };
  }, [image]);
}
