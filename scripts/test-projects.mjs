// Saved projects in the web version: they are still there after a reload, without a connection and after an update of
// the app, and can be opened, renamed, duplicated and deleted. Then what happens when the browser has no room left or
// keeps nothing. Also that nothing comes from another site.
// `npm run test:projects` after `npm run web:export`; add a folder to keep screenshots. Uses headless Chrome.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { addServiceWorker } from './service-worker.mjs';

const dist = join(import.meta.dirname, '../dist');
const shots = process.argv[2];
const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(join(dist, 'index.html'))) throw new Error('Run `npm run web:export` first.');
if (shots) mkdirSync(shots, { recursive: true });
const fixture = (type) => join(import.meta.dirname, `fixtures/gps.${type}`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const work = mkdtempSync(join(tmpdir(), 'whisker-projects-'));

/** The next version of the app: the same, with one file changed. */
const next = join(work, 'next');
cpSync(dist, next, { recursive: true });
writeFileSync(join(next, 'manifest.json'), `${readFileSync(join(next, 'manifest.json'), 'utf8')}\n`);
addServiceWorker(next);

let site = dist;
let online = true;
const asked = [];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.txt': 'text/plain' };
const server = createServer((req, res) => {
  if (!online) return req.destroy();
  const { pathname } = new URL(req.url, 'http://x');
  asked.push(pathname);
  const path = join(site, normalize(decodeURIComponent(pathname)));
  const file = existsSync(path) && statSync(path).isFile() ? path : join(site, 'index.html');
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const address = `http://127.0.0.1:${server.address().port}/`;

const profile = join(work, 'profile');
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && !ok ? `: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
};

const elsewhere = [];
let chrome;
let send;
let toPick = fixture('jpg');
async function start() {
  rmSync(join(profile, 'DevToolsActivePort'), { force: true });
  chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=420,900', 'about:blank'], { stdio: 'ignore' });
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; !existsSync(portFile) && i < 150; i++) await wait(100);
  await wait(300);
  const port = readFileSync(portFile, 'utf8').split('\n')[0];
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
  let id = 0;
  const waiting = new Map();
  send = (method, params = {}) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  ws.onclose = () => waiting.forEach((w) => w.reject(new Error('Lost the connection to Chrome.')));
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Page.fileChooserOpened') send('DOM.setFileInputFiles', { files: [toPick], backendNodeId: m.params.backendNodeId });
    if (m.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
    if (m.method === 'Network.requestWillBeSent' && !/^(blob|data|about):/.test(m.params.request.url) && !m.params.request.url.startsWith(address)) elsewhere.push(m.params.request.url);
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.error) w?.reject(new Error(m.error.message));
    else w?.resolve(m.result);
  };
  await send('Page.enable');
  await send('Network.enable');
  await send('Page.setInterceptFileChooserDialog', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${inPage})()` });
}
async function quit() {
  const old = chrome;
  const closed = new Promise((r) => old.once('exit', r));
  if (old.exitCode !== null) return;
  await send('Browser.close').catch(() => {});
  const late = setTimeout(() => old.kill(), 5000);
  await closed;
  clearTimeout(late);
}

const run = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const until = async (what, expression) => {
  for (const end = Date.now() + 20_000; Date.now() < end; await wait(100)) {
    const value = await run(expression).catch(() => null); // the page can be between two addresses
    if (value) return value;
  }
  if (shots) await shoot('timed-out');
  throw new Error(`Timed out: ${what}. The page says: ${(await run('document.body.innerText')).replaceAll('\n', ' | ')}`);
};
const shoot = async (name) => {
  if (shots) writeFileSync(join(shots, `${name}.png`), Buffer.from((await send('Page.captureScreenshot')).data, 'base64'));
};
const press = async (label) => {
  const { x, y } = await until(`"${label}" to press`, `window.__find(${JSON.stringify(label)})`);
  for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  await wait(350);
};
const says = (text) => until(`"${text}"`, `document.body.innerText.includes(${JSON.stringify(text)})`);
const saysNow = (text) => run(`document.body.innerText.includes(${JSON.stringify(text)})`);
const home = async (injected) => {
  await send('Page.navigate', { url: 'about:blank' });
  await until('the page to close', `location.href === 'about:blank'`);
  await send('Page.navigate', { url: address });
  if (injected) await run(injected);
  await says('SINGLE TOOLS');
  await wait(500);
};
const names = () => run(`[...document.querySelectorAll('[aria-label^="Delete project "], [aria-label^="More options for project "]')].filter((e) => e.checkVisibility({ visibilityProperty: true })).map((e) => e.getAttribute('aria-label').replace(/^.* project /, ''))`);
const pick = async () => {
  await press('Choose photo');
  await until('the photo to open', `!window.__find('Choose photo') && !document.body.innerText.includes('Opening photo')`);
  await wait(600);
};
/** A photo in Studio, made black and white. */
const edit = async (type = 'jpg') => {
  toPick = fixture(type);
  await press('Studio');
  await pick();
  await press('Color');
  await press('Mono');
  await press('Apply Color & Filters');
  await says('1 edit');
};
/** What Studio exports: its size, and the colour of a corner. */
const exported = async () => {
  await run('window.__out = null');
  await press('Export');
  const out = await until('the exported photo', 'window.__out');
  await press('OK');
  return out;
};
const gray = (o) => o.width === 160 && o.height === 240 && Math.max(...o.corner) - Math.min(...o.corner) < 8;

try {
  await start();
  await home();
  check('nothing is shown before there are projects', !(await saysNow('RECENT PROJECTS')));
  await edit();
  await press('Close');
  await says('RECENT PROJECTS');
  const [first] = await names();
  check('closing Studio saves the project', /^Project \d\d\/\d\d \d\d:\d\d$/.test(first), first);
  check('it asks the browser to keep them', (await run('window.__persist')) === 1);
  check('Home says that clearing the data deletes them', await saysNow('Clearing the site’s data deletes them'));
  await wait(500);
  const thumb = `(() => { const e = [...document.querySelectorAll('img')].find((i) => i.src.startsWith('blob:')); return !!e && e.naturalHeight > 0; })()`;
  check('its picture is shown', await run(thumb));
  await shoot('home');

  await home();
  check('it is there after a reload', (await names()).join() === first, await names());
  check('its picture too', await run(thumb));
  await press(first);
  await says('160×240');
  const again = await exported();
  check('it opens with the edit in it', gray(again), again);
  await press('Close');
  await says('RECENT PROJECTS');

  await press('See all →');
  await press(`More options for project ${first}`);
  await press('Duplicate');
  await until('the copy', `!!window.__find('More options for project ${first} copy')`);
  await press(`More options for project ${first} copy`);
  await press('Rename');
  await run('document.activeElement.select()');
  await send('Input.insertText', { text: 'Fluffy' });
  await press('Save');
  await until('the new name', `!!window.__find('More options for project Fluffy')`);
  check('duplicate and rename', (await names()).join() === `Fluffy,${first}`, await names());
  await shoot('projects');
  await press(`More options for project ${first}`);
  await press('Delete');
  await says('Delete project?');
  await press('Delete');
  await until('one project', `!window.__find('More options for project ${first}')`);
  await home();
  check('delete, and the copy has its own photo', (await names()).join() === 'Fluffy');
  await press('Fluffy');
  await says('160×240');
  check('the copy opens', gray(await exported()));

  // An edit on top, then leaving with a tool still open.
  await press('Stickers');
  await press('Close');
  await says('RECENT PROJECTS');
  check('a tool without changes is no reason to ask', true);
  await press('Fluffy');
  await says('160×240');
  await press('Stickers');
  await press('Add Paw');
  await press('Close');
  await says('Leave without applying?');
  await press('Keep editing');
  check('leaving with a sticker that is not applied asks first', await run(`!!window.__find('Delete sticker')`));
  await shoot('sticker');
  await press('Apply Stickers & Emoji');
  await says('1 edit');
  await press('Close');
  await says('RECENT PROJECTS');
  check('saving again keeps one project and its name', (await names()).join() === 'Fluffy', await names());

  await until('the app to be kept for offline use', `navigator.serviceWorker.ready.then(() => !!navigator.serviceWorker.controller)`);
  await edit('png');
  await press('Close');
  await says('RECENT PROJECTS');
  check('a project from another photo', (await names()).length === 2, await names());
  const all = (await names()).sort().join();

  online = false;
  server.closeAllConnections();
  await home();
  check('offline: the projects are there', (await names()).sort().join() === all, await names());
  await press('Fluffy');
  await says('160×240');
  check('offline: a project opens', (await exported()).width === 160);
  await press('Close');
  await press('Convert & Resize');
  toPick = fixture('jpg');
  await pick();
  check('offline: a photo opens', await saysNow('160×240'));
  online = true;

  // An update of the app, and the browser closed in between.
  const build = `document.querySelector('meta[name=build]').content`;
  await home();
  const old = await run(build);
  site = next;
  await run(`navigator.serviceWorker.getRegistration().then((r) => r.update()).then(() => true)`);
  await until('the update', `navigator.serviceWorker.getRegistration().then((r) => !!r.waiting)`);
  await quit();
  await start();
  await home();
  for (let i = 0; i < 5 && (await run(build)) === old; i++) await home();
  check('the app was updated', (await run(build)) !== old);
  check('updated: the projects are there', (await names()).sort().join() === all, await names());
  await press('Fluffy');
  await says('160×240');
  check('updated: a project opens', (await exported()).width === 160);
  await press('Close');
  await says('RECENT PROJECTS');

  // No room left.
  await send('Storage.overrideQuotaForOrigin', { origin: address.slice(0, -1), quotaSize: 1 });
  await edit();
  await press('Close');
  await says('Could not save project');
  check('no room: it says so', await saysNow('There is no room left for this project'));
  await shoot('no-room');
  await press('Keep editing');
  check('no room: the edit is still there', await saysNow('1 edit'));
  await press('Close');
  await press('Leave without saving');
  await says('RECENT PROJECTS');
  check('no room: the other projects stay', (await names()).sort().join() === all, await names());
  await send('Storage.overrideQuotaForOrigin', { origin: address.slice(0, -1) });

  // A browser that keeps nothing.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `IDBFactory.prototype.open = () => { throw new DOMException('no', 'SecurityError'); };` });
  await home();
  check('not available: the app starts', !(await saysNow('RECENT PROJECTS')));
  await edit();
  await press('Close');
  await says('Could not save project');
  check('not available: it says so', await saysNow('This browser doesn’t let the app keep projects here'));
  await press('Leave without saving');
  await says('SINGLE TOOLS');
  check('not available: you can leave', true);

  check('nothing comes from another site', elsewhere.length === 0, elsewhere);
} catch (e) {
  failed++;
  console.log(`FAIL ${e.message}`);
} finally {
  await quit();
  server.closeAllConnections();
  server.close();
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
console.log(failed ? `\n${failed} failed` : '\nProjects are kept.');
process.exit(failed ? 1 : 0);

/** Runs in the page: finds things to press, and catches the file instead of saving it. */
function inPage() {
  if (location.protocol === 'http:') localStorage.setItem('whisker-shutter:welcome-seen', '1');
  window.__persist = 0;
  if (navigator.storage) {
    navigator.storage.persisted = async () => false;
    navigator.storage.persist = async () => { window.__persist++; return true; };
  }
  window.__find = (label) => {
    const all = [...document.querySelectorAll('[aria-label], div, span')].filter((el) => el.checkVisibility({ visibilityProperty: true }) &&
      (el.getAttribute('aria-label') === label || (!el.children.length && el.textContent.trim() === label)));
    for (const el of all.reverse()) {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
      const top = document.elementFromPoint(x, y);
      if (r.width && top && (el.contains(top) || top.contains(el))) return { x, y };
    }
    return null;
  };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!this.download) return click.call(this);
    fetch(this.href).then((r) => r.blob()).then(createImageBitmap).then((image) => {
      const g = new OffscreenCanvas(image.width, image.height).getContext('2d');
      g.drawImage(image, 0, 0);
      window.__out = { width: image.width, height: image.height, corner: [...g.getImageData(10, 10, 1, 1).data.slice(0, 3)] };
    });
  };
}
