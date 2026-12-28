// Keeps this version of Whisker Shutter on the device, so it opens without a connection.
// scripts/service-worker.mjs fills in the two lines below when the web version is built.
const BUILD_ID = '%BUILD_ID%';
const FILES = new Set(['%FILES%']);

const PREFIX = 'whisker-';
const CACHE = PREFIX + BUILD_ID;
const address = (name) => name.split('/').map(encodeURIComponent).join('/');

async function store(cache, name) {
  const response = await fetch(address(name), { cache: 'no-cache' });
  if (!response.ok || response.redirected) throw new Error(`${name}: ${response.status}`);
  // Just after an upload the page can still be another version's.
  if (name === '/') {
    if (!(await response.clone().text()).includes(BUILD_ID)) throw new Error('the page is from another version');
  } else if (response.headers.get('Content-Type')?.includes('text/html')) {
    throw new Error(`${name} is missing`);
  }
  await cache.put(address(name), response);
}

// All files or nothing. No skipWaiting: a new version starts once the app has been closed.
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE);
        await Promise.all([...FILES].map((name) => store(cache, name)));
      } catch (e) {
        await caches.delete(CACHE);
        throw e;
      }
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CACHE);
      await Promise.all(old.map((key) => caches.delete(key)));
      await self.clients.claim(); // the very first visit also works offline from here on
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const name = decodeURIComponent(url.pathname);
  if (!FILES.has(name)) return; // a wrong address still gets the host's "not found" page
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      return (await cache.match(address(name), { ignoreVary: true })) ?? fetch(request);
    })(),
  );
});
