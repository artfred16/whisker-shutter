import { crc32, ZIP_MAX_BYTES, ZIP_TOO_BIG, zipEnd, zipHeader, type ZipEntry } from './zip';

const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  bmp: 'image/bmp',
};

/** Browsers have no cache folder: keep the bytes in memory and return a blob: uri. */
export function writeCacheFile(bytes: Uint8Array, ext: string): string {
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: MIME[ext] ?? 'image/jpeg' });
  return URL.createObjectURL(blob);
}

/** Let go of a blob: uri this app made. */
export function discardFile(uri: string): void {
  URL.revokeObjectURL(uri);
}

/** A finished photo and the name it is saved or shared with. */
export type NamedFile = { uri: string; name: string };

const batches = new Map<string, string[]>();
let batch = 0;

/** Browsers have no folders: a batch only remembers which blobs are its own. */
export function newBatchFolder(): string {
  const folder = String(++batch);
  batches.set(folder, []);
  return folder;
}

export async function keepInFolder(uri: string, folder: string, name: string): Promise<NamedFile> {
  const files = batches.get(folder);
  if (!files) throw new Error('This batch is closed.');
  files.push(uri);
  return { uri, name };
}

export function discardBatch(folder: string): void {
  batches.get(folder)?.forEach(discardFile);
  batches.delete(folder);
}

/**
 * A ZIP of several photos. It refers to their blobs instead of copying them, so only the photo being
 * read is in memory. `step` hears how many photos are in, and returns false to stop (result: null).
 */
export async function zipPhotos(files: NamedFile[], step: (done: number) => boolean): Promise<Blob | null> {
  const parts: BlobPart[] = [];
  const entries: ZipEntry[] = [];
  let at = 0;
  for (const [i, { uri, name }] of files.entries()) {
    if (!step(i)) return null;
    const blob = await (await fetch(uri)).blob();
    const crc = crc32(new Uint8Array(await blob.arrayBuffer()));
    const entry: ZipEntry = { name, crc, size: blob.size, offset: at };
    const header = zipHeader(entry);
    at += header.length + blob.size;
    if (at > ZIP_MAX_BYTES) throw new Error(ZIP_TOO_BIG);
    parts.push(header as Uint8Array<ArrayBuffer>, blob);
    entries.push(entry);
  }
  if (!step(files.length)) return null;
  return new Blob([...parts, ...(zipEnd(entries, at) as Uint8Array<ArrayBuffer>[])], { type: 'application/zip' });
}

/** 'jpeg', 'png', 'webp' and so on. A blob: uri has no name, but the blob knows its type. */
export async function fileType(uri: string): Promise<string> {
  return (await (await fetch(uri)).blob()).type.replace('image/', '');
}

export async function readFile(uri: string): Promise<Uint8Array> {
  return new Uint8Array(await (await fetch(uri)).arrayBuffer());
}

const SEEN_KEY = 'whisker-shutter:welcome-seen';
export function hasSeenWelcome(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== null;
  } catch {
    return true; // storage blocked (private mode): don't show the welcome every time
  }
}
export function markWelcomeSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // worst case the welcome shows again next visit
  }
}
