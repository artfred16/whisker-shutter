import type { SkPicture } from '@shopify/react-native-skia';

/** Fixes for react-native-skia 2.6 in browsers. Only boot.web.ts uses this file. */

/**
 * Skia labels its on-screen canvas as wide-gamut (P3) but draws standard sRGB colours in it,
 * so previews looked more saturated than the saved photo. Keep the browser's sRGB default.
 */
export function keepCanvasSRGB() {
  if (typeof WebGL2RenderingContext === 'undefined') return;
  Object.defineProperty(WebGL2RenderingContext.prototype, 'drawingBufferColorSpace', {
    configurable: true,
    get: () => 'srgb',
    set: () => {},
  });
}

type ViewApi = {
  views: Record<string, { measure?: (callback: () => void) => void } | undefined>;
  setJsiProperty(nativeId: number, name: string, value: unknown): void;
};

/**
 * Every redraw records a new picture, and Skia never frees the one before. Each picture keeps
 * its photo in memory, so every edit cost about 100 MB until the tab crashed. Free a picture
 * once its canvas has a newer one, or is gone. Call this after Skia itself has loaded.
 */
export function freeOldPictures() {
  const api = (globalThis as unknown as { SkiaViewApi: ViewApi }).SkiaViewApi;
  const latest = new Map<number, SkPicture>();
  const setJsiProperty = api.setJsiProperty.bind(api);
  // The canvas can still draw the old picture until its next frame.
  const free = (picture: SkPicture) => setTimeout(() => picture.dispose(), 1000);
  const isMounted = (nativeId: number) => {
    const view = api.views[`${nativeId}`];
    if (!view?.measure) return true; // still being set up
    let mounted = false;
    // measure() only answers while the canvas is on the page.
    view.measure(() => {
      mounted = true;
    });
    return mounted;
  };

  api.setJsiProperty = (nativeId, name, value) => {
    setJsiProperty(nativeId, name, value);
    if (name !== 'picture') return;
    const previous = latest.get(nativeId);
    if (previous && previous !== value) free(previous);
    latest.set(nativeId, value as SkPicture);
    for (const [id, picture] of latest) {
      if (id !== nativeId && !isMounted(id)) {
        latest.delete(id);
        free(picture);
      }
    }
  };
}
