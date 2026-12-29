import { File, Paths } from 'expo-file-system';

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

/** 'jpeg', 'png', 'heic' and so on, from the file's name. */
export async function fileType(uri: string): Promise<string> {
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
  return ext === 'jpg' ? 'jpeg' : ext;
}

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
