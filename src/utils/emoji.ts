import { Skia, type SkImage } from '@shopify/react-native-skia';

import { makeOffscreen, portable } from './surface';

/** The emoji fonts on phones are pictures of 136 to 160 pixels, so more would add nothing. */
export const EMOJI_SIDE = 512;

/** One of the system's own emoji, filling a square picture. */
export function emojiImage(emoji: string): SkImage {
  const surface = makeOffscreen(EMOJI_SIDE, EMOJI_SIDE);
  if (!surface) throw new Error('Could not draw this emoji.');
  // A paragraph finds the emoji font by itself; plain text would show an empty box.
  const builder = Skia.ParagraphBuilder.Make().pushStyle({ fontSize: 100, color: Skia.Color('#000000') });
  const text = builder.addText(emoji).build();
  text.layout(1000);
  const width = text.getLongestLine();
  const height = text.getHeight();
  const canvas = surface.getCanvas();
  const scale = EMOJI_SIDE / Math.max(width, height);
  canvas.scale(scale, scale);
  text.paint(canvas, (EMOJI_SIDE / scale - width) / 2, (EMOJI_SIDE / scale - height) / 2);
  surface.flush();
  return portable(surface.makeImageSnapshot());
}
