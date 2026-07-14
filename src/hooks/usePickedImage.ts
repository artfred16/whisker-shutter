import { useCallback, useState } from 'react';
import { pickFromCamera, pickFromLibrary, type PickedImage } from '../utils/media';

/** Small state container for the currently-loaded source image on an editor screen. */
export function usePickedImage(initial: PickedImage | null = null) {
  const [image, setImage] = useState<PickedImage | null>(initial);

  const fromLibrary = useCallback(async () => {
    const picked = await pickFromLibrary();
    if (picked) setImage(picked);
  }, []);

  const fromCamera = useCallback(async () => {
    const picked = await pickFromCamera();
    if (picked) setImage(picked);
  }, []);

  return { image, setImage, fromLibrary, fromCamera };
}
