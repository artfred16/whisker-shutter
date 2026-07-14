export type Size = { width: number; height: number };

/**
 * Largest box with aspect ratio `ratio` (width / height) that fits inside
 * boxW x boxH (contain), optionally inset by `pad` on every side.
 */
export function fitContain(ratio: number, boxW: number, boxH: number, pad = 0): Size {
  const availW = Math.max(0, boxW - pad * 2);
  const availH = Math.max(0, boxH - pad * 2);
  if (availW <= 0 || availH <= 0 || ratio <= 0) return { width: 0, height: 0 };
  let width = availW;
  let height = width / ratio;
  if (height > availH) {
    height = availH;
    width = height * ratio;
  }
  return { width, height };
}

export function clamp(value: number, min: number, max: number): number {
  'worklet';
  return Math.min(max, Math.max(min, value));
}
