// Makes the web version in dist/. Give the folder it will live in on the site:
//   node scripts/build-web.mjs /releases/whisker/app
import { execFileSync } from 'node:child_process';
import { copyFileSync, readdirSync, rmSync, statSync } from 'node:fs';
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

const files = readdirSync(dist, { recursive: true }).map((f) => join(dist, f)).filter((f) => statSync(f).isFile());
const size = files.reduce((sum, f) => sum + statSync(f).size, 0);
console.log(`\nWeb version for ${base || '/'}: ${files.length} files, ${(size / 1e6).toFixed(1)} MB in dist/`);
