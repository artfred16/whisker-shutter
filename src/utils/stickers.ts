import {
  FilterMode,
  MipmapMode,
  PaintStyle,
  Skia,
  StrokeCap,
  StrokeJoin,
  type SkCanvas,
  type SkPicture,
} from '@shopify/react-native-skia';

import { EMOJI_SIDE, emojiImage } from './emoji';
import { EDGE, STICKERS } from './stickerArt';
import { makeCpuSurface, releaseImage } from './surface';

/** Everything on a photo that can be turned: one of our stickers (by id) or an emoji. */
export type Sticker = {
  art: string;
  /** The side of its square, in % of the photo's shortest side. */
  sizePct: number;
  /** Degrees, clockwise. */
  angle: number;
  /** The middle, from 0 to 1. */
  pos: { x: number; y: number };
};

export const STICKER_SIZE = { min: 5, max: 120, start: 35 };

function shapePath(d: string) {
  const path = Skia.Path.MakeFromSVGString(d);
  if (!path) throw new Error('Could not draw this sticker.');
  return path;
}

function line(color: string, width: number) {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(color));
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeWidth(width);
  paint.setStrokeCap(StrokeCap.Round);
  paint.setStrokeJoin(StrokeJoin.Round);
  return paint;
}

function fill(color: string) {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(color));
  return paint;
}

const pictures = new Map<string, SkPicture>();

/** The drawing in a 100 by 100 box. The screen and the saved photo both draw this one. */
export function stickerPicture(art: string): SkPicture {
  const known = pictures.get(art);
  if (known) return known;
  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording(Skia.XYWHRect(-10, -10, 120, 120));
  const sticker = STICKERS.find((s) => s.id === art);
  if (sticker) {
    const edge = shapePath(sticker.edge);
    canvas.drawPath(edge, fill('#FFFFFF'));
    canvas.drawPath(edge, line('#FFFFFF', EDGE * 2));
    for (const shape of sticker.shapes) {
      canvas.drawPath(shapePath(shape.d), shape.line ? line(shape.color, shape.line) : fill(shape.color));
    }
  } else {
    canvas.drawImageRectOptions(
      emojiImage(art),
      Skia.XYWHRect(0, 0, EMOJI_SIDE, EMOJI_SIDE),
      Skia.XYWHRect(0, 0, 100, 100),
      FilterMode.Linear,
      MipmapMode.Linear,
      Skia.Paint(),
    );
  }
  const picture = recorder.finishRecordingAsPicture();
  pictures.set(art, picture);
  return picture;
}

/** Where a sticker goes on a photo of this size, in its pixels. */
export function stickerPlace(s: Sticker, width: number, height: number) {
  return { x: s.pos.x * width, y: s.pos.y * height, side: (s.sizePct / 100) * Math.min(width, height) };
}

export function drawSticker(canvas: SkCanvas, s: Sticker, width: number, height: number): void {
  const { x, y, side } = stickerPlace(s, width, height);
  canvas.save();
  canvas.translate(x, y);
  canvas.rotate(s.angle, 0, 0);
  canvas.scale(side / 100, side / 100);
  canvas.translate(-50, -50);
  canvas.drawPicture(stickerPicture(s.art));
  canvas.restore();
}

const thumbs = new Map<string, string>();

/** A small picture of one of our stickers for its button. */
export function stickerThumb(id: string): string {
  const known = thumbs.get(id);
  if (known) return known;
  const SIDE = 144;
  const surface = makeCpuSurface(SIDE, SIDE);
  if (!surface) return '';
  drawSticker(surface.getCanvas(), { art: id, sizePct: 90, angle: 0, pos: { x: 0.5, y: 0.5 } }, SIDE, SIDE);
  const image = surface.makeImageSnapshot();
  const uri = `data:image/png;base64,${image.encodeToBase64()}`;
  releaseImage(image);
  thumbs.set(id, uri);
  return uri;
}

/** -180 to 180, and straight when it is almost straight. */
export function tidyAngle(degrees: number): number {
  const turned = ((((degrees + 180) % 360) + 360) % 360) - 180;
  const quarter = Math.round(turned / 90) * 90;
  return Math.abs(turned - quarter) < 3 ? (quarter === -180 ? 180 : quarter) : Math.round(turned);
}
