// Checks the button on each project's picture, delete on Home and "..." on Projects: easy to see on any
// picture, easy to touch, named for screen readers, and it still asks first or opens its menu. Then
// checks that every button in the app has a name. `npm run test:home` after `npm run web:export`; add
// a folder to keep screenshots. Uses headless Chrome (CHROME_PATH to pick one).
// The page gets a made-up list instead of projectStore.web.ts, which `npm run test:projects` checks.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const dist = join(import.meta.dirname, '../dist');
const shots = process.argv[2];
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(join(dist, 'index.html'))) throw new Error('Run `npm run web:export` first.');
if (shots) mkdirSync(shots, { recursive: true });
const photo = join(import.meta.dirname, 'fixtures/gps.jpg');
let toPick = [photo];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const squares = (color) => Array.from({ length: 1200 }, (_, i) => `<rect x="${(i % 40) * 12}" y="${Math.floor(i / 40) * 12}" width="12" height="12" fill="${color(i)}"/>`).join('');
const PICTURES = {
  Black: '<rect width="480" height="360" fill="#000"/>',
  White: '<rect width="480" height="360" fill="#fff"/>',
  Gray: '<rect width="480" height="360" fill="#808080"/>',
  Checks: squares((i) => ((i + Math.floor(i / 40)) % 2 ? '#fff' : '#000')),
  'Confetti with a very long project name': squares((i) => `hsl(${(i * 137) % 360} 90% ${20 + ((i * 53) % 70)}%)`),
};
const NAMES = Object.keys(PICTURES);
/** How many screen pixels of the icon must show: three dots are a lot less than a bin. */
const MIN_DRAWN = { home: 100, projects: 40 };
const picture = (i) => `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360">${PICTURES[NAMES[i]]}</svg>`;

/** Runs in the page instead of projectStore.web.ts. */
function store(exports, names) {
  const image = (i) => ({ uri: `/picture/${i}.svg`, width: 480, height: 360 });
  window.__projects = names.map((name, i) => ({ id: `p${i}`, name, current: image(i), original: image(i), thumbUri: image(i).uri, steps: i, updatedAt: 1_760_000_000_000 }));
  exports.listProjects = async () => [...window.__projects];
  exports.getProject = async (id) => { window.__opened = id; return null; };
  exports.deleteProject = async (id) => { window.__projects = window.__projects.filter((p) => p.id !== id); };
  exports.saveProject = exports.duplicateProject = exports.renameProject = async () => { throw new Error('Not in this test.'); };
}
function withProjects(js) {
  const at = js.indexOf('let the app keep projects here');
  if (at < 0) return js;
  const start = js.lastIndexOf('__d(function(', at);
  const params = js.slice(start).match(/^__d\(function\(([^)]*)\)/)[1].split(',');
  const end = js.slice(at).match(/\},(\d+),(\[[\d,]*\])\);/);
  swapped = true;
  return `${js.slice(0, start)}__d(function(${params}){(${store})(${params[5]},${JSON.stringify(NAMES)})},${end[1]},${end[2]});${js.slice(at + end.index + end[0].length)}`;
}
let tabAsked = 0;
let swapped = false;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css' };
const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  const pic = pathname.match(/^\/picture\/(\d)\.svg$/);
  if (pic) {
    res.writeHead(200, { 'content-type': 'image/svg+xml' });
    return res.end(picture(pic[1]));
  }
  const path = join(dist, normalize(decodeURIComponent(pathname)));
  const file = existsSync(path) && statSync(path).isFile() ? path : join(dist, 'index.html');
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(pathname.startsWith('/_expo/') && extname(file) === '.js' ? withProjects(readFileSync(file, 'utf8')) : readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));

const profile = mkdtempSync(join(tmpdir(), 'whisker-home-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`);
};
try {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; !existsSync(portFile) && i < 150; i++) await wait(100);
  await wait(200);
  const port = readFileSync(portFile, 'utf8').split('\n')[0];
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
  let id = 0;
  const waiting = new Map();
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Page.fileChooserOpened') send('DOM.setFileInputFiles', { files: toPick, backendNodeId: m.params.backendNodeId });
    // The browser's own question when a page with unsaved results is closed. It holds up everything until it is answered.
    if (m.method === 'Page.javascriptDialogOpening') {
      if (m.params.type === 'beforeunload') tabAsked++;
      send('Page.handleJavaScriptDialog', { accept: true });
    }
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
  const until = async (what, expression) => {
    for (const end = Date.now() + 20_000; Date.now() < end; await wait(100)) {
      const value = await run(expression);
      if (value) return value;
    }
    throw new Error(`Timed out: ${what}`);
  };
  const tap = async ({ x, y }) => {
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await wait(500);
  };
  const press = async (text) => tap(await until(`"${text}"`, `window.__middle(${JSON.stringify(text)}, true)`));
  const pressNamed = async (name) => {
    await until(`"${name}"`, `window.__named(${JSON.stringify(name)}, true)`);
    await wait(400); // a row of buttons can still be scrolling
    await tap(await run(`window.__named(${JSON.stringify(name)})`));
  };
  const left = () => run('window.__projects.length');

  const shoot = async (name) => {
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    if (shots) writeFileSync(join(shots, `${name}.png`), Buffer.from(data, 'base64'));
    return data;
  };
  const openHome = async () => {
    await send('Page.navigate', { url: 'about:blank' });
    await until('the page to close', `location.href === 'about:blank'`);
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
    await until('Home', `window.__middle('RECENT PROJECTS')`);
    if (!swapped) throw new Error('The made-up project list did not get into the page.');
    await run('document.fonts.ready.then(() => true)');
    await wait(1000);
  };
  /** The button on every picture of the screen that is open. */
  const checkButtons = async (where, shot, label) => {
    for (const [i, name] of NAMES.entries()) {
      await run(`window.__card(${i}).scroll()`);
      await wait(200);
      const b = await run(`window.__card(${i}).look(${JSON.stringify(await shoot(`${shot}-${i}`))})`);
      check(`${where}, ${name}, contrast`, b.contrast >= 3 && b.drawn > MIN_DRAWN[shot.split('-')[0]], `${b.contrast.toFixed(1)}:1 at worst, ${b.drawn} icon pixels`);
      check(`${where}, ${name}, touch area`, b.width >= 48 && b.height >= 48 && b.corners, `${b.width}x${b.height}`);
      check(`${where}, ${name}, screen reader`, b.role === 'button' && b.label === `${label} ${name}` && !b.nested, `${b.role} "${b.label}"${b.nested ? ', inside another button' : ''}`);
    }
  };
  const dialog = () => run(`(() => { const d = document.querySelector('[role=alertdialog]'); return d && { title: d.getAttribute('aria-label'), text: d.innerText, buttons: [...d.querySelectorAll('button, [role=button]')].map((b) => b.innerText).join() }; })()`);

  await send('Page.enable');
  await send('Page.setInterceptFileChooserDialog', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  for (const [device, width, height] of [['phone', 390, 844], ['tablet', 820, 1180]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
    await openHome();
    await checkButtons(device, `home-${device}`, 'Delete project');

    await run('window.__card(1).scroll()');
    await tap(await run('window.__card(1).button()'));
    check(`${device}, asks first`, (await run(`document.querySelector('[role=alertdialog]')?.innerText.includes('White') ?? false`)) && (await left()) === NAMES.length);
    await shoot(`home-${device}-asks`);
    await press('Cancel');
    check(`${device}, Cancel keeps it`, (await left()) === NAMES.length);
    await tap(await run('window.__card(1).button()'));
    await press('Delete');
    check(`${device}, Delete removes only that one`, (await run('window.__projects.map((p) => p.id).join()')) === 'p0,p2,p3,p4' && !(await run(`!!window.__middle('White')`)));
    await tap(await run('window.__card(0).picture()'));
    check(`${device}, the picture opens the project`, (await run('window.__opened')) === 'p0');

    const where = `${device}, Projects`;
    await openHome();
    await press('See all →');
    await until('Projects', `window.__card(0) && !window.__middle('RECENT PROJECTS')`);
    await wait(500);
    await checkButtons(where, `projects-${device}`, 'More options for project');
    const menu = async () => {
      await run('window.__card(1).scroll()');
      await wait(200);
      await tap(await run('window.__card(1).button()'));
    };
    await menu();
    const shown = await dialog();
    check(`${where}, opens its menu`, shown?.title === 'White' && shown.buttons === 'Open,Rename,Duplicate,Delete,Cancel' && !(await run('window.__opened')), shown?.buttons);
    await shoot(`projects-${device}-menu`);
    await press('Cancel');
    check(`${where}, Cancel closes it`, !(await dialog()) && (await left()) === NAMES.length);
    await menu();
    await press('Rename');
    check(`${where}, Rename asks for a name`, await run(`document.querySelector('input')?.value === 'White'`));
    await press('Cancel');
    await wait(500);
    await menu();
    await press('Delete');
    check(`${where}, Delete asks first`, !!(await dialog())?.text.includes('“White” will be permanently removed.') && (await left()) === NAMES.length);
    await press('Delete');
    check(`${where}, Delete removes only that one`, (await run('window.__projects.map((p) => p.id).join()')) === 'p0,p2,p3,p4');
    await tap(await run('window.__card(0).picture()'));
    check(`${where}, the picture opens the project`, (await run('window.__opened')) === 'p0');
  }

  // Every button on every screen, and the ones that show only an icon, a color or a dot by name.
  const COLORS = ['Red', 'Yellow', 'Green', 'Blue', 'Purple', 'White', 'Black'].map((c) => `${c} color`);
  const checkNames = async (screen, wanted = []) => {
    const { names, unnamed } = await run('window.__names()');
    const missing = wanted.filter((n) => names.filter((x) => x === n).length !== 1);
    check(`names, ${screen}`, names.length > 0 && !unnamed.length && !missing.length,
      [`${names.length} buttons`, unnamed.length && `no name: ${unnamed.join(' ')}`, missing.length && `not there once: ${missing.join(', ')}`].filter(Boolean).join('; '));
    await shoot(`names-${screen.toLowerCase().replaceAll(/[^a-z]+/g, '-')}`);
  };
  const open = async (card) => {
    await openHome();
    await press(card);
    await until(card, `window.__middle('Choose photo')`);
    await wait(500);
  };
  const choose = async () => {
    await press('Choose photo');
    await until('the photo to open', `!window.__middle('Choose photo') && !window.__middle('Opening photo…')`);
    await wait(700);
  };
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await openHome();
  const logo = await run(`(() => { const e = document.querySelector('[aria-label="About Whisker Shutter"]'); const r = e.getBoundingClientRect(); return { image: !!e.querySelector('img'), role: e.getAttribute('role') ?? e.tagName.toLowerCase(), x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  check('names, Home logo', logo.image && logo.role === 'button');
  await checkNames('Home');
  await tap(logo);
  await until('About', `window.__middle('Buy me a coffee')`);
  check('Home logo opens About', true);
  await wait(500);
  await checkNames('About');
  await openHome();
  await press('See all →');
  await wait(500);
  await checkNames('Projects');
  await open('Studio');
  await checkNames('Studio, no photo', ['Close']);
  await choose();
  await checkNames('Studio', ['Close', 'Undo', 'Redo', 'Reset']);
  for (const [tool, steps, wanted] of [
    ['Crop', []],
    ['Color', []],
    ['Blur', ['Draw'], [...COLORS, 'Custom color', 'Clear strokes']],
    ['Text', ['Add text'], [...COLORS.filter((c) => c !== 'Purple color'), 'Custom color']],
    ['Stickers', ['Add Paw', 'Add Fish'], ['Add Happy cat', 'Add Cat in love', 'Add Sleepy cat', 'Add Ball of yarn', 'Add Cat ears', 'Add Nose and whiskers', 'Delete sticker', 'Select next sticker']],
    ['Resize', []],
  ]) {
    await press(tool);
    await wait(500);
    for (const step of steps) await (step.startsWith('Add ') && tool === 'Stickers' ? pressNamed(step) : press(step));
    await checkNames(`Studio ${tool}`, wanted);
    await tap(await until('Cancel', `window.__named('Cancel ')`));
    await wait(500);
  }
  for (const [card, steps, wanted] of [
    ['Convert & Resize', []],
    ['Crop & Rotate', []],
    ['Color & Filters', []],
    ['Blur & Markup', ['Draw'], COLORS],
    ['Watermark', [], [
      ...COLORS.filter((c) => c !== 'Purple color'),
      ...['top', 'middle', 'bottom'].flatMap((v) => ['left', 'center', 'right'].map((h) => `Position ${v} ${h}`)),
    ]],
  ]) {
    await open(card);
    await choose();
    for (const step of steps) await press(step);
    await checkNames(card, wanted);
  }
  // Several photos in Convert & Resize: before, after, and on a tablet too for the screenshots.
  toPick = [photo, photo.replace('jpg', 'png'), photo.replace('jpg', 'webp')];
  for (const [device, width, height] of [['tablet', 820, 1180], ['wide', 1180, 820], ['phone', 390, 844]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
    await open('Convert & Resize');
    await press('Choose several photos');
    await until('the list', `window.__middle('Convert 3 photos')`);
    await checkNames(`Convert several, ${device}`, ['Replace', 'Convert 3 photos', 'Percent', 'Longest side']);
    await press('Convert 3 photos');
    await until('the result', `window.__middle('Save 3 photos')`);
    await checkNames(`Converted several, ${device}`, ['Share', 'Save 3 photos', 'Change settings']);
  }
  check('unsaved results, closing the browser tab asks first', tabAsked === 2, `${tabAsked} times`);
  // Leaving while converted photos are not saved asks first. After saving it doesn't.
  const back = async () => {
    await run('history.back()');
    await wait(700);
  };
  await back();
  const asks = await dialog();
  check('unsaved results, Back asks first', asks?.title === 'Leave without saving?' && asks.buttons === 'Stay,Leave' && asks.text.includes('3 photos are converted but not saved yet'), asks?.text.replaceAll('\n', ' '));
  await shoot('batch-leave-asks');
  if (asks) await press('Stay');
  check('unsaved results, Stay keeps them', !!(await run(`window.__middle('Save 3 photos')`)));
  await press('Change settings');
  check('unsaved results, Change settings asks first', (await dialog())?.title === 'Change settings without saving?');
  if (await dialog()) await press('Cancel');
  check('unsaved results, Cancel keeps them', !!(await run(`window.__middle('Save 3 photos')`)));
  await tap(await until('Replace', `window.__named('Replace')`));
  check('unsaved results, Replace asks first', (await dialog())?.title === 'Replace without saving?');
  if (await dialog()) await press('Cancel');
  await back();
  if (await dialog()) await press('Leave');
  check('unsaved results, Leave goes Home', !!(await until('Home', `window.__middle('RECENT PROJECTS')`)));
  await open('Convert & Resize');
  await press('Choose several photos');
  await press('Convert 3 photos');
  await until('the result', `window.__middle('Save 3 photos')`);
  check('the phone is kept awake only while it converts', (await run('window.__awake')) === 'on,off', await run('window.__awake'));
  await press('Save 3 photos');
  await until('Saved', `window.__middle('Saved')`);
  if (await dialog()) await press('OK');
  await back();
  check('saved results, Back just leaves', !(await dialog()) && !!(await run(`window.__middle('RECENT PROJECTS')`)));

  ws.close();
} finally {
  const closed = new Promise((r) => chrome.once('exit', r));
  chrome.kill();
  await closed;
  server.close();
  // Chrome's helpers can still be writing here for a moment, which must not fail the test.
  for (let i = 0; i < 20; i++) {
    try {
      rmSync(profile, { recursive: true, force: true });
      break;
    } catch {
      await wait(250);
    }
  }
}
console.log(failed ? `\n${failed} failed` : '\nThe buttons are fine on every picture, and every button has a name.');
process.exit(failed ? 1 : 0);

/** Runs in the page: finds the button on a card's picture and measures it on a screenshot. */
function inPage() {
  if (location.protocol === 'http:') localStorage.setItem('whisker-shutter:welcome-seen', '1');
  const awake = [];
  Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { awake.push('on'); window.__awake = awake.join(); return { release: () => { awake.push('off'); window.__awake = awake.join(); } }; } } });
  const middleOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  // Home stays in the page, hidden, under the screens opened from it.
  const shown = (el) => el.checkVisibility({ visibilityProperty: true });
  window.__middle = (text, scroll) => {
    const el = [...document.querySelectorAll('div, span')].reverse().find((e) => shown(e) && !e.children.length && e.textContent.trim() === text);
    if (el && scroll) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return el ? middleOf(el) : null;
  };
  // Icons are letters from a private part of Unicode, which screen readers can't read.
  const nameOf = (el) => (el.getAttribute('aria-label') ?? el.innerText).replace(/\p{Co}/gu, '').trim();
  const buttons = () => [...document.querySelectorAll('button, a, [role=button], [role=link], [tabindex]')]
    .filter((e) => shown(e) && !e.matches('input, textarea, [role=slider]'));
  window.__names = () => {
    const all = buttons();
    return { names: all.map(nameOf).filter(Boolean), unnamed: all.filter((e) => !nameOf(e)).map((e) => { const m = middleOf(e); return `${e.tagName.toLowerCase()}@${Math.round(m.x)},${Math.round(m.y)}`; }) };
  };
  window.__named = (start, scroll) => { const el = buttons().find((e) => nameOf(e).startsWith(start)); if (el && scroll) el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return el ? middleOf(el) : null; };
  const light = (rgb) => {
    const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  window.__card = (i) => {
    const thumb = [...document.querySelectorAll('img[src*="/picture/"]')].filter(shown)[i];
    if (!thumb) return null;
    const near = thumb.getBoundingClientRect();
    // The icon is the only one drawn over the picture.
    const icon = [...document.querySelectorAll('div, span')].find((e) => {
      const m = middleOf(e);
      return getComputedStyle(e).fontFamily.toLowerCase().includes('ionicons') && m.x > near.left && m.x < near.right && m.y > near.top && m.y < near.bottom;
    });
    let chip = icon;
    while (getComputedStyle(chip).backgroundColor === 'rgba(0, 0, 0, 0)') chip = chip.parentElement;
    const button = icon.closest('button, [role=button], [tabindex]');
    return {
      scroll: () => thumb.scrollIntoView({ block: 'nearest', inline: 'center' }),
      button: () => middleOf(icon),
      picture: () => middleOf(thumb),
      async look(png) {
        const shot = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
        const g = new OffscreenCanvas(shot.width, shot.height).getContext('2d');
        g.drawImage(shot, 0, 0);
        const s = shot.width / innerWidth;
        const color = getComputedStyle(icon).color.match(/\d+/g).slice(0, 3).map(Number);
        const c = middleOf(chip);
        const r = chip.getBoundingClientRect().width / 2;
        let worst = 21;
        let drawn = 0;
        for (let y = -r * s; y < r * s; y++) for (let x = -r * s; x < r * s; x++) {
          const away = Math.hypot(x, y) / s;
          if (away > r - 1) continue;
          const px = [...g.getImageData(Math.round(c.x * s + x), Math.round(c.y * s + y), 1, 1).data].slice(0, 3);
          // The circle's outer band never has any of the icon in it.
          if (away > r - 3) worst = Math.min(worst, contrast(color, px));
          else if (px.every((v, k) => Math.abs(v - color[k]) < 12)) drawn++;
        }
        const b = button.getBoundingClientRect();
        const hits = [[1, 1], [b.width - 1, 1], [1, b.height - 1], [b.width - 1, b.height - 1]];
        return {
          contrast: worst, drawn, width: b.width, height: b.height,
          corners: hits.every(([x, y]) => button.contains(document.elementFromPoint(b.x + x, b.y + y))),
          role: button.getAttribute('role') ?? button.tagName.toLowerCase(),
          label: button.getAttribute('aria-label') ?? '',
          nested: !!button.parentElement.closest('button, [role=button], [tabindex="0"]'),
        };
      },
    };
  };
}
