import { Platform } from 'react-native';
import appJson from '../app.json';

/** The app's identity, shared by Home, About and the first-launch welcome. */
export const APP_NAME = 'Whisker Shutter';
export const SLOGAN = 'Snap it. Tweak it. Keep it yours.';
/** What the app runs on, for the privacy lines. */
export const DEVICE = Platform.OS === 'web' ? 'device' : Platform.OS === 'ios' && Platform.isPad ? 'iPad' : 'phone';
/** Shown as "Whisker Shutter = …" under the slogan. */
export const NAME_STORY =
  `quick as a whisker twitch, sharp as a shutter click. And like any good cat, it keeps your secrets: every edit stays on your ${DEVICE}.`;
export const APP_VERSION: string = appJson.expo.version + (Platform.OS === 'web' ? ' (web beta)' : '');

export { hasSeenWelcome, markWelcomeSeen } from './utils/files';
