// Fast & fresh Service Worker for «Стоп-кризис» PWA.
// - Pre-caches static compiled tailwind.min.css, manifest.json, and icons for instant 0ms styling.
// - HTML navigations race network against a 450ms timer when cached: fast networks get fresh HTML
//   immediately; slower networks/VPN open instantly from cache while updating in the background.
// - Immutable CDN libraries (Chart.js, Lenis, GSAP) and Google Fonts use Cache-First.
// - API calls, Prodamus payments, Yandex.Metrika, and query-param HTML URLs always bypass cache.
const CACHE_NAME = 'sk-shell-v14';
const CDN_CACHE_NAME = 'sk-cdn-v1';
const NAV_NETWORK_TIMEOUT_MS = 450;
const SHELL_ASSETS = [
  './tailwind.min.css',
  './manifest.json',
  './icon-192.png',
  './icon-192-maskable.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './apple-touch-icon.png',
  './favicon.png'
];
const ALLOWED_CDN_HOSTS = new Set([
  'cdn.jsdelivr.net',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
]);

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
      .then((keys) => Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== CDN_CACHE_NAME)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Cache-First for static versioned CDN scripts & Google Fonts (eliminates VPN startup lag)
  if (ALLOWED_CDN_HOSTS.has(url.hostname)) {
    event.respondWith(
      caches.open(CDN_CACHE_NAME).then((cache) => {
        return cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((networkResp) => {
            if (networkResp && (networkResp.ok || networkResp.type === 'opaque')) {
              cache.put(req, networkResp.clone()).catch(() => {});
            }
            return networkResp;
          });
        });
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith('/stop-krizis/')) return;

  // Never intercept HTML/page URLs with query params (?paid=, ?order=, ?install=1, ?sk_k=, ?no_ym=, etc.)
  const isShellAsset = /\.(png|json|css)$/i.test(url.pathname);
  if (url.search && !isShellAsset) return;

  const isNav = req.mode === 'navigate' || url.pathname === '/stop-krizis/' || url.pathname === '/stop-krizis/index.html';
  if (isNav) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        const networkPromise = fetch(req, { cache: 'no-cache' })
          .then((networkResp) => {
            if (networkResp && networkResp.ok && networkResp.type === 'basic') {
              cache.put('./', networkResp.clone()).catch(() => {});
            }
            return networkResp;
          })
          .catch(() => null);

        return cache.match('./').then((cached) => {
          if (!cached) {
            return networkPromise.then((resp) => resp || new Response('Offline', { status: 503 }));
          }
          return new Promise((resolve) => {
            let settled = false;
            const timer = setTimeout(() => {
              if (!settled) {
                settled = true;
                resolve(cached);
              }
            }, NAV_NETWORK_TIMEOUT_MS);

            networkPromise.then((resp) => {
              clearTimeout(timer);
              if (!settled) {
                settled = true;
                resolve(resp || cached);
              }
            });
          });
        });
      })
    );
    return;
  }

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
