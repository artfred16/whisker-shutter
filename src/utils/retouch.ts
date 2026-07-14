import {
  Skia,
  TileMode,
  FilterMode,
  MipmapMode,
  BlendMode,
  PaintStyle,
  StrokeCap,
  StrokeJoin,
  type SkImage,
  type SkPath,
} from '@shopify/react-native-skia';
import type { Size } from './geometry';
import { saveSkImage } from './skia';

export type Point = { x: number; y: number };
export type StrokeKind = 'mask' | 'pen';
export type Stroke = {
  kind: StrokeKind;
  points: Point[];
  width: number;
  color: string;
};
export type BrushEffect = 'blur' | 'pixelate';

/** Build a Skia stroke path from points, scaling each by (sx, sy). */
export function buildPath(points: Point[], sx = 1, sy = 1): SkPath {
  const path = Skia.Path.Make();
  if (points.length === 0) return path;
  const p0 = points[0];
  path.moveTo(p0.x * sx, p0.y * sy);
  if (points.length === 1) {
    // A tap: draw a hairline so the round cap renders a dot.
    path.lineTo(p0.x * sx + 0.1, p0.y * sy + 0.1);
    return path;
  }
  for (let i = 1; i < points.length; i += 1) {
    path.lineTo(points[i].x * sx, points[i].y * sy);
  }
  return path;
}

/** Full-image gaussian blur. */
export function makeBlurImage(base: SkImage, sigma: number): SkImage {
  const w = base.width();
  const h = base.height();
  const surface = Skia.Surface.MakeOffscreen(w, h);
  if (!surface) return base;
  const canvas = surface.getCanvas();
  const paint = Skia.Paint();
  paint.setImageFilter(Skia.ImageFilter.MakeBlur(sigma, sigma, TileMode.Clamp));
  canvas.drawImage(base, 0, 0, paint);
  surface.flush();
  return surface.makeImageSnapshot();
}

/** Full-image mosaic/pixelation via downscale + nearest-neighbour upscale. */
export function makePixelImage(base: SkImage, block: number): SkImage {
  const w = base.width();
  const h = base.height();
  const sw = Math.max(1, Math.round(w / block));
  const sh = Math.max(1, Math.round(h / block));
  const small = Skia.Surface.MakeOffscreen(sw, sh);
  if (!small) return base;
  small
    .getCanvas()
    .drawImageRect(base, Skia.XYWHRect(0, 0, w, h), Skia.XYWHRect(0, 0, sw, sh), Skia.Paint());
  small.flush();
  const smallImg = small.makeImageSnapshot();

  const full = Skia.Surface.MakeOffscreen(w, h);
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
  return full.makeImageSnapshot();
}

export function makeEffectImage(base: SkImage, effect: BrushEffect, amount: number): SkImage {
  return effect === 'blur' ? makeBlurImage(base, amount) : makePixelImage(base, amount);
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

  const surface = Skia.Surface.MakeOffscreen(w, h);
  if (!surface) throw new Error('Could not allocate a canvas for this image.');
  const canvas = surface.getCanvas();

  canvas.drawImage(base, 0, 0);

  const maskStrokes = strokes.filter((s) => s.kind === 'mask');
  if (maskStrokes.length > 0) {
    canvas.saveLayer();
    canvas.drawImage(effectImage, 0, 0);
    const maskPaint = Skia.Paint();
    maskPaint.setBlendMode(BlendMode.DstIn);
    maskPaint.setStyle(PaintStyle.Stroke);
    maskPaint.setStrokeCap(StrokeCap.Round);
    maskPaint.setStrokeJoin(StrokeJoin.Round);
    maskPaint.setColor(Skia.Color('white'));
    for (const st of maskStrokes) {
      maskPaint.setStrokeWidth(st.width * sx);
      canvas.drawPath(buildPath(st.points, sx, sy), maskPaint);
    }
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
  return saveSkImage(surface.makeImageSnapshot(), 'png');
}
