// Checks the BMP encoder (src/utils/bmp.ts) byte by byte against the slow, plain way of writing one.
// `npm run test:bmp`; needs Node 22.6 or newer, which can read the TypeScript file.
import { encodeBMP } from '../src/utils/bmp.ts';

function plain(rgba, width, height) {
  const row = Math.ceil((width * 3) / 4) * 4;
  const b = Buffer.alloc(54 + row * height);
  b.write('BM');
  b.writeUInt32LE(b.length, 2);
  for (const [at, value] of [[10, 54], [14, 40], [18, width], [22, height], [34, row * height], [38, 2835], [42, 2835]]) b.writeUInt32LE(value, at);
  b.writeUInt16LE(1, 26);
  b.writeUInt16LE(24, 28);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) b[54 + (height - 1 - y) * row + x * 3 + c] = rgba[(y * width + x) * 4 + 2 - c];
  return b;
}

let failed = 0;
for (const [width, height] of [[1, 1], [2, 3], [3, 2], [4, 4], [5, 7], [6, 1], [7, 5], [8, 257], [33, 600], [101, 512]]) {
  const rgba = Uint8Array.from({ length: width * height * 4 }, (_, i) => (i * 73 + (i >> 5) * 31) % 256);
  // Once with every block at the start of its memory, and once with it at an odd place.
  for (const shift of [0, 3]) {
    const readRows = (y, rows) => {
      const block = new Uint8Array(rows * width * 4 + shift).subarray(shift);
      block.set(rgba.subarray(y * width * 4, (y + rows) * width * 4));
      return block;
    };
    const same = plain(rgba, width, height).equals(encodeBMP(width, height, readRows));
    if (!same) failed++;
    console.log(`${same ? 'ok  ' : 'FAIL'} ${width}x${height}${shift ? ', shifted' : ''}`);
  }
}
process.exit(failed ? 1 : 0);
