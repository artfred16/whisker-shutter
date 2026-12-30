// Saves and shares a photo that carries a location (EXIF, GPS, XMP) from every editor of the web
// version in dist/, and fails if any of it is left in the result or the photo comes out turned.
// Then converts several photos at once, and checks every photo in the ZIP or share sheet the same way.
// `npm run test:metadata` after `npm run web:export`. Uses headless Chrome (CHROME_PATH to pick one).
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { crc32 } from 'node:zlib';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(join(dist, 'index.html'))) throw new Error('Run `npm run web:export` first.');

const photo = (type) => (type.includes('-') ? turned(...type.split('-')) : join(root, `scripts/fixtures/gps.${type}`));

/** The same photo, but its EXIF says to turn it another way: 6 is what gps.jpg has, 8 is upside down compared to that. */
function turned(type, how) {
  const bytes = readFileSync(photo(type));
  const tiff = Math.max(bytes.indexOf('II*\0', 0, 'latin1'), bytes.indexOf('MM\0*', 0, 'latin1'));
  const little = bytes[tiff] === 0x49;
  const [u16, u32] = little ? ['readUInt16LE', 'readUInt32LE'] : ['readUInt16BE', 'readUInt32BE'];
  const first = tiff + bytes[u32](tiff + 4);
  for (let i = 0; i < bytes[u16](first); i++) {
    const entry = first + 2 + 12 * i;
    if (bytes[u16](entry) === 0x112) bytes[little ? 'writeUInt16LE' : 'writeUInt16BE'](Number(how), entry + 8);
  }
  if (type === 'png') {
    const chunk = bytes.indexOf('eXIf', 0, 'latin1');
    const end = chunk + 4 + bytes.readUInt32BE(chunk - 4);
    bytes.writeUInt32BE(crc32(bytes.subarray(chunk, end)), end);
  }
  return made(`turned-${how}.${type}`, bytes);
}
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
  studio('sticker', { steps: ['Stickers', 'Add Happy cat', 'Apply Stickers & Emoji'], type: 'image/png' }),
  studio('emoji', { steps: ['Stickers', 'Emoji', 'Add Grinning face', 'Apply Stickers & Emoji'], type: 'image/png' }),
  // What was see-through must come out white, not black.
  ...['JPG', 'BMP'].flatMap((f) => {
    const more = { photo: 'png', type: `image/${f === 'JPG' ? 'jpeg' : 'bmp'}`, upright: false, corner: 'white' };
    return [
      studio(`see-through PNG to ${f}`, { steps: ['Resize', f, 'Apply Resize & Format'], ...more }),
      single('Convert & Resize', { name: `Convert see-through PNG to ${f}`, steps: [f], save: 'Convert & Save', ...more }),
    ];
  }),
  ...['JPG', 'PNG', 'WEBP', 'BMP'].flatMap((f) => {
    const type = `image/${f === 'JPG' ? 'jpeg' : f.toLowerCase()}`;
    return [
      studio(`resize to ${f}`, { steps: ['Resize', f, 'Apply Resize & Format'], type }),
      single('Convert & Resize', { name: `Convert to ${f}`, steps: [f], save: 'Convert & Save', type }),
    ];
  }),
  // Photos that are turned another way, through every way to write a file. BMP has its own.
  ...['JPG', 'PNG', 'WEBP', 'BMP'].flatMap((f) =>
    ['jpg-8', 'png-6', 'webp-6'].map((p) => single('Convert & Resize', {
      name: `Convert turned ${p} to ${f}`, photo: p, steps: [f], save: 'Convert & Save', noShare: true,
      type: `image/${f === 'JPG' ? 'jpeg' : f.toLowerCase()}`, upright: p === 'jpg-8' ? 'down' : 'as shown', shows: p === 'jpg-8' ? '160×240' : undefined,
    }))),
  single('Crop & Rotate', { save: 'Crop & Save' }),
  single('Color & Filters'),
  single('Blur & Markup', { steps: ['DRAW'], type: 'image/png' }),
  single('Watermark', { type: 'image/png' }),
];

/** A folder of photos to pick together: names that clash or are unusual, and two that can't be opened. */
const folder = mkdtempSync(join(tmpdir(), 'whisker-batch-'));
const made = (name, from) => {
  const path = join(folder, name);
  if (typeof from === 'string') copyFileSync(photo(from), path);
  else writeFileSync(path, from);
  return path;
};
/** A plain gray BMP, big enough to resize. */
function bigPhoto(width, height) {
  const row = Math.ceil((width * 3) / 4) * 4;
  const b = Buffer.alloc(54 + row * height, 128);
  b.fill(0, 0, 54);
  b.write('BM');
  b.writeUInt32LE(b.length, 2);
  b.writeUInt32LE(54, 10);
  b.writeUInt32LE(40, 14);
  b.writeInt32LE(width, 18);
  b.writeInt32LE(height, 22);
  b.writeUInt16LE(1, 26);
  b.writeUInt16LE(24, 28);
  return b;
}
const BIG = [1200, 800];
const several = [
  made('IMG_1.jpg', 'jpg'), made('broken.jpg', Buffer.from('not a photo')), made('IMG_1.png', 'png'), made('IMG_1 (2).webp', 'webp'),
  made('iPhone.HEIC', Buffer.from('not a photo')), made('IMG_2.jpg', 'jpg'), made('Zoë 日本 100%.jpg', 'jpg'), made('big.bmp', bigPhoto(...BIG)),
];
/** What comes out: the name without extension, upright size at 100%, and whether it is the red and blue photo. */
const EXPECTED = [['IMG_1', 160, 240, true], ['IMG_1 (3)'], ['IMG_1 (2)'], ['IMG_2', 160, 240, true], ['Zoë 日本 100%', 160, 240, true], ['big', ...BIG]];

/** The files in a ZIP that doesn't compress them. The unzip command checks the checksums and names. */
function filesIn(zip) {
  const path = made('out.zip', zip);
  const out = join(folder, 'out');
  rmSync(out, { recursive: true, force: true });
  execFileSync('unzip', ['-q', path, '-d', out], { stdio: 'pipe' });
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  let at = zip.readUInt32LE(end + 16);
  return Array.from({ length: zip.readUInt16LE(end + 10) }, () => {
    const [size, nameLength, start] = [zip.readUInt32LE(at + 24), zip.readUInt16LE(at + 28), zip.readUInt32LE(at + 42)];
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    at += 46 + nameLength;
    if (!existsSync(join(out, name))) throw new Error(`unzip did not make ${name}`);
    return { name, bytes: zip.subarray(start + 30 + nameLength, start + 30 + nameLength + size) };
  });
}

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

// Give part of a name to run only those: npm run test:metadata -- undone. Add a folder for screenshots.
const only = process.argv[2] ?? '';
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });
let failed = 0;
/** The red of gps.jpg in a browser. */
const RED = [220, 30, 30];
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
  ws.onclose = () => waiting.forEach((w) => w.reject(new Error('Lost the connection to Chrome.')));
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Page.fileChooserOpened') send('DOM.setFileInputFiles', { files: [toPick].flat(), backendNodeId: m.params.backendNodeId });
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
        const shown = await run(`document.body.innerText.match(/\\d+×\\d+/)?.[0]`);
        if (c.shows && shown !== c.shows) throw new Error(`says ${shown} before converting, not ${c.shows}`);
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
        if (c.upright === 'down' && !(out.height > out.width && out.top === 'blue' && out.bottom === 'red')) wrong.push(`is turned (${out.width}x${out.height}, ${out.top} on top)`);
        if (c.upright === 'as shown' && shown !== `${out.width}×${out.height}`) wrong.push(`is ${out.width}x${out.height}, but ${shown} was shown`);
        if (c.color && Math.max(...out.red.map((v, i) => Math.abs(v - RED[i]))) > 6) wrong.push(`its red is ${out.red}, not ${RED}`);
        if ((c.upright ?? true) === true && !(out.height > out.width && out.top === 'red' && out.bottom === 'blue')) {
          wrong.push(`is turned (${out.width}x${out.height}, ${out.top} on top)`);
        }
        if (c.upright === false && !(out.width > out.height)) wrong.push(`is turned (${out.width}x${out.height})`);
        if (c.corner && out.corner !== c.corner) wrong.push(`its see-through corner is ${out.corner}, not ${c.corner}`);
        if (c.photo === 'png' && !c.corner && !out.clear) wrong.push('lost its transparent corner');
        result = wrong.join('; ');
      } catch (e) {
        result = e.message;
      }
      if (result) failed++;
      console.log(`${result ? 'FAIL' : 'ok  '} ${c.name}, ${how}${result ? `: ${result}` : ''}`);
    }
  }

  const batch = async (name, files, steps, look) => {
    if (!`Several photos, ${name}`.includes(only)) return;
    let result;
    try {
      toPick = files;
      await send('Page.navigate', { url: 'about:blank' });
      await send('Page.navigate', { url: address });
      await press('Convert & Resize');
      await press('Choose several photos');
      for (const step of steps) {
        if (typeof step === 'function') await step();
        else await press(step);
      }
      result = (await look()).join('; ');
    } catch (e) {
      result = e.message;
    }
    if (result) failed++;
    if (shots) writeFileSync(join(shots, `batch-${name.replaceAll(/\W+/g, '-')}.png`), Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
    console.log(`${result ? 'FAIL' : 'ok  '} Several photos, ${name}${result ? `: ${result}` : ''}`);
  };
  const says = (text) => until(`"${text}"`, `window.__text(${JSON.stringify(text)})`, 60_000);
  /** Every result has the right name, type and size, and nothing hidden. */
  const wrongIn = async (files, ext, size = (w, h) => [w, h]) => {
    const wrong = [];
    const names = files.map((f) => f.name).join();
    if (names !== EXPECTED.map(([n]) => `${n}.${ext}`).join()) wrong.push(`the names are ${names}`);
    for (const [i, { name, bytes }] of files.entries()) {
      wrong.push(...tracesIn(bytes).map((t) => `${name} still has ${JSON.stringify(t)}`));
      const out = await run(`window.__look(${JSON.stringify(bytes.toString('base64'))}, 'image/${ext === 'jpg' ? 'jpeg' : ext}')`);
      const [, w, h, upright] = EXPECTED[i];
      if (out.magic !== ext) wrong.push(`${name} is really ${out.magic}`);
      if (w && Math.max(...size(w, h).map((v, k) => Math.abs(v - [out.width, out.height][k]))) > 1) wrong.push(`${name} is ${out.width}x${out.height}`);
      if (name.startsWith('IMG_1 (3)') && ['jpg', 'bmp'].includes(ext) && out.corner !== 'white') wrong.push(`${name} has a ${out.corner} corner instead of white`);
      if (upright && !(out.top === 'red' && out.bottom === 'blue')) wrong.push(`${name} is turned`);
    }
    return wrong;
  };
  const zipped = async () => {
    const length = await until('the ZIP', 'window.__out?.type === "application/zip" && window.__out.base64.length', 60_000);
    // In pieces: Node closes the connection on a message of a few MB.
    let base64 = '';
    while (base64.length < length) base64 += await run(`window.__out.base64.slice(${base64.length}, ${base64.length + 1e6})`);
    return filesIn(Buffer.from(base64, 'base64'));
  };
  const DONE = `${EXPECTED.length} of ${several.length} photos converted`;
  const failures = async () => {
    const text = await run('document.body.innerText');
    return ['2 photos failed:', 'broken.jpg: This browser can’t read that file.', 'iPhone.HEIC: This browser can’t read HEIC photos.'].filter((t) => !text.includes(t)).map((t) => `does not say "${t}"`);
  };

  for (const format of ['JPG', 'PNG', 'WEBP', 'BMP']) {
    let told;
    await batch(`to ${format}`, several, [format, `Convert ${several.length} photos`, () => says(DONE), async () => { told = await failures(); }, `Save ${EXPECTED.length} photos`], async () =>
      [...told, ...(await wrongIn(await zipped(), format.toLowerCase()))]);
  }
  await batch('shared', several, [`Convert ${several.length} photos`, () => says(DONE), 'Share'], async () => {
    const out = await until('the shared photos', 'window.__shared');
    return wrongIn(out.map((f) => ({ name: f.name, bytes: Buffer.from(f.base64, 'base64') })), 'jpg');
  });
  await batch('longest side', several, ['Longest side', '1080', `Convert ${several.length} photos`, () => says(DONE), `Save ${EXPECTED.length} photos`], async () =>
    wrongIn(await zipped(), 'jpg', (w, h) => [w, h].map((v) => Math.round(v * Math.min(1, 1080 / Math.max(w, h))))));
  let percent;
  await batch('scaled', several, [
    async () => {
      const at = await until('the Scale slider', `(() => { const all = [...document.querySelectorAll('[role=slider], input[type=range]')]; const e = all[1]; e?.scrollIntoView({ block: 'center' }); const r = e?.getBoundingClientRect(); return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      await mouse('mousePressed', at.x, at.y);
      await mouse('mouseReleased', at.x, at.y);
      percent = Number(await until('the scale', `document.body.innerText.match(/Every photo becomes (\\d+)% of its size/)?.[1]`));
    },
    `Convert ${several.length} photos`, () => says(DONE), `Save ${EXPECTED.length} photos`,
  ], async () => wrongIn(await zipped(), 'jpg', (w, h) => [Math.round((w * percent) / 100), Math.round((h * percent) / 100)]));
  await batch('nothing can be opened', [several[1], several[4]], ['Convert 2 photos', () => says('0 of 2 photos converted')], async () =>
    [...(await failures()), ...((await run(`!!window.__find('Change settings') && !window.__find('Share')`)) ? [] : ['the wrong buttons'])]);
  await batch('cancelled', Array.from({ length: 12 }, (_, i) => made(`big ${i}.bmp`, bigPhoto(2400, 1600))), [
    'Longest side', '1080', 'Convert 12 photos', () => until('photo 2 to 9', `/\\b[2-9] of 12 photos/.test(document.body.innerText)`, 60_000), 'Cancel', () => says('Stopped.'),
  ], async () => {
    const converted = Number(await run(`document.body.innerText.match(/(\\d+) of 12 photos converted/)?.[1]`));
    if (!(converted > 0 && converted < 12)) return [`${converted} converted`];
    await press(converted === 1 ? 'Save 1 photo' : `Save ${converted} photos`);
    if (converted === 1) return [];
    const files = await zipped();
    return files.length === converted ? [] : [`${files.length} in the ZIP, not ${converted}`];
  });
  await batch('left while busy', Array.from({ length: 30 }, (_, i) => made(`large ${i}.bmp`, bigPhoto(2400, 1600))), [
    'BMP', 'Convert 30 photos', () => until('it to start', `/\\b[1-9] of 30 photos/.test(document.body.innerText)`),
    async () => {
      const at = await until('the back arrow', `(() => { const r = document.querySelector('[aria-label$="back" i]')?.getBoundingClientRect(); return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
      await mouse('mousePressed', at.x, at.y);
      await mouse('mouseReleased', at.x, at.y);
    },
    () => says('Stop and leave?'), 'Leave', () => says('SINGLE TOOLS'),
  ], async () => []);
  await batch('only one picked', [several[0]], [() => says('160×240')], async () => ((await run(`!!window.__find('Convert & Save')`)) ? [] : ['not opened like one photo']));
  ws.close();
} finally {
  const closed = new Promise((r) => chrome.once('exit', r));
  chrome.kill();
  await closed;
  server.close();
  rmSync(folder, { recursive: true, force: true });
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
  const base64 = async (blob) => {
    let raw = '';
    for (const b of new Uint8Array(await blob.arrayBuffer())) raw += String.fromCharCode(b);
    return btoa(raw);
  };
  const look = async (blob) => {
    const image = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(image.width, image.height);
    const g = canvas.getContext('2d');
    g.drawImage(image, 0, 0);
    const pixel = (x, y) => g.getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
    const color = ([r, , b]) => (r > b + 40 ? 'red' : b > r + 40 ? 'blue' : 'other');
    return {
      width: image.width, height: image.height,
      top: color(pixel(image.width * 0.1, image.height * 0.1)),
      bottom: color(pixel(image.width * 0.1, image.height * 0.9)),
      red: [...pixel(image.width * 0.1, image.height * 0.1).slice(0, 3)],
      clear: pixel(2, 2)[3] === 0,
      corner: ((p) => (p[3] < 250 ? 'clear' : Math.min(...p.slice(0, 3)) > 245 ? 'white' : `rgb(${p.slice(0, 3)})`))(pixel(2, 2)),
    };
  };
  window.__look = async (data, type) => {
    const blob = await (await fetch(`data:${type};base64,${data}`)).blob();
    const start = String.fromCharCode(...new Uint8Array(await blob.slice(0, 12).arrayBuffer()));
    const magic = start.startsWith('\xff\xd8') ? 'jpg' : start.startsWith('\x89PNG') ? 'png' : start.endsWith('WEBP') ? 'webp' : start.startsWith('BM') ? 'bmp' : 'unknown';
    return { ...(await look(blob)), magic };
  };
  const keep = async (blob) => {
    window.__out = { type: blob.type, base64: await base64(blob), ...(blob.type === 'application/zip' ? {} : await look(blob)) };
  };
  navigator.canShare = () => true;
  navigator.share = async ({ files }) => {
    if (files.length === 1) return keep(files[0]);
    window.__shared = await Promise.all(files.map(async (f) => ({ name: f.name, base64: await base64(f) })));
  };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download) fetch(this.href).then((r) => r.blob()).then(keep);
    else click.call(this);
  };
}
