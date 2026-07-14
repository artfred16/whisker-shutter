/**
 * Minimal 24-bit BMP encoder.
 *
 * No React Native image library can *encode* BMP, but the format is trivial:
 * a 14-byte file header + 40-byte DIB header + bottom-up rows of BGR pixels,
 * each row padded to a multiple of 4 bytes. We feed it raw RGBA pixels
 * (from Skia's readPixels) and drop the alpha channel.
 */
export function encodeBMP(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const rowSize = Math.floor((24 * width + 31) / 32) * 4; // padded row length in bytes
  const pixelArraySize = rowSize * height;
  const fileHeaderSize = 14;
  const dibHeaderSize = 40;
  const offset = fileHeaderSize + dibHeaderSize;
  const fileSize = offset + pixelArraySize;

  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // --- BITMAPFILEHEADER (14 bytes) ---
  view.setUint8(0, 0x42); // 'B'
  view.setUint8(1, 0x4d); // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true); // reserved
  view.setUint32(10, offset, true); // pixel data offset

  // --- BITMAPINFOHEADER (40 bytes) ---
  view.setUint32(14, dibHeaderSize, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // positive => bottom-up
  view.setUint16(26, 1, true); // color planes
  view.setUint16(28, 24, true); // bits per pixel
  view.setUint32(30, 0, true); // BI_RGB, no compression
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, 2835, true); // 72 DPI horizontal
  view.setInt32(42, 2835, true); // 72 DPI vertical
  view.setUint32(46, 0, true); // colors in palette
  view.setUint32(50, 0, true); // important colors

  // --- Pixel array: bottom-up, BGR, padded rows ---
  for (let y = 0; y < height; y += 1) {
    const srcRow = y * width * 4;
    // BMP stores rows bottom-to-top.
    const destRow = offset + (height - 1 - y) * rowSize;
    for (let x = 0; x < width; x += 1) {
      const src = srcRow + x * 4;
      const dest = destRow + x * 3;
      bytes[dest] = rgba[src + 2]; // B
      bytes[dest + 1] = rgba[src + 1]; // G
      bytes[dest + 2] = rgba[src]; // R
    }
    // remaining bytes in the row are already 0 (padding)
  }

  return bytes;
}
