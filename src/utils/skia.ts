import {
  Skia,
  ImageFormat,
  ColorType,
  AlphaType,
  FilterMode,
  MipmapMode,
  type SkImage,
  type SkSurface,
} from '@shopify/react-native-skia';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { discardFile, fileType, readFile, writeCacheFile } from './files';
import { hasTurnNote } from './turnNote';
import { freeRender, makeCpuSurface, makeOffscreen, releaseImage } from './surface';

/** True when the image carries a real (non-opaque) alpha channel. */
export function imageHasAlpha(img: SkImage): boolean {
  try {
    return img.getImageInfo().alphaType !== AlphaType.Opaque;
  } catch {
    return false;
  }
}

/**
 * True when the image contains actually-transparent pixels (not merely an alpha
 * channel). An opaque RGBA PNG — e.g. our own Text/Blur output — reports an alpha
 * channel but has every pixel fully opaque, so `imageHasAlpha` alone would bloat
 * later edits to PNG. This downsamples and scans the alpha bytes to decide.
 */
/**
 * Average luminance (0 = black, 1 = white) of the middle of the image, where new text
 * lands. Used to pick a default text colour that is readable on this photo.
 */
export function centerLuminance(img: SkImage): number {
  try {
    const S = 16;
    const surface = makeOffscreen(S, S);
    if (!surface) return 0;
    const w = img.width();
    const h = img.height();
    surface
      .getCanvas()
      .drawImageRectOptions(
        img,
        Skia.XYWHRect(w * 0.25, h * 0.35, w * 0.5, h * 0.3),
        Skia.XYWHRect(0, 0, S, S),
        FilterMode.Linear,
        MipmapMode.None,
        Skia.Paint(),
      );
    surface.flush();
    const snap = surface.makeImageSnapshot();
    const small = snap.makeNonTextureImage() ?? snap;
    const px = small.readPixels(0, 0, { width: S, height: S, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul });
    if (!px || !(px instanceof Uint8Array)) return 0;
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    return sum / (px.length / 4) / 255;
  } catch {
    return 0;
  }
}

export function imageHasTransparency(img: SkImage): boolean {
  try {
    if (!imageHasAlpha(img)) return false; // definitely opaque — fast path
    // Downsample with averaging (linear) so a thin/sparse transparent region
    // bleeds a sub-1 alpha into its cell instead of being dropped, and use a
    // fairly high resolution + sensitive threshold to avoid missing it.
    const S = 128;
    const surface = makeOffscreen(S, S);
    if (!surface) return true; // can't inspect — err toward preserving alpha
    surface
      .getCanvas()
      .drawImageRectOptions(
        img,
        Skia.XYWHRect(0, 0, img.width(), img.height()),
        Skia.XYWHRect(0, 0, S, S),
        FilterMode.Linear,
        MipmapMode.None,
        Skia.Paint(),
      );
    surface.flush();
    const small = surface.makeImageSnapshot().makeNonTextureImage() ?? surface.makeImageSnapshot();
    const px = small.readPixels(0, 0, {
      width: S,
      height: S,
      colorType: ColorType.RGBA_8888,
      alphaType: AlphaType.Unpremul,
    });
    if (!px || !(px instanceof Uint8Array)) return true;
    for (let i = 3; i < px.length; i += 4) {
      if (px[i] < 253) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export type EncodeFormat = 'jpeg' | 'png' | 'webp' | 'bmp';

async function decodeFromUri(uri: string): Promise<SkImage | null> {
  try {
    const data = await Skia.Data.fromURI(uri);
    return Skia.Image.MakeImageFromEncoded(data);
  } catch {
    return null;
  }
}

/** Then the system has to decode it, so that every tool shows it the same way up. */
async function isTurned(uri: string): Promise<boolean> {
  try {
    return ['png', 'webp'].includes(await fileType(uri)) && hasTurnNote(await readFile(uri));
  } catch {
    return false;
  }
}

/**
 * Decode an image at a file/remote uri into a Skia image.
 *
 * Skia can't decode HEIC (the iPhone default) or BMP. When the direct decode
 * fails we re-encode the source to PNG through the platform's native decoders
 * (via ImageManipulator, which DO support HEIC/BMP) and decode that instead. The same for
 * a PNG or WEBP with a note to turn it.
 */
export async function loadSkImage(uri: string): Promise<SkImage> {
  const direct = (await isTurned(uri)) ? null : await decodeFromUri(uri);
  if (direct) return direct;

  const ctx = ImageManipulator.manipulate(uri);
  let rendered: Awaited<ReturnType<typeof ctx.renderAsync>> | undefined;
  let fallback: SkImage | null;
  try {
    rendered = await ctx.renderAsync();
    const png = await rendered.saveAsync({ format: SaveFormat.PNG });
    fallback = await decodeFromUri(png.uri);
    discardFile(png.uri);
  } finally {
    freeRender(ctx, rendered);
  }
  if (!fallback) {
    throw new Error('This image format could not be decoded on this device.');
  }
  return fallback;
}

/** Rows of a Skia image as red, green, blue and alpha bytes, for the BMP encoder. */
function readRows(image: SkImage, y: number, rows: number): Uint8Array {
  const pixels = image.readPixels(0, y, {
    width: image.width(),
    height: rows,
    colorType: ColorType.RGBA_8888,
    alphaType: AlphaType.Premul,
  });
  if (!pixels || !(pixels instanceof Uint8Array)) {
    throw new Error('Could not read pixel data from the image.');
  }
  return pixels;
}

/**
 * The photo drawn again on a white background, or at another size, or both. JPG and BMP have no
 * transparency, and what was see-through would come out black.
 */
export function redraw(image: SkImage, width: number, height: number, white: boolean): SkImage {
  const surface = makeCpuSurface(width, height);
  if (!surface) throw new Error('Could not allocate a canvas for this image.');
  const canvas = surface.getCanvas();
  canvas.clear(Skia.Color(white ? '#FFFFFF' : '#00000000'));
  canvas.drawImageRectOptions(
    image,
    Skia.XYWHRect(0, 0, image.width(), image.height()),
    Skia.XYWHRect(0, 0, width, height),
    FilterMode.Linear,
    width < image.width() ? MipmapMode.Linear : MipmapMode.None,
    Skia.Paint(),
  );
  return surface.makeImageSnapshot();
}

const FORMAT_MAP: Record<Exclude<EncodeFormat, 'bmp'>, ImageFormat> = {
  jpeg: ImageFormat.JPEG,
  png: ImageFormat.PNG,
  webp: ImageFormat.WEBP,
};

/**
 * Encode a Skia image to the requested format and persist it to cache.
 * `quality` is 0..100 (ignored for lossless PNG/BMP). For JPG and BMP, `redraw` a photo that can be
 * see-through on white first.
 */
export function saveSkImage(
  image: SkImage,
  format: EncodeFormat,
  quality = 100,
): string {
  if (format === 'bmp') {
    // Lazy import to keep the BMP encoder out of the hot path unless needed.
    const { encodeBMP } = require('./bmp') as typeof import('./bmp');
    const bytes = encodeBMP(image.width(), image.height(), (y, rows) => readRows(image, y, rows));
    return writeCacheFile(bytes, 'bmp');
  }
  const bytes = image.encodeToBytes(FORMAT_MAP[format], quality);
  return writeCacheFile(bytes, format === 'jpeg' ? 'jpg' : format);
}

/** Save what was drawn on an offscreen surface, and free the full-size copy it takes. */
export function saveSurface(surface: SkSurface, format: EncodeFormat, quality = 100): string {
  const image = surface.makeImageSnapshot();
  try {
    return saveSkImage(image, format, quality);
  } finally {
    releaseImage(image);
  }
}
