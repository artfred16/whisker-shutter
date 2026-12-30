/**
 * Whether a PNG or WEBP has a note (EXIF) that says to turn the photo. That is rare, and not every decoder follows it:
 * Skia does for WEBP but not for PNG, and browsers the other way around. JPGs are turned the same way everywhere.
 */
export function hasTurnNote(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  const png = bytes.length > 8 && view.getUint32(0) === 0x89504e47;
  if (!png && !(bytes.length > 12 && text(0) === 'RIFF' && text(8) === 'WEBP')) return false;
  // Both are rows of blocks: a PNG's are length, name, data and checksum; a WEBP's are name, length and data.
  for (let at = png ? 8 : 12; at + 8 <= bytes.length; ) {
    const size = png ? view.getUint32(at) : view.getUint32(at + 4, true);
    if (text(png ? at + 4 : at) === (png ? 'eXIf' : 'EXIF')) return turns(bytes.subarray(at + 8, at + 8 + size));
    at += 8 + size + (png ? 4 : size % 2);
  }
  return false;
}

function turns(exif: Uint8Array): boolean {
  // Some apps put the JPG kind of beginning before it.
  const start = exif[0] === 0x45 ? 6 : 0;
  const view = new DataView(exif.buffer, exif.byteOffset + start, exif.byteLength - start);
  try {
    const little = view.getUint16(0) === 0x4949;
    const list = view.getUint32(4, little);
    for (let i = 0; i < view.getUint16(list, little); i += 1) {
      const entry = list + 2 + 12 * i;
      if (view.getUint16(entry, little) === 0x112) return view.getUint16(entry + 8, little) > 1;
    }
  } catch {
    // cut off or damaged: decoders ignore it as well
  }
  return false;
}
