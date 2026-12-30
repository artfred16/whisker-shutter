import { AlphaType, ColorType, Skia, type SkImage } from '@shopify/react-native-skia';

export const EMOJI_SIDE = 512;

/** Skia can't see a computer's fonts, but the browser can, so the browser draws the emoji. */
export function emojiImage(emoji: string): SkImage {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = EMOJI_SIDE;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('Could not draw this emoji.');
  const FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.font = `100px ${FONT}`;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  const m = g.measureText(emoji);
  const width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const height = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const scale = (EMOJI_SIDE * 0.96) / Math.max(width, height);
  g.scale(scale, scale);
  g.fillText(emoji, (EMOJI_SIDE / scale - width) / 2 + m.actualBoundingBoxLeft, (EMOJI_SIDE / scale - height) / 2 + m.actualBoundingBoxAscent);
  const pixels = g.getImageData(0, 0, EMOJI_SIDE, EMOJI_SIDE).data;
  const image = Skia.Image.MakeImage(
    { width: EMOJI_SIDE, height: EMOJI_SIDE, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul },
    Skia.Data.fromBytes(new Uint8Array(pixels.buffer)),
    EMOJI_SIDE * 4,
  );
  if (!image) throw new Error('Could not draw this emoji.');
  return image;
}
