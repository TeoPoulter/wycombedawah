const SHELL = 'wmc-hifz-shell-v15';
const FILES = ['./', 'index.html', 'style.css', 'app.mjs', 'model.mjs', 'storage.mjs',
  'catalogue.json', 'manifest.webmanifest', '../wmc/wmc-logo.png',
  '../wmc/icons/wmc-app-192-v1.png', '../wmc/icons/wmc-app-512-v1.png', '../wmc/icons/wmc-apple-152-v1.png', '../wmc/icons/wmc-apple-167-v1.png', '../wmc/icons/wmc-apple-180-v1.png', '../wmc/icons/wmc-favicon-16-v1.png', '../wmc/icons/wmc-favicon-32-v1.png', '../wmc/icons/wmc-favicon-48-v1.png', '../wmc/icons/wmc-maskable-512-v1.png'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('wmc-hifz-shell-') && key !== SHELL).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const supported = FILES.map(path => new URL(path, self.registration.scope).href);
  const canonical = event.request.mode === 'navigate' ? new URL('./', self.registration.scope).href : url.href;
  if (!supported.includes(canonical)) return;
  event.respondWith((async () => {
    const cache = await caches.open(SHELL), saved = await cache.match(canonical);
    return saved || fetch(event.request);
  })());
});
