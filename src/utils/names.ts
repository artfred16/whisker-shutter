import type { EncodeFormat } from './skia';

const EXT: Record<EncodeFormat, string> = { jpeg: 'jpg', png: 'png', webp: 'webp', bmp: 'bmp' };
const PHOTO_EXT = /\.(jpe?g|jfif|png|webp|bmp|gif|hei[cf]|avif|tiff?|dng)$/i;
/** Phones allow 255 bytes for a whole file name. */
const MAX_BYTES = 200;

function baseOf(name: string | null | undefined, index: number): string {
  let base = (name ?? '')
    .replace(PHOTO_EXT, '')
    // Not allowed in file names on one system or another.
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '');
  while (new TextEncoder().encode(base).length > MAX_BYTES) base = [...base].slice(0, -1).join('');
  return base || `Photo ${index + 1}`;
}

/**
 * The names of the converted photos: the original ones with the new extension. When two would be the
 * same (IMG_1.heic and IMG_1.png), the later one gets a number: IMG_1 (2).jpg.
 */
export function outputNames(originals: (string | null | undefined)[], format: EncodeFormat): string[] {
  const bases = originals.map(baseOf);
  const key = (base: string) => base.normalize('NFC').toLowerCase(); // iPhones and Macs see these as the same
  const taken = new Set<string>();
  // Names that need no number go first, so that a number never takes the name of another photo.
  const first = bases.map((base) => !taken.has(key(base)) && !!taken.add(key(base)));
  return bases.map((base, i) => {
    let name = base;
    for (let n = 2; !first[i] && taken.has(key(name)); n++) name = `${base} (${n})`;
    taken.add(key(name));
    return `${name}.${EXT[format]}`;
  });
}
