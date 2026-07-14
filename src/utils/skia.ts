import {
  Skia,
  ImageFormat,
  ColorType,
  AlphaType,
  type SkImage,
} from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';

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

/** Decode an image at a file/remote uri into a Skia image. */
export async function loadSkImage(uri: string): Promise<SkImage> {
  const data = await Skia.Data.fromURI(uri);
  const image = Skia.Image.MakeImageFromEncoded(data);
  if (!image) {
    throw new Error('This image format could not be decoded on this device.');
  }
  return image;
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
