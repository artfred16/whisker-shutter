import { File, Paths } from 'expo-file-system';
import appJson from '../app.json';

/** The app's identity, shared by Home, About and the first-launch welcome. */
export const APP_NAME = 'Whisker Shutter';
export const SLOGAN = 'Snap it. Tweak it. Keep it yours.';
/** Shown as "Whisker Shutter = …" under the slogan. */
export const NAME_STORY =
  'quick as a whisker twitch, sharp as a shutter click. And like any good cat, it keeps your secrets: every edit stays on your phone.';
export const APP_VERSION: string = appJson.expo.version;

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
