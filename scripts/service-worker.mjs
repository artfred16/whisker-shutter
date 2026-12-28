// Stamps a built dist/ with a build number and writes the service worker that keeps it for offline use.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Every file under dir, as paths relative to it. */
export function listFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath, e.name)))
    .sort();
}

// Cloudflare redirects /404.html, and one refused file cancels the whole offline copy.
const NOT_KEPT = ['sw.js', '_headers', '404.html'];
const STAMP = /<meta name="build" content="[^"]*" \/>/;

/** Safe to run again after the files changed: that makes it another version. */
export function addServiceWorker(dist) {
  const files = listFiles(dist).filter((f) => !NOT_KEPT.includes(f));
  const page = join(dist, 'index.html');
  const html = readFileSync(page, 'utf8');
  if (!STAMP.test(html)) throw new Error('index.html has no place for the build number');
  writeFileSync(page, html.replace(STAMP, '<meta name="build" content="" />'));

  const template = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8');
  const hash = createHash('sha256').update(template);
  for (const file of files) hash.update(`\0${file}\0`).update(readFileSync(join(dist, file)));
  const id = hash.digest('hex').slice(0, 16);
  writeFileSync(page, html.replace(STAMP, `<meta name="build" content="${id}" />`));

  // The page is kept as "/": the host redirects /index.html, and Safari refuses a redirected page.
  const names = files.map((f) => (f === 'index.html' ? '/' : `/${f}`));
  writeFileSync(join(dist, 'sw.js'), template.replace('%BUILD_ID%', id).replace("'%FILES%'", () => JSON.stringify(names).slice(1, -1)));
}
