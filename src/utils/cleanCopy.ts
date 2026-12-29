import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { fileType } from './files';
import { imageHasTransparency, loadSkImage } from './skia';
import { releaseImage } from './surface';

/** Shown where photos are saved or shared. `npm run test:metadata` checks that it stays true. */
export const PRIVACY_NOTE = 'Location and camera details are left out of saved and shared photos.';

async function isTransparent(uri: string): Promise<boolean> {
  const image = await loadSkImage(uri);
  const transparent = imageHasTransparency(image);
  releaseImage(image);
  return transparent;
}

/**
 * A copy of a photo without its EXIF, GPS and XMP. Every edit writes a new file that has none, but
 * the picker hands over the original file as it is, so a photo that was not edited needs this.
 * The pixels are turned upright, because the note saying which way is up goes too.
 */
export async function cleanCopy(uri: string): Promise<string> {
  const type = await fileType(uri);
  const png = type === 'png' || (type !== 'jpeg' && (await isTransparent(uri)));
  const rendered = await ImageManipulator.manipulate(uri).renderAsync();
  const saved = await rendered.saveAsync({ format: png ? SaveFormat.PNG : SaveFormat.JPEG, compress: 0.95 });
  return saved.uri;
}
