/* Trasco Express — تراسكو إكسبريس
 * Service worker: keeps the app shell on the device so an installed app opens
 * offline instead of showing the browser's error page.
 *
 * Strategy:
 *   - app shell (index.html, app.js, styles.css, manifest, icons, logo) -> cache first
 *   - navigations -> network first, falling back to the cached shell
 *   - anything else same-origin -> network first, cached copy as fallback
 *   - /api/* is never intercepted and never cached
 *
 * Bump CACHE_VERSION on a deploy that must replace the cached shell.
 */
const CACHE_VERSION = 'trasco-express-v1';
const SHELL_CACHE = CACHE_VERSION + '-shell';
const RUNTIME_CACHE = CACHE_VERSION + '-runtime';

const SHELL_URLS = [
  '/',
  '/index.html',
  '/app.js',
  '/styles.css',
  '/manifest.json',
  '/assets/logo.jpg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-512.png'
];
const SHELL_PATHS = new Set(SHELL_URLS);

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // One URL at a time: a single miss must not fail the whole install.
    await Promise.all(SHELL_URLS.map((url) =>
      cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
    ));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => {
      if (key !== SHELL_CACHE && key !== RUNTIME_CACHE) return caches.delete(key);
      return undefined;
    }));
    await self.clients.claim();
  })());
});

function isApi(pathname) {
  return pathname === '/api' || pathname.indexOf('/api/') === 0;
}

async function cacheFirst(request) {
  const cached = await caches.match(request, { cacheName: SHELL_CACHE });
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok && response.type === 'basic') {
    const cache = await caches.open(SHELL_CACHE);
    cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === 'basic') {
      cache.put(request, response.clone());
    }
    return response;
  } catch (err) {
    const cached = await caches.match(request);
    if (cached) return cached;
    throw err;
  }
}

async function handleNavigate(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok && !response.redirected) {
      const cache = await caches.open(SHELL_CACHE);
      cache.put('/index.html', response.clone());
    }
    return response;
  } catch (err) {
    const shell = (await caches.match('/index.html')) ||
      (await caches.match('/')) ||
      (await caches.match('index.html'));
    if (shell) return shell;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }
  if (url.origin !== self.location.origin) return; // fonts, Leaflet CDN, uploads elsewhere
  if (isApi(url.pathname)) return;                 // the API is never cached or served from cache
  if (request.headers.has('range')) return;        // partial/media reads go straight to the network

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigate(request));
    return;
  }
  if (SHELL_PATHS.has(url.pathname)) {
    event.respondWith(cacheFirst(request));
    return;
  }
  event.respondWith(networkFirst(request));
});
