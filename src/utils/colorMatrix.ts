/**
 * 4x5 color matrices (row-major, 20 values) following Skia / SVG feColorMatrix
 * semantics. Components and the translation column are in the [0, 1] range.
 */
export type Matrix = number[];

export const IDENTITY: Matrix = [
  1, 0, 0, 0, 0,
  0, 1, 0, 0, 0,
  0, 0, 1, 0, 0,
  0, 0, 0, 1, 0,
];

/** Multiply two 4x5 matrices as if they were 5x5 (last row 0,0,0,0,1). Applies b, then a. */
export function multiply(a: Matrix, b: Matrix): Matrix {
  const out = new Array(20).fill(0);
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 5; col += 1) {
      let sum = 0;
      for (let k = 0; k < 4; k += 1) {
        sum += a[row * 5 + k] * b[k * 5 + col];
      }
      // The 5th (translation) column of `b` contributes through a's translation term.
      if (col === 4) sum += a[row * 5 + 4];
      out[row * 5 + col] = sum;
    }
  }
  return out;
}

export function combine(matrices: Matrix[]): Matrix {
  return matrices.reduce((acc, m) => multiply(m, acc), IDENTITY);
}

/** Multiplicative brightness. factor 1 = unchanged. */
export function brightness(factor: number): Matrix {
  return [
    factor, 0, 0, 0, 0,
    0, factor, 0, 0, 0,
    0, 0, factor, 0, 0,
    0, 0, 0, 1, 0,
  ];
}

/** Contrast around 0.5 midpoint. factor 1 = unchanged. */
export function contrast(factor: number): Matrix {
  const t = 0.5 * (1 - factor);
  return [
    factor, 0, 0, 0, t,
    0, factor, 0, 0, t,
    0, 0, factor, 0, t,
    0, 0, 0, 1, 0,
  ];
}

/** Luminance-preserving saturation. s=1 unchanged, 0 = grayscale, >1 boosted. */
export function saturation(s: number): Matrix {
  const lr = 0.213;
  const lg = 0.715;
  const lb = 0.072;
  const sr = (1 - s) * lr;
  const sg = (1 - s) * lg;
  const sb = (1 - s) * lb;
  return [
    sr + s, sg, sb, 0, 0,
    sr, sg + s, sb, 0, 0,
    sr, sg, sb + s, 0, 0,
    0, 0, 0, 1, 0,
  ];
}

/** Warmth: positive pushes toward orange, negative toward blue. w in ~[-0.2, 0.2]. */
export function warmth(w: number): Matrix {
  return [
    1, 0, 0, 0, w,
    0, 1, 0, 0, 0,
    0, 0, 1, 0, -w,
    0, 0, 0, 1, 0,
  ];
}

export type Adjustments = {
  brightness: number; // -100..100
  contrast: number; // -100..100
  saturation: number; // -100..100
  warmth: number; // -100..100
};

export const NEUTRAL: Adjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
};

/** Turn the slider-space adjustments into a single composed color matrix. */
export function toMatrix(adj: Adjustments): Matrix {
  return combine([
    brightness(1 + (adj.brightness / 100) * 0.5),
    contrast(1 + (adj.contrast / 100) * 0.5),
    saturation(1 + adj.saturation / 100),
    warmth((adj.warmth / 100) * 0.15),
  ]);
}

export const PRESETS: { key: string; label: string; adj: Adjustments }[] = [
  { key: 'none', label: 'Original', adj: NEUTRAL },
  { key: 'vivid', label: 'Vivid', adj: { brightness: 4, contrast: 22, saturation: 35, warmth: 0 } },
  { key: 'mono', label: 'Mono', adj: { brightness: 0, contrast: 12, saturation: -100, warmth: 0 } },
  { key: 'warm', label: 'Warm', adj: { brightness: 6, contrast: 6, saturation: 8, warmth: 55 } },
  { key: 'cool', label: 'Cool', adj: { brightness: 2, contrast: 6, saturation: 6, warmth: -55 } },
  { key: 'fade', label: 'Fade', adj: { brightness: 8, contrast: -28, saturation: -22, warmth: 12 } },
];
