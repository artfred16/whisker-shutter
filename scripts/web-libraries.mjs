// Copies the WebAssembly library of the web version into public/, where it is served from.
// `npm run web` and `npm run web:export` run it.
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const copy = (from, to) => copyFileSync(join(root, 'node_modules', from), join(root, 'public', to));

// Skia draws the photos.
copy('canvaskit-wasm/bin/full/canvaskit.wasm', 'canvaskit.wasm');
