import { useSyncExternalStore, type ComponentProps } from 'react';
import { Canvas as SkiaCanvas } from '@shopify/react-native-skia';

/**
 * A browser can take away a page's graphics at any time, such as when a phone runs low on
 * memory, and Skia's canvas then stays blank. A new canvas gets new graphics, so every canvas
 * is replaced when that happens. The photo and the edits are not kept there, so nothing is lost.
 */
const FIRST_WAIT = 500;
const LONGEST_WAIT = 30_000;
let version = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let wait = FIRST_WAIT;
let replacedAt = 0;
const listeners = new Set<() => void>();

function replaceCanvases() {
  // In the background the browser would only take the new graphics away again.
  if (document.visibilityState === 'hidden') {
    document.addEventListener('visibilitychange', replaceCanvases, { once: true });
    return;
  }
  version += 1;
  replacedAt = Date.now();
  listeners.forEach((listener) => listener());
}

function replaceSoon() {
  clearTimeout(timer);
  // If the last new canvas failed soon after, wait twice as long, so a browser that keeps
  // refusing doesn't keep the phone busy.
  wait = Date.now() - replacedAt > LONGEST_WAIT * 2 ? FIRST_WAIT : Math.min(wait * 2, LONGEST_WAIT);
  timer = setTimeout(replaceCanvases, wait);
}

// These events don't bubble, but they can be caught on the way down. A canvas that has left the
// page doesn't send them here. The second one means the new graphics were refused: try again.
document.addEventListener('webglcontextlost', replaceSoon, true);
document.addEventListener('webglcontextcreationerror', replaceSoon, true);

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function Canvas(props: ComponentProps<typeof SkiaCanvas>) {
  const key = useSyncExternalStore(subscribe, () => version);
  return <SkiaCanvas key={key} {...props} />;
}
