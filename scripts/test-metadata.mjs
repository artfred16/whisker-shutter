// Saves and shares a photo that carries a location (EXIF, GPS, XMP) from every editor of the web
// version in dist/, and fails if any of it is left in the result or the photo comes out turned.
// `npm run test:metadata` after `npm run web:export`. Uses headless Chrome (CHROME_PATH to pick one).
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(join(dist, 'index.html'))) throw new Error('Run `npm run web:export` first.');

const photo = (type) => join(root, `scripts/fixtures/gps.${type}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The two made-up words are in the photos' EXIF and XMP; the rest is how each format stores them.
const TRACES = ['WHISKERCAM', 'WHISKERXMP', 'Exif\0\0', 'http://ns.adobe.com/xap', 'XML:com.adobe.xmp', 'eXIf', 'EXIF', 'XMP '];
const tracesIn = (bytes) => TRACES.filter((t) => bytes.includes(Buffer.from(t, 'latin1')));
for (const type of ['jpg', 'png', 'webp']) {
  const found = tracesIn(readFileSync(photo(type)));
  if (!found.includes('WHISKERCAM') || !found.includes('WHISKERXMP')) throw new Error(`gps.${type} has no metadata to remove.`);
}

/** Each way out of the app: what to press, and the kind of file that should come out. */
const single = (card, more = {}) => ({ name: card, open: card, ...more });
const studio = (name, more = {}) => ({ name: `Studio, ${name}`, open: 'Studio', save: 'Export', noShare: true, ...more });
const CASES = [
  studio('not edited'),
  studio('not edited PNG', { photo: 'png', type: 'image/png', upright: false }),
  studio('not edited WEBP', { photo: 'webp', upright: false }),
  studio('edit undone', { steps: ['Color', 'Mono', 'Apply Color & Filters', 'Undo'] }),
  studio('edit reset', { steps: ['Color', 'Mono', 'Apply Color & Filters', 'Reset'] }),
  studio('color', { steps: ['Color', 'Apply Color & Filters'] }),
  studio('crop', { steps: ['Crop', 'Apply Crop & Rotate'] }),
  studio('blur', { steps: ['Blur', 'DRAW', 'Apply Blur & Markup'], type: 'image/png' }),
  studio('text', { steps: ['Text', 'Add text', 'TYPE', 'Apply Text & Watermark'], type: 'image/png' }),
  ...['JPG', 'PNG', 'WEBP', 'BMP'].flatMap((f) => {
    const type = `image/${f === 'JPG' ? 'jpeg' : f.toLowerCase()}`;
    return [
      studio(`resize to ${f}`, { steps: ['Resize', f, 'Apply Resize & Format'], type }),
      single('Convert & Resize', { name: `Convert to ${f}`, steps: [f], save: 'Convert & Save', type }),
    ];
  }),
  single('Crop & Rotate', { save: 'Crop & Save' }),
  single('Color & Filters'),
  single('Blur & Markup', { steps: ['DRAW'], type: 'image/png' }),
  single('Watermark', { type: 'image/png' }),
];

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css' };
const server = createServer((req, res) => {
  const path = join(dist, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
  const file = existsSync(path) && statSync(path).isFile() ? path : join(dist, 'index.html');
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const address = `http://127.0.0.1:${server.address().port}/`;

const profile = mkdtempSync(join(tmpdir(), 'whisker-metadata-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=420,900', 'about:blank'], { stdio: 'ignore' });

let failed = 0;
try {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; !existsSync(portFile) && i < 150; i++) await wait(100);
  await wait(200);
  const port = readFileSync(portFile, 'utf8').split('\n')[0];
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });

  let id = 0;
  let toPick = photo('jpg');
  const waiting = new Map();
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Page.fileChooserOpened') send('DOM.setFileInputFiles', { files: [toPick], backendNodeId: m.params.backendNodeId });
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) w?.reject(new Error(m.error.message));
    else w?.resolve(m.result);
  };
  const run = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const until = async (what, expression, ms = 20_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(100)) {
      const value = await run(expression);
      if (value) return value;
    }
    throw new Error(`Timed out: ${what}`);
  };
  const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  const press = async (label) => {
    const at = await until(`"${label}" to press`, `window.__find(${JSON.stringify(label)})`);
    await mouse('mousePressed', at.x, at.y);
    await mouse('mouseReleased', at.x, at.y);
    await wait(250);
  };
  const draw = async () => {
    const c = await until('the photo', `(() => { const r = document.querySelector('canvas')?.getBoundingClientRect(); return r?.width > 1 && { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await wait(500);
    await mouse('mousePressed', c.x - 20, c.y);
    for (let i = -20; i <= 20; i += 5) { await mouse('mouseMoved', c.x + i, c.y); await wait(20); }
    await mouse('mouseReleased', c.x + 20, c.y);
    await wait(300);
  };

  const typeText = async () => {
    await send('Input.insertText', { text: 'Hi' });
    for (const event of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type: event, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: event === 'keyDown' ? '\r' : undefined });
    await wait(300);
  };

  await send('Page.enable');
  await send('Page.setInterceptFileChooserDialog', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });

  // Give part of a name to run only those: npm run test:metadata -- undone
  const only = process.argv[2] ?? '';
  for (const c of CASES.filter((x) => x.name.includes(only))) {
    for (const how of c.noShare ? ['save'] : ['save', 'share']) {
      let result;
      try {
        toPick = photo(c.photo ?? 'jpg');
        await send('Page.navigate', { url: 'about:blank' });
        await send('Page.navigate', { url: address });
        await press(c.open);
        await press('Choose photo');
        await until('the photo to open', `!window.__find('Choose photo') && !window.__text('Opening photo')`);
        await wait(700);
        for (const step of c.steps ?? []) {
          if (step === 'DRAW') await draw();
          else if (step === 'TYPE') await typeText();
          else await press(step);
          if (step.startsWith('Apply ')) await until(`${step} to finish`, `!window.__find(${JSON.stringify(step)})`);
        }
        await press(how === 'share' ? 'Share' : c.save ?? 'Save');
        const out = await until('the saved file', 'window.__out');
        const bytes = Buffer.from(out.base64, 'base64');
        const wrong = tracesIn(bytes).map((t) => `still has ${JSON.stringify(t)}`);
        const type = c.type ?? 'image/jpeg';
        if (out.type !== type) wrong.push(`is ${out.type}, not ${type}`);
        // Upright, the photo is taller than wide, with red on top and blue below.
        if (c.upright !== false && !(out.height > out.width && out.top === 'red' && out.bottom === 'blue')) {
          wrong.push(`is turned (${out.width}x${out.height}, ${out.top} on top)`);
        }
        if (c.upright === false && !(out.width > out.height)) wrong.push(`is turned (${out.width}x${out.height})`);
        if (c.photo === 'png' && !out.clear) wrong.push('lost its transparent corner');
        result = wrong.join('; ');
      } catch (e) {
        result = e.message;
      }
      if (result) failed++;
      console.log(`${result ? 'FAIL' : 'ok  '} ${c.name}, ${how}${result ? `: ${result}` : ''}`);
    }
  }
  ws.close();
} finally {
  const closed = new Promise((r) => chrome.once('exit', r));
  chrome.kill();
  await closed;
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(failed ? `\n${failed} failed` : '\nNo location or other hidden data in any saved or shared photo.');
process.exit(failed ? 1 : 0);

/** Runs in the page: finds things to press, and catches the file instead of saving or sharing it. */
function inPage() {
  if (location.protocol === 'http:') localStorage.setItem('whisker-shutter:welcome-seen', '1');
  // Studio asks before leaving with edits, which would stop the next photo from starting.
  addEventListener('beforeunload', (e) => e.stopImmediatePropagation());
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
  window.__text = (t) => document.body?.innerText.includes(t);
  window.__find = (label) => {
    const all = [...document.querySelectorAll('[aria-label], div, span')].filter((el) =>
      el.getAttribute('aria-label') === label || (!el.children.length && el.textContent.trim() === label));
    for (const el of all.reverse()) {
      if (!shown(el)) continue;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = shown(el);
      const x = r.x + r.width / 2;
      const y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      if (top && (el.contains(top) || top.contains(el))) return { x, y };
    }
    return null;
  };
  const keep = async (blob) => {
    const image = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(image.width, image.height);
    const g = canvas.getContext('2d');
    g.drawImage(image, 0, 0);
    const pixel = (x, y) => g.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
    const color = ([r, , b]) => (r > b + 40 ? 'red' : b > r + 40 ? 'blue' : 'other');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let raw = '';
    for (const b of bytes) raw += String.fromCharCode(b);
    window.__out = {
      type: blob.type, width: image.width, height: image.height, base64: btoa(raw),
      top: color(pixel(image.width * 0.1, image.height * 0.1)),
      bottom: color(pixel(image.width * 0.1, image.height * 0.9)),
      clear: pixel(2, 2)[3] === 0,
    };
  };
  navigator.canShare = () => true;
  navigator.share = async ({ files }) => keep(files[0]);
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download) fetch(this.href).then((r) => r.blob()).then(keep);
    else click.call(this);
  };
}
