import {
  Skia,
  TileMode,
  FilterMode,
  MipmapMode,
  ClipOp,
  PaintStyle,
  StrokeCap,
  StrokeJoin,
  type SkImage,
  type SkPath,
} from '@shopify/react-native-skia';
import type { Size } from './geometry';
import { saveSurface } from './skia';
import { EFFECT_PREVIEW_SIDE, makeOffscreen, portable, releaseImage } from './surface';

export type Point = { x: number; y: number };
export type StrokeKind = 'mask' | 'pen';
export type Stroke = {
  kind: StrokeKind;
  points: Point[];
  width: number;
  color: string;
};
export type BrushEffect = 'blur' | 'pixelate';

/** The same strokes on a preview of another size. */
export function scaleStrokes(strokes: Stroke[], by: number): Stroke[] {
  return strokes.map((s) => ({
    ...s,
    width: s.width * by,
    points: s.points.map((p) => ({ x: p.x * by, y: p.y * by })),
  }));
}

/** Build a Skia stroke path from points, scaling each by (sx, sy). */
export function buildPath(points: Point[], sx = 1, sy = 1): SkPath {
  // PathBuilder replaces the deprecated mutable SkPath.moveTo/lineTo (Skia 2.6+).
  const b = Skia.PathBuilder.Make();
  if (points.length === 0) return b.build();
  const p0 = points[0];
  b.moveTo(p0.x * sx, p0.y * sy);
  if (points.length === 1) {
    // A tap: draw a hairline so the round cap renders a dot.
    b.lineTo(p0.x * sx + 0.1, p0.y * sy + 0.1);
    return b.build();
  }
  for (let i = 1; i < points.length; i += 1) {
    b.lineTo(points[i].x * sx, points[i].y * sy);
  }
  return b.build();
}

/**
 * Build a single fill path covering all mask brush strokes (each polyline
 * converted to its stroked outline). Used as a clip so the effect image shows
 * ONLY inside the brushed region — reliable, unlike declarative Mask/DstIn.
 */
export function buildMaskClip(strokes: Stroke[], sx = 1, sy = 1): SkPath {
  const b = Skia.PathBuilder.Make();
  for (const st of strokes) {
    const outline = Skia.Path.Stroke(buildPath(st.points, sx, sy), {
      width: st.width * sx,
      cap: StrokeCap.Round,
      join: StrokeJoin.Round,
    });
    if (outline) b.addPath(outline);
  }
  return b.build();
}

/** Full-image gaussian blur. */
export function makeBlurImage(base: SkImage, sigma: number): SkImage {
  const w = base.width();
  const h = base.height();
  const surface = makeOffscreen(w, h);
  if (!surface) return base;
  const canvas = surface.getCanvas();
  const paint = Skia.Paint();
  paint.setImageFilter(Skia.ImageFilter.MakeBlur(sigma, sigma, TileMode.Clamp));
  canvas.drawImage(base, 0, 0, paint);
  surface.flush();
  return portable(surface.makeImageSnapshot());
}

/** Full-image mosaic/pixelation via downscale + nearest-neighbour upscale. */
export function makePixelImage(base: SkImage, block: number): SkImage {
  const w = base.width();
  const h = base.height();
  const sw = Math.max(1, Math.round(w / block));
  const sh = Math.max(1, Math.round(h / block));
  const small = makeOffscreen(sw, sh);
  if (!small) return base;
  small
    .getCanvas()
    .drawImageRect(base, Skia.XYWHRect(0, 0, w, h), Skia.XYWHRect(0, 0, sw, sh), Skia.Paint());
  small.flush();
  // Portable so the nearest-neighbour upscale into `full` (a different surface)
  // reads real pixels rather than an unbound texture.
  const smallImg = portable(small.makeImageSnapshot());

  const full = makeOffscreen(w, h);
  if (!full) return smallImg;
  full
    .getCanvas()
    .drawImageRectOptions(
      smallImg,
      Skia.XYWHRect(0, 0, sw, sh),
      Skia.XYWHRect(0, 0, w, h),
      FilterMode.Nearest,
      MipmapMode.None,
      Skia.Paint(),
    );
  full.flush();
  releaseImage(smallImg);
  return portable(full.makeImageSnapshot());
}

export function makeEffectImage(base: SkImage, effect: BrushEffect, amount: number): SkImage {
  return effect === 'blur' ? makeBlurImage(base, amount) : makePixelImage(base, amount);
}

/** The effect to show while painting. It looks the same, but can be smaller than the photo. */
export function makeEffectPreview(base: SkImage, effect: BrushEffect, amount: number): SkImage {
  const w = base.width();
  const h = base.height();
  const by = EFFECT_PREVIEW_SIDE / Math.max(w, h);
  const small = by < 1 ? makeOffscreen(Math.round(w * by), Math.round(h * by)) : null;
  if (!small) return makeEffectImage(base, effect, amount);
  const sw = Math.round(w * by);
  const sh = Math.round(h * by);
  small
    .getCanvas()
    .drawImageRectOptions(
      base,
      Skia.XYWHRect(0, 0, w, h),
      Skia.XYWHRect(0, 0, sw, sh),
      FilterMode.Linear,
      MipmapMode.None,
      Skia.Paint(),
    );
  small.flush();
  const smallImg = portable(small.makeImageSnapshot());
  const result = makeEffectImage(smallImg, effect, amount * by);
  if (result !== smallImg) releaseImage(smallImg);
  return result;
}

/**
 * Composite the final image at full resolution:
 * base -> masked effect (only where the user brushed) -> pen strokes on top.
 * `display` is the on-screen size the strokes were captured in.
 */
export function renderRetouch(
  base: SkImage,
  effectImage: SkImage,
  display: Size,
  strokes: Stroke[],
): string {
  const w = base.width();
  const h = base.height();
  const sx = w / display.width;
  const sy = h / display.height;

  const surface = makeOffscreen(w, h);
  if (!surface) throw new Error('Could not allocate a canvas for this image.');
  const canvas = surface.getCanvas();

  canvas.drawImage(base, 0, 0);

  const maskStrokes = strokes.filter((s) => s.kind === 'mask');
  if (maskStrokes.length > 0) {
    // Clip the effect image to the brushed region — identical to the live preview.
    canvas.save();
    canvas.clipPath(buildMaskClip(maskStrokes, sx, sy), ClipOp.Intersect, true);
    // Scale the effect image to fill (handles the rare case where the effect
    // surface fell back to a smaller image).
    canvas.drawImageRect(
      effectImage,
      Skia.XYWHRect(0, 0, effectImage.width(), effectImage.height()),
      Skia.XYWHRect(0, 0, w, h),
      Skia.Paint(),
    );
    canvas.restore();
  }

  for (const st of strokes.filter((s) => s.kind === 'pen')) {
    const paint = Skia.Paint();
    paint.setStyle(PaintStyle.Stroke);
    paint.setStrokeCap(StrokeCap.Round);
    paint.setStrokeJoin(StrokeJoin.Round);
    paint.setStrokeWidth(st.width * sx);
    paint.setColor(Skia.Color(st.color));
    canvas.drawPath(buildPath(st.points, sx, sy), paint);
  }

  surface.flush();
  return saveSurface(surface, 'png');
}
