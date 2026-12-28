// Makes the web version in dist/, ready for Cloudflare Pages (https://whisker-shutter.pages.dev).
// If it will live in a folder of a site, give that folder: node scripts/build-web.mjs /some/folder
import { execFileSync } from 'node:child_process';
import { copyFileSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
const base = (process.argv[2] ?? '').replace(/\/$/, '');

copyFileSync(
  join(root, 'node_modules/canvaskit-wasm/bin/full/canvaskit.wasm'),
  join(root, 'public/canvaskit.wasm'),
);
execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist', '--clear'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, CI: '1', WEB_BASE: base },
});

// The icon library brings 19 fonts. The app only uses Ionicons, and only asks for that one.
const fonts = join(dist, 'assets/node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts');
for (const file of readdirSync(fonts)) if (!file.startsWith('Ionicons.')) rmSync(join(fonts, file));
rmSync(join(dist, 'metadata.json'), { force: true });

// Cloudflare's uploader skips folders named node_modules, which would leave out the fonts.
renameSync(join(dist, 'assets/node_modules'), join(dist, 'assets/vendor'));

const files = readdirSync(dist, { recursive: true }).map((f) => join(dist, f)).filter((f) => statSync(f).isFile());
for (const file of files.filter((f) => /\.(js|html|css|json)$/.test(f))) {
  const text = readFileSync(file, 'utf8');
  if (text.includes('/assets/node_modules/')) writeFileSync(file, text.replaceAll('/assets/node_modules/', '/assets/vendor/'));
}
if (files.filter((f) => f.endsWith('.ttf')).length < 5) throw new Error('Fonts are missing from dist/.');
const size = files.reduce((sum, f) => sum + statSync(f).size, 0);
console.log(`\nWeb version for ${base || '/'}: ${files.length} files, ${(size / 1e6).toFixed(1)} MB in dist/`);
