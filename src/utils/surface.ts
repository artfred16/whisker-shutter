import { Skia, type SkImage, type SkSurface } from '@shopify/react-native-skia';

/** An offscreen drawing surface for full-resolution renders. */
export function makeOffscreen(width: number, height: number): SkSurface | null {
  return Skia.Surface.MakeOffscreen(width, height);
}

/** One in normal memory: any size works, and its pixels can be read without waiting for the graphics chip. */
export function makeCpuSurface(width: number, height: number): SkSurface | null {
  return Skia.Surface.Make(width, height);
}

/** The longest side of the blur shown while painting. Phones make it quickly at full size. */
export const EFFECT_PREVIEW_SIDE = Infinity;

/**
 * A snapshot from an offscreen surface is texture-backed and bound to that
 * surface's GPU context; drawing it in the on-screen <Canvas> (a different
 * context) renders blank. makeNonTextureImage() copies it to a CPU-backed
 * image that composites reliably in any canvas or other offscreen surface.
 */
export function portable(img: SkImage): SkImage {
  return img.makeNonTextureImage() ?? img;
}

/** Phones free images on their own. Only the web version has to do it by hand. */
export function releaseImage(_image: SkImage): void {}

type Freeable = { release(): void };

/** Free what ImageManipulator holds: a full-size photo it would otherwise keep until some later clean-up. */
export function freeRender(ctx: Freeable, rendered?: Freeable): void {
  rendered?.release();
  ctx.release();
}
