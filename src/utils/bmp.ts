/** A block of whole rows, top to bottom, as 4 bytes per pixel: red, green, blue and one that is left out. */
type ReadRows = (y: number, rows: number) => Uint8Array;

const HEADER = 14 + 40;
const ROWS_AT_ONCE = 256;

/**
 * Minimal 24-bit BMP encoder.
 *
 * No React Native image library can *encode* BMP, but the format is trivial:
 * a 14-byte file header + 40-byte DIB header + bottom-up rows of BGR pixels,
 * each row padded to a multiple of 4 bytes.
 *
 * Phones run this without a compiler, so every step inside the loop counts: it turns 4 pixels
 * (4 words) into 3 words at a time instead of copying 12 single bytes. Rows are read in blocks, so
 * the photo is never in memory twice here.
 */
export function encodeBMP(width: number, height: number, readRows: ReadRows): Uint8Array {
  const rowSize = Math.floor((24 * width + 31) / 32) * 4; // padded row length in bytes
  const fileSize = HEADER + rowSize * height;
  const bytes = new Uint8Array(fileSize);
  const view = new DataView(bytes.buffer);

  // --- BITMAPFILEHEADER (14 bytes) ---
  view.setUint8(0, 0x42); // 'B'
  view.setUint8(1, 0x4d); // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true); // reserved
  view.setUint32(10, HEADER, true); // pixel data offset

  // --- BITMAPINFOHEADER (40 bytes) ---
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // positive => bottom-up
  view.setUint16(26, 1, true); // color planes
  view.setUint16(28, 24, true); // bits per pixel
  view.setUint32(30, 0, true); // BI_RGB, no compression
  view.setUint32(34, rowSize * height, true);
  view.setInt32(38, 2835, true); // 72 DPI horizontal
  view.setInt32(42, 2835, true); // 72 DPI vertical
  view.setUint32(46, 0, true); // colors in palette
  view.setUint32(50, 0, true); // important colors

  const rowWords = rowSize / 4;
  const whole = width - (width % 4);
  for (let y = 0; y < height; y += ROWS_AT_ONCE) {
    const rows = Math.min(ROWS_AT_ONCE, height - y);
    const read = readRows(y, rows);
    const src = new Uint32Array(read.byteOffset % 4 ? read.slice().buffer : read.buffer, read.byteOffset % 4 ? 0 : read.byteOffset, width * rows);
    const block = new Uint32Array(rowWords * rows);
    for (let row = 0; row < rows; row += 1) {
      let s = row * width;
      let d = (rows - 1 - row) * rowWords; // BMP stores rows bottom-to-top
      // Each pixel is the word 0x??BBGGRR, and goes out as the bytes BB GG RR.
      for (const end = s + whole; s < end; s += 4, d += 3) {
        const p = src[s];
        const q = src[s + 1];
        const r = src[s + 2];
        const t = src[s + 3];
        block[d] = ((p >>> 16) & 0xff) | (p & 0xff00) | ((p & 0xff) << 16) | ((q << 8) & 0xff000000);
        block[d + 1] = ((q >>> 8) & 0xff) | ((q & 0xff) << 8) | (r & 0xff0000) | ((r & 0xff00) << 16);
        block[d + 2] = (r & 0xff) | ((t >>> 8) & 0xff00) | ((t & 0xff00) << 8) | (t << 24);
      }
      // The last 1 to 3 pixels. What is left of the row stays 0 (padding).
      const left = width - whole;
      if (left > 0) {
        const p = src[s];
        const q = left > 1 ? src[s + 1] : 0;
        const r = left > 2 ? src[s + 2] : 0;
        block[d] = ((p >>> 16) & 0xff) | (p & 0xff00) | ((p & 0xff) << 16) | ((q << 8) & 0xff000000);
        if (left > 1) block[d + 1] = ((q >>> 8) & 0xff) | ((q & 0xff) << 8) | (r & 0xff0000) | ((r & 0xff00) << 16);
        if (left > 2) block[d + 2] = r & 0xff;
      }
    }
    bytes.set(new Uint8Array(block.buffer), HEADER + (height - y - rows) * rowSize);
  }
  return bytes;
}
