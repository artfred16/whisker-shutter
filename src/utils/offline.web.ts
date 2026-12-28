/**
 * Keeps the app's own files in the browser, so it also opens without a connection.
 * See scripts/sw-template.js. A new version starts once the app has been closed.
 */
export function keepOffline(): void {
  if (__DEV__ || !('serviceWorker' in navigator)) return;
  // Without it, or without a connection, the app still works as before.
  navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('Not kept for offline use', e));
}
