// Fast & safe Service Worker for «Стоп-кризис» PWA.
// Uses Stale-While-Revalidate ONLY for the static app shell so opening from
// the home screen skips the 3-4s network wait while silently updating in background.
// API calls, Prodamus payments, Yandex.Metrika, and query-param URLs always go directly to network.
const CACHE_NAME = 'sk-shell-v2';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './favicon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith('/stop-krizis/')) return;

  // Never intercept URLs with query params (?paid=, ?order=, ?no_ym=, ?v=2, etc.)
  if (url.search) return;

  const isNav = req.mode === 'navigate' || url.pathname === '/stop-krizis/' || url.pathname === '/stop-krizis/index.html';
  const isShellAsset = /\.(png|json)$/i.test(url.pathname);
  if (!isNav && !isShellAsset) return;

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) => {
      const cacheKey = isNav ? './' : req;
      return cache.match(cacheKey).then((cached) => {
        const networkFetch = fetch(req).then((networkResp) => {
          if (networkResp && networkResp.ok && networkResp.type === 'basic') {
            cache.put(cacheKey, networkResp.clone()).catch(() => {});
          }
          return networkResp;
        }).catch(() => cached);

        return cached || networkFetch;
      });
    })
  );
});