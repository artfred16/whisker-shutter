import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Linking, Platform } from 'react-native';

import { Alert } from './alert';
import { fileToShare, type NamedFile } from './files';

export type PickedImage = {
  uri: string;
  width: number;
  height: number;
  fileName?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
};

function toPicked(asset: ImagePicker.ImagePickerAsset): PickedImage {
  return {
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
    fileName: asset.fileName,
    fileSize: asset.fileSize,
    mimeType: asset.mimeType,
  };
}

/** Prompt the user to open Settings when a permission was permanently denied. */
function permissionDeniedAlert(what: string) {
  Alert.alert(
    'Permission needed',
    `Whisker Shutter needs ${what} to continue. You can enable it in Settings.`,
    [
      { text: 'Not now', style: 'cancel' },
      { text: 'Open Settings', onPress: () => Linking.openSettings() },
    ],
  );
}

/** Pick an image from the photo library. Returns null if cancelled/denied. */
export async function pickFromLibrary(): Promise<PickedImage | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    permissionDeniedAlert('access to your photos');
    return null;
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    exif: false,
    allowsMultipleSelection: false,
  });
  if (result.canceled || result.assets.length === 0) return null;
  return toPicked(result.assets[0]);
}

/**
 * Android's photo picker needs no permission, but gives its own number for a photo instead of its
 * name ("1000000018.jpg"). For photos on the phone that number is also the photo's id in the
 * gallery, which knows the name once the app may see the photos.
 */
const pickerNumber = (photo: PickedImage) =>
  Platform.OS === 'android' ? photo.fileName?.match(/^(\d+)\.\w+$/)?.[1] : undefined;

export const namesAreHidden = (photos: PickedImage[]) => photos.some(pickerNumber);

/** Asks to see the photos, and looks up their names. Returns null if that was denied. */
export async function findNames(photos: PickedImage[]): Promise<PickedImage[] | null> {
  const perm = await MediaLibrary.requestPermissionsAsync(false, ['photo']);
  if (!perm.granted) {
    if (!perm.canAskAgain) permissionDeniedAlert('access to your photos');
    return null;
  }
  return Promise.all(photos.map(withRealName));
}

async function withRealName(photo: PickedImage): Promise<PickedImage> {
  const id = pickerNumber(photo);
  if (!id) return photo;
  try {
    const asset = new MediaLibrary.Asset(`content://media/external/images/media/${id}`);
    const [fileName, width, height] = await Promise.all([asset.getFilename(), asset.getWidth(), asset.getHeight()]);
    // A photo from the cloud can have the number of another one on the phone. The gallery may give
    // the sides the other way around for a photo that is turned.
    const same = Math.min(width, height) === Math.min(photo.width, photo.height) && Math.max(width, height) === Math.max(photo.width, photo.height);
    return same && fileName ? { ...photo, fileName } : photo;
  } catch {
    return photo;
  }
}

/** Makes a photo of a batch ready to convert. Only browsers have to do something (media.web.ts). */
export async function openPhoto(photo: PickedImage): Promise<PickedImage> {
  return photo;
}

/** Pick several images from the photo library. Returns null if cancelled/denied. */
export async function pickSeveralFromLibrary(): Promise<PickedImage[] | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    permissionDeniedAlert('access to your photos');
    return null;
  }
  let result: ImagePicker.ImagePickerResult;
  try {
    result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
      exif: false,
      allowsMultipleSelection: true,
      orderedSelection: true,
      selectionLimit: 0,
    });
  } catch {
    // A photo that can't be read comes without a uri (scripts/patch-image-picker.mjs), so this is something else.
    Alert.alert('Could not open these photos', 'Please try again, or try fewer photos at a time.');
    return null;
  }
  if (result.canceled || result.assets.length === 0) return null;
  return Promise.all(result.assets.map(toPicked).map(withRealName));
}

/** Why a photo in a batch could not be opened. */
export function unreadableReason(_photo: PickedImage): string {
  return 'This photo could not be opened. It may be damaged, or only in the cloud.';
}

/** Capture a new photo with the camera. Returns null if cancelled/denied. */
export async function pickFromCamera(): Promise<PickedImage | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    permissionDeniedAlert('camera access');
    return null;
  }
  const result = await ImagePicker.launchCameraAsync({
    quality: 1,
    exif: false,
  });
  if (result.canceled || result.assets.length === 0) return null;
  return toPicked(result.assets[0]);
}

/** Formats the OS photo library reliably accepts as saved assets. */
const GALLERY_SAFE = new Set(['jpg', 'jpeg', 'png', 'heic', 'heif', 'gif']);

function extOf(uri: string): string {
  return uri.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
}

const pad = (n: number) => String(n).padStart(2, '0');

function stampedName(): string {
  const d = new Date();
  return `WhiskerShutter_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/**
 * Copy to a readable name (WhiskerShutter_20261213_073812.jpg) so the gallery doesn't
 * show random cache names like 9f3c1e2a-....jpg. Falls back to the original uri.
 */
async function withFriendlyName(uri: string, ext: string): Promise<string> {
  try {
    const target = new File(Paths.cache, `${stampedName()}.${ext === 'jpeg' ? 'jpg' : ext || 'jpg'}`);
    if (target.exists) target.delete();
    await new File(uri).copy(target);
    return target.uri;
  } catch {
    return uri;
  }
}

/**
 * Save a file:// image to the device photo library. Throws on denial/failure.
 * Returns what to tell the user, or null when there is nothing to say.
 */
export async function saveToLibrary(uri: string): Promise<string | null> {
  // Requesting write-only is the correct (and more grantable) scope for saving.
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) {
    permissionDeniedAlert('permission to save photos');
    throw new Error('Permission to save photos was denied.');
  }
  const ext = extOf(uri);
  try {
    // `saveToLibraryAsync` is deprecated in SDK 57 (throws at runtime); the
    // current API creates the asset directly.
    await MediaLibrary.Asset.create(await withFriendlyName(uri, ext));
    return 'Your image was saved to the photo library.';
  } catch (e) {
    // The photo library can't ingest some formats (notably WEBP/BMP on iOS).
    // Give an actionable message instead of the raw native error.
    if (!GALLERY_SAFE.has(ext)) {
      throw new Error(
        `The photo library can't store .${ext || 'this'} files on this device. ` +
          `Tap "Share instead" to export it, or choose JPG or PNG to save to your gallery.`,
      );
    }
    throw e instanceof Error ? e : new Error(String(e));
  }
}

/** Open the OS share sheet for a local image. */
export async function shareImage(uri: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    Alert.alert('Sharing unavailable', 'Sharing is not available on this device.');
    return;
  }
  await Sharing.shareAsync(uri);
}

export type SaveOutcome = {
  saved: NamedFile[];
  failed: NamedFile[];
  /** What to tell the user, if anything. Says why when some failed. */
  message: string | null;
};

/**
 * Save photos to the library one by one, under their own names. Every one is tried, whatever happens
 * to the others. `step` hears how many are done, and returns false to stop.
 * Returns null when nothing was tried.
 */
export async function saveSeveral(files: NamedFile[], step: (done: number) => boolean): Promise<SaveOutcome | null> {
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) {
    permissionDeniedAlert('permission to save photos');
    return null;
  }
  const saved: NamedFile[] = [];
  const failed: NamedFile[] = [];
  let reason = '';
  for (const [i, file] of files.entries()) {
    if (!step(i)) break;
    try {
      await MediaLibrary.Asset.create(file.uri);
      saved.push(file);
    } catch (e) {
      failed.push(file);
      const ext = extOf(file.uri);
      reason = GALLERY_SAFE.has(ext)
        ? e instanceof Error ? e.message : String(e)
        : `The photo library can't store .${ext} files on this device. Share them instead, or choose JPG or PNG.`;
    }
  }
  const count = saved.length === 1 ? '1 photo was' : `${saved.length} photos were`;
  return { saved, failed, message: failed.length ? reason : `${count} saved to the photo library.` };
}

/** Phones can only hand one file to another app, so several photos go in a ZIP. */
export async function shareSeveral(files: NamedFile[], step: (done: number) => boolean): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    Alert.alert('Sharing unavailable', 'Sharing is not available on this device.');
    return;
  }
  const uri = await fileToShare(files, `${stampedName()}.zip`, step);
  if (!uri) return;
  await Sharing.shareAsync(uri, files.length > 1 ? { mimeType: 'application/zip', UTI: 'public.zip-archive' } : undefined);
}
