/**
 * Just enough of the ZIP format to put finished photos in one file. They are stored as they are:
 * photos are compressed already. Names are UTF-8.
 */
export type ZipEntry = { name: string; crc: number; size: number; offset: number };

/** Sizes and offsets are 4 bytes in a plain ZIP. */
export const ZIP_MAX_BYTES = 0xffffffff;
export const ZIP_TOO_BIG = 'These photos are too big for one ZIP file (4 GB). Try fewer photos or a smaller size.';

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

/** Pass the last result back in to continue with the next piece of a file. */
export function crc32(bytes: Uint8Array, crc = 0): number {
  let c = ~crc;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

/** [value, how many bytes it takes], least significant byte first. */
function pack(fields: [number, number][], tail: Uint8Array = new Uint8Array(0)): Uint8Array {
  const length = fields.reduce((sum, [, size]) => sum + size, 0);
  const out = new Uint8Array(length + tail.length);
  const view = new DataView(out.buffer);
  let at = 0;
  for (const [value, size] of fields) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  out.set(tail, at);
  return out;
}

/** What the header in front of a file and its line in the list at the end have in common. */
function shared({ crc, size }: ZipEntry, name: Uint8Array): [number, number][] {
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const day = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  // Version 2.0, names in UTF-8, not compressed.
  return [[20, 2], [0x0800, 2], [0, 2], [time, 2], [day, 2], [crc, 4], [size, 4], [size, 4], [name.length, 2], [0, 2]];
}

/** Goes in front of the file's own bytes. Its length depends only on the name. */
export function zipHeader(entry: ZipEntry): Uint8Array {
  const name = new TextEncoder().encode(entry.name);
  return pack([[0x04034b50, 4], ...shared(entry, name)], name);
}

/** The list of files that ends the ZIP. `start` is where it begins. */
export function zipEnd(entries: ZipEntry[], start: number): Uint8Array[] {
  const lines = entries.map((e) => {
    const name = new TextEncoder().encode(e.name);
    // "Made on Unix", and a normal file there (rw-r--r--): the unzip command garbles é and 日 without it.
    return pack([[0x02014b50, 4], [0x0314, 2], ...shared(e, name), [0, 2], [0, 2], [0, 2], [0o100644 * 0x10000, 4], [e.offset, 4]], name);
  });
  const size = lines.reduce((sum, l) => sum + l.length, 0);
  return [...lines, pack([[0x06054b50, 4], [0, 2], [0, 2], [entries.length, 2], [entries.length, 2], [size, 4], [start, 4], [0, 2]])];
}
