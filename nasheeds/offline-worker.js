// The Download all button owns writes to this cache. Only complete files go in it.
const archiveCache = 'wmc-nasheeds-offline-v1';
const archivePath = '/nasheeds/';
const freshFiles = new Set([
  '/nasheeds/offline-manifest.json',
  '/nasheeds/offline-download.js',
]);

self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

function savedFile(url) {
  return caches.match(url, { cacheName: archiveCache, ignoreVary: true }).catch(() => undefined);
}

// Use the latest player when online. Bound the wait on a weak connection in the car.
async function freshOrSaved(request, key) {
  const saved = await savedFile(key);
  if (!saved) return fetch(request);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2000);
  try {
    const response = await fetch(request, { signal: controller.signal });
    return response.ok ? response : saved;
  } catch {
    return saved;
  } finally {
    clearTimeout(timeout);
  }
}

function matchesIfRange(request, saved) {
  const condition = request.headers.get('If-Range');
  if (!condition) return true;
  if (condition.startsWith('"')) return condition === saved.headers.get('ETag');
  const modified = Date.parse(saved.headers.get('Last-Modified'));
  return Number.isFinite(modified) && modified <= Date.parse(condition);
}

async function fromSaved(request, saved) {
  if (request.method === 'HEAD') return new Response(null, { headers: saved.headers });
  const range = request.headers.get('Range');
  if (!range || !matchesIfRange(request, saved)) return saved;

  // Native players (especially Safari) probe small ranges and seek within the track.
  // An unsupported unit or multipart range may receive the complete 200 response.
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  if (!match || (!match[1] && !match[2])) return saved;

  const blob = await saved.blob();
  const size = blob.size;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  const headers = new Headers(saved.headers);
  headers.delete('Content-Encoding');
  headers.delete('Transfer-Encoding');
  headers.set('Accept-Ranges', 'bytes');
  if (start >= size || start > end) {
    headers.set('Content-Range', `bytes */${size}`);
    headers.set('Content-Length', '0');
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(blob.slice(start, end + 1), { status: 206, headers });
}

async function savedOrNetwork(request) {
  // Use a GET cache key even for native HEAD probes and byte-range requests.
  const saved = await savedFile(request.url);
  return saved && saved.status === 200 ? fromSaved(request, saved) : fetch(request);
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !['GET', 'HEAD'].includes(request.method)) return;
  if (request.headers.get('X-WMC-Download') === '1') return;

  if (request.mode === 'navigate') {
    if ([archivePath, archivePath + 'index.html'].includes(url.pathname)) {
      event.respondWith(freshOrSaved(request, new URL(archivePath, self.location.origin).href));
    }
    return;
  }
  if (request.method === 'GET' && freshFiles.has(url.pathname)) {
    event.respondWith(freshOrSaved(request, url.origin + url.pathname));
    return;
  }
  // Controlled archive pages also request artwork and media from /wmc/ and /1/.
  // Only entries in this archive's named cache are eligible for offline delivery.
  event.respondWith(savedOrNetwork(request));
});
