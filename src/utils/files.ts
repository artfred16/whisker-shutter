import { Directory, File, Paths } from 'expo-file-system';

import { crc32, ZIP_MAX_BYTES, ZIP_TOO_BIG, zipEnd, zipHeader, type ZipEntry } from './zip';

let counter = 0;
function uniqueName(ext: string): string {
  counter += 1;
  return `whiskershutter_${Date.now()}_${counter}.${ext}`;
}

/** Write raw bytes to a fresh file in the cache directory and return its file:// uri. */
export function writeCacheFile(bytes: Uint8Array, ext: string): string {
  const file = new File(Paths.cache, uniqueName(ext));
  file.create();
  file.write(bytes);
  return file.uri;
}

/** Delete a file this app made in the cache. Never call it with a photo the user picked. */
export function discardFile(uri: string): void {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // The system empties the cache when it needs the space.
  }
}

/** A finished photo and the name it is saved or shared with. */
export type NamedFile = { uri: string; name: string };

/** An empty cache folder of that name. What was in it, from an earlier time, is deleted. */
function emptyFolder(name: string): Directory {
  const folder = new Directory(Paths.cache, name);
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true });
  return folder;
}

/** Where the results of one batch go. The gallery takes a photo's name from its file. */
export function newBatchFolder(): string {
  const folder = new Directory(emptyFolder('batch'), String(Date.now()));
  folder.create();
  return folder.uri;
}

export async function keepInFolder(uri: string, folder: string, name: string): Promise<NamedFile> {
  const kept = new File(folder, name);
  await new File(uri).move(kept);
  return { uri: kept.uri, name };
}

export function discardBatch(folder: string): void {
  try {
    const dir = new Directory(folder);
    if (dir.exists) dir.delete();
  } catch {
    // Same as above.
  }
}

const PIECE = 1024 * 1024;

/**
 * One file to hand to another app: the photo itself, or a ZIP of several. It is not in the batch's
 * folder, because the other app can still be reading it when that one is deleted. `step` hears how
 * many photos are in, and returns false to stop; then the result is null.
 */
export async function fileToShare(files: NamedFile[], zipName: string, step: (done: number) => boolean): Promise<string | null> {
  const folder = emptyFolder('shared');
  if (files.length === 1) {
    const copy = new File(folder, files[0].name);
    await new File(files[0].uri).copy(copy);
    return copy.uri;
  }
  const zip = new File(folder, zipName);
  zip.create();
  const out = zip.open();
  let complete = false;
  try {
    const entries: ZipEntry[] = [];
    let at = 0;
    for (const [i, { uri, name }] of files.entries()) {
      if (!step(i)) return null;
      const entry: ZipEntry = { name, crc: 0, size: 0, offset: at };
      const header = zipHeader(entry);
      out.writeBytes(header);
      const photo = new File(uri).open();
      try {
        // In pieces, so that a big BMP is never in memory as a whole.
        for (let piece = photo.readBytes(PIECE); piece.length > 0; piece = photo.readBytes(PIECE)) {
          entry.crc = crc32(piece, entry.crc);
          entry.size += piece.length;
          if (at + header.length + entry.size > ZIP_MAX_BYTES) throw new Error(ZIP_TOO_BIG);
          out.writeBytes(piece);
          await new Promise((r) => setTimeout(r, 0)); // lets Cancel through
        }
      } finally {
        photo.close();
      }
      // The header needs the checksum, which is only known now.
      out.offset = at;
      out.writeBytes(zipHeader(entry));
      at += header.length + entry.size;
      out.offset = at;
      entries.push(entry);
    }
    if (!step(files.length)) return null;
    for (const part of zipEnd(entries, at)) out.writeBytes(part);
    complete = true;
    return zip.uri;
  } finally {
    out.close();
    if (!complete) discardFile(zip.uri);
  }
}

/** 'jpeg', 'png', 'heic' and so on, from the file's name. */
export async function fileType(uri: string): Promise<string> {
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
  return ext === 'jpg' ? 'jpeg' : ext;
}

export const readFile = (uri: string): Promise<Uint8Array> => new File(uri).bytes();

// The welcome shows once. A marker file in the document dir is enough; no extra dependency.
const seenFile = () => new File(Paths.document, 'welcome-seen');
export function hasSeenWelcome(): boolean {
  try {
    return seenFile().exists;
  } catch {
    return true; // never block the app on this
  }
}
export function markWelcomeSeen(): void {
  try {
    const f = seenFile();
    if (!f.exists) f.create();
  } catch {
    // worst case the welcome shows again next launch
  }
}
