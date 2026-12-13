import {
  Skia,
  ImageFormat,
  ColorType,
  AlphaType,
  FilterMode,
  MipmapMode,
  type SkImage,
} from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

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
    const surface = Skia.Surface.MakeOffscreen(S, S);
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
    const surface = Skia.Surface.MakeOffscreen(S, S);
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

let counter = 0;
function uniqueName(ext: string): string {
  counter += 1;
  return `whiskershutter_${Date.now()}_${counter}.${ext}`;
}

/** Write raw bytes to a fresh file in the cache directory and return its file:// uri. */
export function writeCacheFile(bytes: Uint8Array, ext: string): string {
  const file = new File(Paths.cache, uniqueName(ext));
  file.create();
  file.write(bytes);
  return file.uri;
}

async function decodeFromUri(uri: string): Promise<SkImage | null> {
  try {
    const data = await Skia.Data.fromURI(uri);
    return Skia.Image.MakeImageFromEncoded(data);
  } catch {
    return null;
  }
}

/**
 * Decode an image at a file/remote uri into a Skia image.
 *
 * Skia can't decode HEIC (the iPhone default) or BMP. When the direct decode
 * fails we re-encode the source to PNG through the platform's native decoders
 * (via ImageManipulator, which DO support HEIC/BMP) and decode that instead.
 */
export async function loadSkImage(uri: string): Promise<SkImage> {
  const direct = await decodeFromUri(uri);
  if (direct) return direct;

  const rendered = await ImageManipulator.manipulate(uri).renderAsync();
  const png = await rendered.saveAsync({ format: SaveFormat.PNG });
  const fallback = await decodeFromUri(png.uri);
  if (!fallback) {
    throw new Error('This image format could not be decoded on this device.');
  }
  return fallback;
}

/** Read tightly-packed RGBA8888 pixels out of a Skia image. */
export function readRGBA(image: SkImage): Uint8Array {
  const width = image.width();
  const height = image.height();
  const pixels = image.readPixels(0, 0, {
    width,
    height,
    colorType: ColorType.RGBA_8888,
    alphaType: AlphaType.Unpremul,
  });
  if (!pixels || !(pixels instanceof Uint8Array)) {
    throw new Error('Could not read pixel data from the image.');
  }
  return pixels;
}

const FORMAT_MAP: Record<Exclude<EncodeFormat, 'bmp'>, ImageFormat> = {
  jpeg: ImageFormat.JPEG,
  png: ImageFormat.PNG,
  webp: ImageFormat.WEBP,
};

/**
 * Encode a Skia image to the requested format and persist it to cache.
 * `quality` is 0..100 (ignored for lossless PNG/BMP).
 */
export function saveSkImage(
  image: SkImage,
  format: EncodeFormat,
  quality = 100,
): string {
  if (format === 'bmp') {
    // Lazy import to keep the BMP encoder out of the hot path unless needed.
    const { encodeBMP } = require('./bmp') as typeof import('./bmp');
    const rgba = readRGBA(image);
    const bytes = encodeBMP(rgba, image.width(), image.height());
    return writeCacheFile(bytes, 'bmp');
  }
  const bytes = image.encodeToBytes(FORMAT_MAP[format], quality);
  return writeCacheFile(bytes, format === 'jpeg' ? 'jpg' : format);
}
