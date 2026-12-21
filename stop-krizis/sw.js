// Fast & fresh Service Worker for «Стоп-кризис» PWA.
// HTML navigations use Network-First (with cache fallback offline) so every GitHub deploy
// takes effect immediately on the first open in Threads, Instagram, Chrome, and Safari.
// Static icons and manifest use Stale-While-Revalidate for instant rendering.
// API calls, Prodamus payments, Yandex.Metrika, and query-param URLs always bypass the cache.
const CACHE_NAME = 'sk-shell-v3';
const SHELL_ASSETS = [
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

  // Never intercept URLs with query params (?paid=, ?order=, ?install=1, ?sk_k=, ?no_ym=, etc.)
  if (url.search) return;

  const isNav = req.mode === 'navigate' || url.pathname === '/stop-krizis/' || url.pathname === '/stop-krizis/index.html';
  if (isNav) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((networkResp) => {
          if (networkResp && networkResp.ok && networkResp.type === 'basic') {
            const copy = networkResp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./', copy)).catch(() => {});
          }
          return networkResp;
        })
        .catch(() => caches.open(CACHE_NAME).then((cache) => cache.match('./')))
    );
    return;
  }

  const isShellAsset = /\.(png|json)$/i.test(url.pathname);
  if (!isShellAsset) return;

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.match(req).then((cached) => {
        const networkFetch = fetch(req).then((networkResp) => {
          if (networkResp && networkResp.ok && networkResp.type === 'basic') {
            cache.put(req, networkResp.clone()).catch(() => {});
          }
          return networkResp;
        }).catch(() => cached);

        return cached || networkFetch;
      });
    })
  );
});