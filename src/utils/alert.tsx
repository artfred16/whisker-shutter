// Stays .tsx like alert.web.tsx: Metro picks a plain .ts file over a .web.tsx one.
export { Alert } from 'react-native';

/** Only the web version draws its own dialogs. */
export function DialogHost() {
  return null;
}
