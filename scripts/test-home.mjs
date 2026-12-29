// Checks the delete button on Home's project cards: easy to see on any picture, easy to touch, named
// for screen readers, and it still asks first. `npm run test:home` after `npm run web:export`; add a
// folder to keep screenshots. Uses headless Chrome (CHROME_PATH to pick one).
// The web version has no saved projects, so the page gets a made-up list instead of projectStore.web.ts.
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
const picture = (i) => `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360">${PICTURES[NAMES[i]]}</svg>`;

/** Runs in the page instead of projectStore.web.ts. */
function store(exports, names) {
  const image = (i) => ({ uri: `/picture/${i}.svg`, width: 480, height: 360 });
  window.__projects = names.map((name, i) => ({ id: `p${i}`, name, current: image(i), original: image(i), thumbUri: image(i).uri, steps: i, updatedAt: 1_760_000_000_000 }));
  exports.PROJECTS_SUPPORTED = true;
  exports.listProjects = async () => [...window.__projects];
  exports.getProject = async (id) => { window.__opened = id; return null; };
  exports.deleteProject = async (id) => { window.__projects = window.__projects.filter((p) => p.id !== id); };
  exports.saveProject = exports.duplicateProject = exports.renameProject = async () => { throw new Error('Not in this test.'); };
}
function withProjects(js) {
  const at = js.indexOf('Saved projects are not available');
  if (at < 0) return js;
  const start = js.lastIndexOf('__d(function(', at);
  const params = js.slice(start).match(/^__d\(function\(([^)]*)\)/)[1].split(',');
  const end = js.slice(at).match(/\},(\d+),\[\]\);/);
  swapped = true;
  return `${js.slice(0, start)}__d(function(${params}){(${store})(${params[5]},${JSON.stringify(NAMES)})},${end[1]},[]);${js.slice(at + end.index + end[0].length)}`;
}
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
  const press = async (text) => tap(await until(`"${text}"`, `window.__middle(${JSON.stringify(text)})`));
  const left = () => run('window.__projects.length');

  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
  for (const [device, width, height] of [['phone', 390, 844], ['tablet', 820, 1180]]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
    await send('Page.navigate', { url: 'about:blank' });
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
    await until('Home', `window.__middle('RECENT PROJECTS')`);
    if (!swapped) throw new Error('The made-up project list did not get into the page.');
    await run('document.fonts.ready.then(() => true)');
    await wait(1000);

    for (const [i, name] of NAMES.entries()) {
      await run(`window.__card(${i}).scroll()`);
      await wait(200);
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      if (shots) writeFileSync(join(shots, `home-${device}-${i}.png`), Buffer.from(data, 'base64'));
      const b = await run(`window.__card(${i}).look(${JSON.stringify(data)})`);
      check(`${device}, ${name}, contrast`, b.contrast >= 3 && b.drawn > 100, `${b.contrast.toFixed(1)}:1 at worst, ${b.drawn} icon pixels`);
      check(`${device}, ${name}, touch area`, b.width >= 48 && b.height >= 48 && b.corners, `${b.width}x${b.height}`);
      check(`${device}, ${name}, screen reader`, b.role === 'button' && b.label === `Delete project ${name}` && !b.nested, `${b.role} "${b.label}"${b.nested ? ', inside another button' : ''}`);
    }

    await run('window.__card(1).scroll()');
    await tap(await run('window.__card(1).bin()'));
    check(`${device}, asks first`, (await run(`document.querySelector('[role=alertdialog]')?.innerText.includes('White') ?? false`)) && (await left()) === NAMES.length);
    if (shots) writeFileSync(join(shots, `home-${device}-asks.png`), Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
    await press('Cancel');
    check(`${device}, Cancel keeps it`, (await left()) === NAMES.length);
    await tap(await run('window.__card(1).bin()'));
    await press('Delete');
    check(`${device}, Delete removes only that one`, (await run('window.__projects.map((p) => p.id).join()')) === 'p0,p2,p3,p4' && !(await run(`!!window.__middle('White')`)));
    await tap(await run('window.__card(0).picture()'));
    check(`${device}, the picture opens the project`, (await run('window.__opened')) === 'p0');
  }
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
console.log(failed ? `\n${failed} failed` : '\nThe delete button is fine on every picture.');
process.exit(failed ? 1 : 0);

/** Runs in the page: finds a card's delete button and measures it on a screenshot. */
function inPage() {
  if (location.protocol === 'http:') localStorage.setItem('whisker-shutter:welcome-seen', '1');
  const middleOf = (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  window.__middle = (text) => {
    const el = [...document.querySelectorAll('div, span')].reverse().find((e) => !e.children.length && e.textContent.trim() === text);
    return el ? middleOf(el) : null;
  };
  const light = (rgb) => {
    const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  window.__card = (i) => {
    const thumb = [...document.querySelectorAll('img[src*="/picture/"]')][i];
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
      bin: () => middleOf(icon),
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
