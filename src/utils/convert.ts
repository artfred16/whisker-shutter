import type { SkImage } from '@shopify/react-native-skia';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Image, Platform } from 'react-native';

import type { EditableImage } from '../editor/EditorSession';
import { fileType } from './files';
import { loadSkImage, redraw, saveSkImage, type EncodeFormat } from './skia';
import { freeRender } from './surface';

export type ConvertOptions = {
  format: EncodeFormat;
  /** 0..100, for JPG and WEBP. */
  quality: number;
  /** The new width in pixels. Leave it out to keep the size. */
  width?: number;
};

/** The size from the picker, or measured. Throws when the photo can't be opened. */
export async function photoSize(photo: EditableImage): Promise<{ width: number; height: number }> {
  if (photo.width > 0 && photo.height > 0) return { width: photo.width, height: photo.height };
  return new Promise((resolve, reject) => Image.getSize(photo.uri, (width, height) => resolve({ width, height }), reject));
}

export const isLossless = (format: EncodeFormat) => format === 'png' || format === 'bmp';

/** These never have see-through parts. Every other type can. */
const OPAQUE = new Set(['jpeg', 'heic', 'heif']);

/**
 * Write a photo to a new file in another format or size, without its location and camera details.
 * JPG and BMP get a white background where the photo is see-through.
 * Only one full-size photo is in memory at a time, and it is freed at the end.
 */
export async function convertPhoto(uri: string, options: ConvertOptions): Promise<EditableImage> {
  const { format } = options;
  // The system's own encoders are the fastest, but they can't do three things: write BMP, put white
  // behind a photo (Android and browsers make it black), and write WEBP in Safari.
  const withSkia =
    format === 'bmp' ||
    (format === 'webp' && Platform.OS === 'web') ||
    (format === 'jpeg' && !OPAQUE.has(await fileType(uri)));
  return withSkia ? convertWithSkia(uri, options) : convertWithSystem(uri, options);
}

async function convertWithSkia(uri: string, { format, quality, width }: ConvertOptions): Promise<EditableImage> {
  const photo = await loadSkImage(uri);
  let drawn: SkImage | undefined;
  try {
    const w = width ?? photo.width();
    const h = Math.max(1, Math.round((photo.height() * w) / photo.width()));
    drawn = redraw(photo, w, h, format === 'bmp' || format === 'jpeg');
    return { uri: saveSkImage(drawn, format, quality), width: w, height: h };
  } finally {
    // Nothing else has them, so phones don't have to wait for their own clean-up.
    drawn?.dispose();
    photo.dispose();
  }
}

async function convertWithSystem(uri: string, { format, quality, width }: ConvertOptions): Promise<EditableImage> {
  const ctx = ImageManipulator.manipulate(uri);
  if (width) ctx.resize({ width });
  let rendered: Awaited<ReturnType<typeof ctx.renderAsync>> | undefined;
  try {
    rendered = await ctx.renderAsync();
    const saved = await rendered.saveAsync({
      format: format === 'png' ? SaveFormat.PNG : format === 'webp' ? SaveFormat.WEBP : SaveFormat.JPEG,
      compress: isLossless(format) ? 1 : quality / 100,
    });
    return { uri: saved.uri, width: saved.width, height: saved.height };
  } finally {
    freeRender(ctx, rendered);
  }
}
