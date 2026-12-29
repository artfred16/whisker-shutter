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

/** 'jpeg', 'png', 'webp' and so on. A blob: uri has no name, but the blob knows its type. */
export async function fileType(uri: string): Promise<string> {
  return (await (await fetch(uri)).blob()).type.replace('image/', '');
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
