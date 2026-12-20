// Minimal safe Service Worker for «Стоп-кризис» PWA installability.
// Avoids aggressive caching so updates, Prodamus payments, and SOS-chat always stay fresh.
const SW_VERSION = 'sk-pwa-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Pass all requests directly to network.
});