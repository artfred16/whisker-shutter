import { registerRootComponent } from 'expo';
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';

import { keepOffline } from './utils/offline';
import { freeOldPictures, keepCanvasSRGB } from './utils/skiaWeb';

/**
 * In a browser Skia is a WebAssembly file that has to be downloaded first. Every module
 * that imports Skia reads it as soon as it runs, so the app is only required after that.
 */
async function start() {
  keepCanvasSRGB();
  await LoadSkiaWeb({ locateFile: (file) => new URL(file, document.baseURI).href });
  const { loadFonts } = require('./utils/fonts') as typeof import('./utils/fonts.web');
  await loadFonts();
  const App = (require('../App') as typeof import('../App')).default;
  freeOldPictures();
  registerRootComponent(App);
  keepOffline();
}

start().catch((e) => {
  console.error(e);
  const status = document.getElementById('boot-status');
  if (status) {
    status.textContent =
      'Whisker Shutter could not start. Check your connection and reload. If it still fails, try a newer browser.';
  }
});
