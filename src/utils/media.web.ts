import * as ImagePicker from 'expo-image-picker';

import { Alert } from './alert';
import type { PickedImage } from './media';

export type { PickedImage };

// Only Apple devices have Safari, which can read them. So can the Android app.
const HEIC_TIP = /iPhone|iPad|Macintosh/.test(navigator.userAgent)
  ? 'Open Whisker Shutter in Safari, or pick a JPG or PNG.'
  : /Android/.test(navigator.userAgent)
    ? 'Use the Whisker Shutter app for Android, or pick a JPG or PNG.'
    : 'Pick a JPG or PNG.';

function toPicked(result: ImagePicker.ImagePickerResult): PickedImage | null {
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  if (!asset.width || !asset.height) {
    const heic = /hei[cf]/i.test(asset.mimeType ?? '') || /\.hei[cf]$/i.test(asset.fileName ?? '');
    Alert.alert(
      'Could not open this photo',
      heic
        ? `This browser can’t read HEIC photos. ${HEIC_TIP}`
        : 'This browser can’t read that file. Try a JPG, PNG or WEBP.',
    );
    return null;
  }
  return {
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
    fileName: asset.fileName,
    fileSize: asset.fileSize,
    mimeType: asset.mimeType,
  };
}

/** Pick a photo. Returns null if cancelled or if the browser can't read the file. */
export async function pickFromLibrary(): Promise<PickedImage | null> {
  try {
    return toPicked(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] }));
  } catch {
    // The browser doesn't know the file's type at all (often HEIC in Chrome).
    Alert.alert('Could not open this file', 'Try a JPG, PNG or WEBP photo.');
    return null;
  }
}

/** Phones open the camera. Computers show the file chooser instead. */
export async function pickFromCamera(): Promise<PickedImage | null> {
  return toPicked(await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] }));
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

/** A blob: uri has no name or extension, so both come from the date and the blob's type. */
async function toFile(uri: string): Promise<File> {
  const blob = await (await fetch(uri)).blob();
  const d = new Date();
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return new File([blob], `WhiskerShutter_${stamp}.${EXT[blob.type] ?? 'jpg'}`, { type: blob.type });
}

// iPadOS says it is a Mac, but no Mac has a touch screen.
const isIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);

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
  const href = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = href;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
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
