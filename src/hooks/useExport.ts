import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import type { EditableImage } from '../editor/EditorSession';
import { saveToLibrary, shareImage } from '../utils/media';

type Producer = () => Promise<string>;
type ResultProducer = () => Promise<EditableImage>;

function messageOf(e: unknown): string {
  if (e instanceof Error) return e.message;
  return String(e);
}

/**
 * Centralizes the "render the final image, then save-to-gallery or share" flow
 * used by every editor screen, including a busy flag and error alerts.
 */
export function useExport() {
  const [busy, setBusy] = useState(false);

  const save = useCallback(async (produce: Producer) => {
    setBusy(true);
    // Track whether rendering succeeded so we can tell "render failed" apart from
    // "gallery rejected the file" — and offer Share as a fallback in the latter case.
    let uri: string | null = null;
    try {
      uri = await produce();
      await saveToLibrary(uri);
      Alert.alert('Saved', 'Your image was saved to the photo library.');
    } catch (e) {
      const message = messageOf(e);
      if (uri) {
        const rendered = uri;
        Alert.alert('Could not save to gallery', message, [
          { text: 'OK', style: 'cancel' },
          { text: 'Share instead', onPress: () => shareImage(rendered).catch(() => {}) },
        ]);
      } else {
        Alert.alert('Could not convert', message);
      }
    } finally {
      setBusy(false);
    }
  }, []);

  const share = useCallback(async (produce: Producer) => {
    setBusy(true);
    try {
      const uri = await produce();
      await shareImage(uri);
    } catch (e) {
      Alert.alert('Could not share', messageOf(e));
    } finally {
      setBusy(false);
    }
  }, []);

  /**
   * Render an edit and hand the result back (for a Studio session to commit).
   * Returns null on failure (after alerting) so callers can skip committing.
   */
  const apply = useCallback(async (produce: ResultProducer): Promise<EditableImage | null> => {
    setBusy(true);
    try {
      return await produce();
    } catch (e) {
      Alert.alert('Could not apply edit', messageOf(e));
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, save, share, apply };
}
