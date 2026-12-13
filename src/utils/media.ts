import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Alert, Linking } from 'react-native';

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

/**
 * Copy to a readable name (WhiskerShutter_20261213_073812.jpg) so the gallery doesn't
 * show random cache names like 9f3c1e2a-....jpg. Falls back to the original uri.
 */
async function withFriendlyName(uri: string, ext: string): Promise<string> {
  try {
    const d = new Date();
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    const target = new File(Paths.cache, `WhiskerShutter_${stamp}.${ext === 'jpeg' ? 'jpg' : ext || 'jpg'}`);
    if (target.exists) target.delete();
    await new File(uri).copy(target);
    return target.uri;
  } catch {
    return uri;
  }
}

/** Save a file:// image to the device photo library. Throws on denial/failure. */
export async function saveToLibrary(uri: string): Promise<void> {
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

/** Human readable byte size, e.g. 1.4 MB. */
export function formatBytes(bytes?: number | null): string {
  if (bytes == null || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  return `${value.toFixed(value < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
}
