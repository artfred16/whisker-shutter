const COLOR_NAMES: Record<string, string> = {
  '#ff5d5d': 'Red',
  '#ffbe4f': 'Yellow',
  '#3ecf8e': 'Green',
  '#4f8cff': 'Blue',
  '#b98cff': 'Purple',
  '#ffffff': 'White',
  '#111111': 'Black',
};

/** What screen readers say for one of the ready-made pen and text colors. */
export function colorLabel(hex: string): string {
  return `${COLOR_NAMES[hex.toLowerCase()] ?? hex} color`;
}

/** Parse a #rgb or #rrggbb hex string into HSL (h 0-360, s/l 0-100). */
export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  let c = (hex || '').replace('#', '').trim();
  if (c.length === 3) {
    c = c
      .split('')
      .map((x) => x + x)
      .join('');
  }
  const r = parseInt(c.slice(0, 2), 16) / 255;
  const g = parseInt(c.slice(2, 4), 16) / 255;
  const b = parseInt(c.slice(4, 6), 16) / 255;
  if ([r, g, b].some((v) => Number.isNaN(v))) return { h: 0, s: 0, l: 50 };
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = (((g - b) / d) % 6 + 6) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

/** Convert HSL (h 0-360, s/l 0-100) to a #rrggbb hex string. */
export function hslToHex(h: number, s: number, l: number): string {
  const sN = s / 100;
  const lN = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sN * Math.min(lN, 1 - lN);
  const f = (n: number) => lN - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x: number) =>
    Math.round(255 * x)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}
