import { Alert } from './alert';
import { zipPhotos, type NamedFile } from './files.web';
import type { PickedImage, SaveOutcome } from './media';

export type { PickedImage };

// iPadOS says it is a Mac, but no Mac has a touch screen.
const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

const looksHeic = (photo: Pick<PickedImage, 'mimeType' | 'fileName'>) =>
  /hei[cf]/i.test(photo.mimeType ?? '') || /\.hei[cf]$/i.test(photo.fileName ?? '');

// Only Apple devices have Safari, which can read them. So can the Android app.
const HEIC_TIP = /iPhone|iPad|Macintosh/.test(navigator.userAgent)
  ? 'Open Whisker Shutter in Safari, or pick a JPG or PNG.'
  : /Android/.test(navigator.userAgent)
    ? 'Use the Whisker Shutter app for Android, or pick a JPG or PNG.'
    : 'Pick a JPG or PNG.';

/** Why the browser could not open a photo. */
export function unreadableReason(photo: Pick<PickedImage, 'mimeType' | 'fileName'>): string {
  return looksHeic(photo) ? `This browser can’t read HEIC photos. ${HEIC_TIP}` : 'This browser can’t read that file. Try a JPG, PNG or WEBP.';
}

/**
 * Asks for files. Expo's own picker opens all of them at once to measure them, and gives none when the browser
 * doesn't know one's type (often HEIC), so this one only takes them.
 */
function chooseFiles(more: { multiple?: boolean; camera?: boolean }): Promise<File[] | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    // Computers may not count HEIC as a photo. Phones do, and an iPhone asked for HEIC no longer makes a JPG of it.
    input.accept = isIOS() || navigator.userAgent.includes('Android') ? 'image/*' : 'image/*,.heic,.heif';
    input.multiple = more.multiple ?? false;
    if (more.camera) input.setAttribute('capture', 'camera');
    input.style.display = 'none';
    const done = () => {
      const files = [...(input.files ?? [])];
      input.remove();
      resolve(files.length ? files : null);
    };
    input.addEventListener('change', done);
    input.addEventListener('cancel', done);
    document.body.appendChild(input);
    input.click();
  });
}

const picked = (f: File): PickedImage => ({
  uri: URL.createObjectURL(f),
  width: 0,
  height: 0,
  fileName: f.name,
  fileSize: f.size,
  mimeType: f.type || (looksHeic({ fileName: f.name }) ? 'image/heic' : null),
});

/** Its size, upright, or null when the browser can't read it. */
function measure(uri: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth && image.naturalHeight ? { width: image.naturalWidth, height: image.naturalHeight } : null);
    image.onerror = () => resolve(null);
    image.src = uri;
  });
}

/** Finds out the photo's size. Throws when the browser can't open the photo. */
export async function openPhoto(photo: PickedImage): Promise<PickedImage> {
  const size = await measure(photo.uri);
  if (!size) throw new Error('Not a photo this browser can read.');
  return { ...photo, ...size };
}

async function pickOne(camera: boolean): Promise<PickedImage | null> {
  const files = await chooseFiles({ camera });
  if (!files) return null;
  const photo = picked(files[0]);
  try {
    return await openPhoto(photo);
  } catch {
    Alert.alert('Could not open this photo', unreadableReason(photo));
    return null;
  }
}

/** Pick a photo. Returns null if cancelled or if the browser can't read the file. */
export const pickFromLibrary = () => pickOne(false);

/** Phones open the camera. Computers show the file chooser instead. */
export const pickFromCamera = () => pickOne(true);

/** Pick several photos. They are only opened when they are converted, so their sizes are 0 until then. */
export async function pickSeveralFromLibrary(): Promise<PickedImage[] | null> {
  return (await chooseFiles({ multiple: true }))?.map(picked) ?? null;
}

/** Browsers give the real names. Only Android's photo picker hides them. */
export const namesAreHidden = (_photos: PickedImage[]) => false;
export async function findNames(_photos: PickedImage[]): Promise<PickedImage[] | null> {
  return null;
}

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/bmp': 'bmp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/avif': 'avif',
};

const pad = (n: number) => String(n).padStart(2, '0');

function stampedName(): string {
  const d = new Date();
  return `WhiskerShutter_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/** A blob: uri has no name or extension, so without a name both come from the date and the blob's type. */
async function toFile(uri: string, name?: string): Promise<File> {
  const blob = await (await fetch(uri)).blob();
  return new File([blob], name ?? `${stampedName()}.${EXT[blob.type] ?? 'jpg'}`, { type: blob.type });
}

function download(file: File): void {
  const href = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = href;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

/**
 * Browsers can't write to the photo library, so the image is downloaded. On iPhone and iPad
 * a download goes to Files, so the share sheet opens instead: its "Save Image" puts it in Photos.
 */
export async function saveToLibrary(uri: string): Promise<string | null> {
  const file = await toFile(uri);
  if (isIOS() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return null; // the sheet confirms it
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return null;
      // A slow render can outlast the tap that allows sharing: download it.
    }
  }
  download(file);
  return 'Your image was downloaded.';
}

/** Open the share sheet, which on phones also has "Save Image". */
export async function shareImage(uri: string): Promise<void> {
  const file = await toFile(uri);
  if (!navigator.canShare?.({ files: [file] })) {
    Alert.alert('Sharing unavailable', 'This browser can’t share images. Download it instead.');
    return;
  }
  try {
    await navigator.share({ files: [file] });
  } catch (e) {
    if ((e as Error)?.name !== 'AbortError') throw e; // closing the sheet is not an error
  }
}

/**
 * Several photos are downloaded as one ZIP: browsers ask before a page may download more than one
 * file, or drop the rest without a word. On iPhone and iPad the share sheet's "Save Images" puts
 * them in Photos, so that opens instead.
 */
export async function saveSeveral(files: NamedFile[], step: (done: number) => boolean): Promise<SaveOutcome | null> {
  const outcome = (message: string | null) => ({ saved: files, failed: [], message });
  if (isIOS()) {
    const photos = await Promise.all(files.map((f) => toFile(f.uri, f.name)));
    if (navigator.canShare?.({ files: photos })) {
      try {
        await navigator.share({ files: photos });
        return outcome(null);
      } catch (e) {
        if ((e as Error)?.name === 'AbortError') return null;
        // Too many for the share sheet: download them.
      }
    }
  }
  if (files.length === 1) {
    download(await toFile(files[0].uri, files[0].name));
    return outcome('Your photo was downloaded.');
  }
  const zip = await zipPhotos(files, step);
  if (!zip) return null;
  download(new File([zip], `${stampedName()}.zip`, { type: zip.type }));
  return outcome(`Your ${files.length} photos were downloaded in one ZIP file.`);
}

/** Open the share sheet with all the photos. */
export async function shareSeveral(files: NamedFile[], _step: (done: number) => boolean): Promise<void> {
  const photos = await Promise.all(files.map((f) => toFile(f.uri, f.name)));
  if (!navigator.canShare?.({ files: photos })) {
    Alert.alert('Sharing unavailable', 'This browser can’t share these photos. Download them instead.');
    return;
  }
  try {
    await navigator.share({ files: photos });
  } catch (e) {
    const name = (e as Error)?.name;
    if (name === 'AbortError') return; // closing the sheet is not an error
    // Chrome takes at most 10 files.
    if (name === 'NotAllowedError') throw new Error('This browser can’t share this many photos at once. Download them instead.');
    throw e;
  }
}
