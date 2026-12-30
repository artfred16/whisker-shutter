import { Skia, type SkImage, type SkSurface } from '@shopify/react-native-skia';

/**
 * Skia's MakeOffscreen opens a new WebGL context on every call. Browsers allow about 16
 * and then drop the oldest one, which can be the canvas on screen. A CPU surface has no
 * such limit, and no maximum texture size.
 *
 * Its pixels live in WebAssembly memory that is not garbage collected, so they are freed
 * once the current render is done. Snapshots copy the pixels and stay valid, but a surface
 * must be used within the same synchronous function that made it.
 */
export function makeOffscreen(width: number, height: number): SkSurface | null {
  const surface = Skia.Surface.Make(width, height);
  if (surface) setTimeout(() => surface[Symbol.dispose](), 0);
  return surface;
}

/** In browsers every surface is one of these. */
export const makeCpuSurface = makeOffscreen;

/**
 * The longest side of the blur shown while painting. At full size the page froze for a second or
 * more, and the browser kept only the end of a stroke painted meanwhile. Saving uses full size.
 */
export const EFFECT_PREVIEW_SIDE = 1000;

/** Snapshots of a CPU surface already work in any canvas; another copy only costs memory. */
export function portable(img: SkImage): SkImage {
  return img;
}

/**
 * Images also live in WebAssembly memory, about 48 MB each for a 12-megapixel photo, and
 * piled up until the tab crashed. The image can't be used after this.
 */
export function releaseImage(image: SkImage): void {
  image.dispose();
}

/**
 * Free what ImageManipulator holds in a browser: two full-size canvases, which Safari limits, and a
 * PNG copy. Its `release` does nothing on web, so this goes by its web classes.
 */
export function freeRender(ctx: object, rendered?: object): void {
  const empty = (canvas: HTMLCanvasElement) => {
    canvas.width = 0;
    canvas.height = 0;
  };
  (ctx as { currentTask: Promise<HTMLCanvasElement> }).currentTask.then(empty, () => {});
  if (!rendered) return;
  const { canvas, uri } = rendered as { canvas: HTMLCanvasElement; uri: string };
  empty(canvas);
  URL.revokeObjectURL(uri);
}
