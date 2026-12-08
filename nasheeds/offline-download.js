const CACHE = 'wmc-nasheeds-offline-v1';
const MANIFEST = '/nasheeds/offline-manifest.json';
const WORKER = '/nasheeds/offline-worker.js';
const host = document.getElementById('offline-downloads');
const icon = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg>';

host.innerHTML = `<style>
#offline-downloads{display:flex;align-items:center;gap:4px 12px;max-width:100%;justify-self:start;color:#9eb0af;font:400 12px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
#offline-downloads[hidden],#offline-downloads [hidden]{display:none}
#offline-downloads button{display:inline-flex;align-items:center;gap:6px;flex-shrink:0;min-height:44px;padding:0 3px;color:#c5d2cd;background:transparent;border:0;border-radius:4px;font:inherit;font-size:13px;font-weight:500;cursor:pointer}
#offline-downloads button:hover span{text-decoration:underline;text-underline-offset:3px}
#offline-downloads small{font:inherit;font-variant-numeric:tabular-nums}
#offline-downloads .offline-copy{display:flex;align-items:center;flex-wrap:wrap;gap:3px 10px;min-width:0}
#offline-downloads [data-offline-status]:empty{display:none}
#offline-downloads progress{width:min(88px,24vw);height:4px;border:0;border-radius:4px;overflow:hidden;accent-color:#acc5b4}
#offline-downloads progress::-webkit-progress-bar{background:#ffffff20}
#offline-downloads progress::-webkit-progress-value{background:#acc5b4}
</style><button type="button" data-offline-action disabled>${icon}<span>Download all</span></button><div class="offline-copy"><small data-offline-summary></small><progress data-offline-progress hidden aria-label="Download progress"></progress><small data-offline-status role="status"></small></div>`;

const button = host.querySelector('[data-offline-action]');
const buttonLabel = button.querySelector('span');
const summary = host.querySelector('[data-offline-summary]');
const status = host.querySelector('[data-offline-status]');
const progress = host.querySelector('[data-offline-progress]');
const mb = bytes => (bytes / 1e6).toLocaleString('en-GB', {maximumFractionDigits: 1}) + ' MB';

let files = [];
let manifestResponse;
let manifestVersion;
let manifestSaved = false;
let saved = new Set();
let savedBytes = 0;
let savedTracks = 0;
let totalBytes = 0;
let trackCount = 0;
let recordings = 0;
let active;
let channel;
let refreshGeneration = 0;
let initialised = false;

function present(state, label, message = '') {
  host.hidden = state === 'ready' || state === 'checking';
  host.dataset.state = state;
  button.hidden = host.hidden || state === 'saving' || state === 'waiting' || state === 'unavailable';
  button.disabled = button.hidden;
  buttonLabel.textContent = label;
  progress.hidden = !['saving', 'partial', 'waiting'].includes(state);
  if (totalBytes) summary.textContent = mb(totalBytes);
  status.textContent = message;
}

function displaySaved(message = '') {
  if (saved.size === files.length && manifestSaved) {
    present('ready', '');
  } else if (saved.size) {
    present('partial', 'Resume download', message || savedTracks + ' of ' + recordings + ' recordings saved.');
  } else {
    present('idle', 'Download all', message);
  }
  progress.value = savedBytes;
}

async function setupWorker() {
  const scope = new URL('/nasheeds/', location.href).href;
  const existing = await navigator.serviceWorker.getRegistration(scope);
  if (!existing || existing.scope !== scope || existing.active?.scriptURL !== new URL(WORKER, location.href).href) {
    await navigator.serviceWorker.register(WORKER, {scope: '/nasheeds/'});
  }
  if (navigator.serviceWorker.controller?.scriptURL === new URL(WORKER, location.href).href) return;
  await new Promise((resolve, reject) => {
    const changed = () => {
      if (navigator.serviceWorker.controller?.scriptURL === new URL(WORKER, location.href).href) finish();
    };
    const finish = error => {
      navigator.serviceWorker.removeEventListener('controllerchange', changed);
      clearTimeout(timer);
      if (error) reject(error); else resolve();
    };
    const timer = setTimeout(() => finish(new Error('worker-start')), 20000);
    navigator.serviceWorker.addEventListener('controllerchange', changed);
    changed();
  });
}

async function parseManifest(response) {
  if (!response?.ok) throw new Error('manifest');
  const manifest = await response.clone().json();
  const entries = manifest.files;
  const catalogue = host.archiveCatalogue;
  if (!catalogue?.length || !Array.isArray(entries) || !manifest.version) throw new Error('manifest');
  const valid = entries.every(file => typeof file.url === 'string' && file.url.startsWith('/') &&
    new URL(file.url, location.href).origin === location.origin && ['audio','asset'].includes(file.kind) &&
    Number.isSafeInteger(file.bytes) && file.bytes > 0 && /^[0-9a-f]{40}$/.test(file.revision));
  if (!valid) throw new Error('manifest');

  const tracks = catalogue.flatMap(playlist => playlist.tracks);
  const recordings = new Set(entries.filter(file => file.kind === 'audio').map(file => file.url));
  const assets = new Set(entries.filter(file => file.kind === 'asset').map(file => file.url));
  const required = ['/nasheeds/', '/nasheeds/offline-download.js', ...catalogue.map(playlist => playlist.cover)];
  for (const tag of document.querySelectorAll('link[rel="stylesheet"],link[rel="manifest"],script[src]')) {
    const url = new URL(tag.href || tag.src, location.href);
    if (url.origin === location.origin) required.push(url.pathname + url.search);
  }
  if (new Set(entries.map(file => file.url)).size !== entries.length || !tracks.length ||
      manifest.trackCount !== tracks.length || recordings.size !== new Set(tracks).size ||
      !tracks.every(url => recordings.has(url)) || !required.every(url => assets.has(url))) throw new Error('manifest');
  return manifest;
}

async function loadManifest() {
  const cache = await caches.open(CACHE);
  let response;
  let manifest;
  try {
    response = await fetch(MANIFEST, {cache:'no-store'});
    manifest = await parseManifest(response);
  } catch {
    response = await cache.match(MANIFEST);
    manifest = await parseManifest(response);
  }
  const entries = manifest.files;
  files = entries;
  manifestResponse = response;
  manifestVersion = manifest.version;
  recordings = files.filter(file => file.kind === 'audio').length;
  totalBytes = files.reduce((total, file) => total + file.bytes, 0);
  trackCount = manifest.trackCount || recordings;
  progress.max = totalBytes;
}

function record(file) {
  if (saved.has(file.url)) return;
  saved.add(file.url);
  savedBytes += file.bytes;
  if (file.kind === 'audio') savedTracks++;
}

const playerFiles = new Set(['/nasheeds/', '/nasheeds/offline-download.js']);

function matchesSaved(response, file) {
  return !!response && !!file && response.status === 200 &&
    response.headers.get('X-WMC-Revision') === file.revision &&
    Number(response.headers.get('Content-Length')) === file.bytes;
}

async function inspectSaved(cache) {
  const cachedManifest = await cache.match(MANIFEST);
  const stored = cachedManifest && await cachedManifest.json().catch(() => null);
  const previous = new Map((Array.isArray(stored?.files) ? stored.files : []).map(file => [file?.url, file]));
  const cached = await Promise.all(files.map(file => cache.match(file.url)));
  const valid = files.map((file, i) => matchesSaved(cached[i], file));
  const sameCatalogueSize = stored?.trackCount === trackCount && previous.size === files.length;
  const manifestSaved = sameCatalogueSize && stored.version === manifestVersion && files.every(file => {
    const prior = previous.get(file.url);
    return prior?.kind === file.kind && prior.bytes === file.bytes && prior.revision === file.revision;
  });

  // A cosmetic player release may transparently replace the old shell or download control.
  // Evicted files and changed recordings still use the normal, explicit resume action.
  const outdated = files.filter((file, i) => !valid[i]);
  const completePriorPlayer = sameCatalogueSize && stored.version !== manifestVersion &&
    files.every((file, i) => {
      const prior = previous.get(file.url);
      if (prior?.kind !== file.kind) return false;
      if (prior.revision === file.revision && prior.bytes === file.bytes) return valid[i];
      return playerFiles.has(file.url) && (valid[i] || matchesSaved(cached[i], prior));
    });
  const playerUpdate = completePriorPlayer && outdated.reduce((bytes, file) => bytes + file.bytes, 0) <= 1024 * 1024;
  return {valid, manifestSaved, playerUpdate, outdated, storedVersion: stored?.version};
}

async function refreshPlayerFiles(cache, snapshot) {
  const update = async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      // A tab opened before a newer deployment must never roll a device back.
      const options = {cache: 'no-store', headers: {'X-WMC-Download': '1'}, signal: controller.signal};
      const current = await fetch(MANIFEST, options);
      if (!current.ok || (await current.json()).version !== manifestVersion) return;
      const replacements = await Promise.all(snapshot.outdated.map(file =>
        verifiedFile(file, controller.signal, false)));
      const previous = await cache.match(MANIFEST);
      if (!previous || (await previous.json()).version !== snapshot.storedVersion) return;
      for (const [i, file] of snapshot.outdated.entries()) await cache.put(file.url, replacements[i]);
      await cache.put(MANIFEST, manifestResponse.clone());
    } finally {
      clearTimeout(timeout);
    }
  };
  if (navigator.locks) await navigator.locks.request(CACHE, update);
  else await update();
}

function applySnapshot(snapshot) {
  manifestSaved = snapshot.manifestSaved;
  saved = new Set();
  savedBytes = 0;
  savedTracks = 0;
  files.forEach((file, index) => { if (snapshot.valid[index]) record(file); });
}

async function refreshSaved() {
  if (active || !files.length) return;
  const generation = ++refreshGeneration;
  const cache = await caches.open(CACHE);
  if (active || generation !== refreshGeneration) return;
  let snapshot = await inspectSaved(cache);
  if (!active && generation === refreshGeneration && snapshot.playerUpdate) {
    try { await refreshPlayerFiles(cache, snapshot); }
    catch { /* The previous download remains usable if the update is interrupted. */ }
    snapshot = await inspectSaved(await caches.open(CACHE));
  }
  if (active || generation !== refreshGeneration) return;
  const unchanged = manifestSaved === snapshot.manifestSaved &&
    files.every((file, index) => saved.has(file.url) === snapshot.valid[index]);
  applySnapshot(snapshot);
  if (snapshot.playerUpdate) present('ready', '');
  else if (!unchanged || host.dataset.state === 'checking') displaySaved();
}

async function verifiedFile(file, signal, reportProgress = true) {
  const url = new URL(file.url, location.href);
  url.searchParams.set('__wmc_download', file.revision);
  const response = await fetch(url, {cache:'no-store', signal, headers:{'X-WMC-Download':'1'}});
  if (!response.ok) throw new Error('network');
  if (response.status !== 200 || response.headers.has('Content-Range')) throw new Error('incomplete');
  // Hash exactly the bytes to be stored, including Git's blob header.
  const prefix = new TextEncoder().encode('blob ' + file.bytes + '\0');
  const body = new Uint8Array(prefix.length + file.bytes);
  body.set(prefix);
  let length = 0;
  let lastPaint = 0;
  const copy = chunk => {
    if (chunk.length > file.bytes - length) throw new Error('incomplete');
    body.set(chunk, prefix.length + length);
    length += chunk.length;
    const now = performance.now();
    if (reportProgress && (now - lastPaint > 200 || length === file.bytes)) {
      progress.value = savedBytes + length;
      summary.textContent = mb(progress.value) + ' of ' + mb(totalBytes);
      lastPaint = now;
    }
  };
  if (response.body) {
    const reader = response.body.getReader();
    try {
      for (;;) {
        const {value, done} = await reader.read();
        if (done) break;
        copy(value);
      }
    } finally { reader.releaseLock(); }
  } else {
    copy(new Uint8Array(await response.arrayBuffer()));
  }
  if (length !== file.bytes) throw new Error('incomplete');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', body));
  const revision = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
  if (revision !== file.revision) throw new Error('revision');
  const headers = {
    'Content-Type':response.headers.get('Content-Type') || 'application/octet-stream',
    'Content-Length':String(length),
    'X-WMC-Revision':file.revision
  };
  if (file.kind === 'audio') headers['Accept-Ranges'] = 'bytes';
  return new Response(body.subarray(prefix.length), {status:200, headers});
}

async function download(signal) {
  const cache = await caches.open(CACHE);
  applySnapshot(await inspectSaved(cache));
  if (!manifestSaved) {
    await cache.put(MANIFEST, manifestResponse.clone());
    manifestSaved = true;
  }
  // Save the player and artwork first, so an interrupted download can reopen offline.
  const ordered = [...files.filter(file => file.kind !== 'audio'), ...files.filter(file => file.kind === 'audio')];
  for (const file of ordered) {
    if (signal.aborted) return;
    if (saved.has(file.url)) continue;
    const message = file.kind === 'audio' ?
      'Saving recording ' + (savedTracks + 1) + ' of ' + recordings + '…' : 'Saving the player and artwork…';
    present('saving', '', message + ' Keep this page open.');
    progress.value = savedBytes;
    const response = await verifiedFile(file, signal);
    if (signal.aborted) return;
    await cache.put(file.url, response);
    record(file);
    progress.value = savedBytes;
  }
  // Reopen by name in case storage was cleared during the download.
  applySnapshot(await inspectSaved(await caches.open(CACHE)));
}

function fail(error) {
  let message = 'Download interrupted. Reconnect and try again.';
  if (error.name === 'QuotaExceededError') message = 'Device storage is full. Free up some space, then resume.';
  if (error.message === 'revision' || error.message === 'incomplete') message = 'A file could not be verified. Refresh the archive and resume.';
  if (saved.size) message += ' ' + savedTracks + ' of ' + recordings + ' recordings saved.';
  present('error', saved.size ? 'Resume download' : 'Retry download', message);
}

async function startDownload() {
  if (active) {
    active.abort();
    return;
  }
  ++refreshGeneration;
  active = new AbortController();
  const {signal} = active;
  present('saving', '', 'Preparing download…');
  // Request protection against eviction where the browser offers persistent storage.
  navigator.storage?.persist?.().catch(() => {});
  try {
    if (navigator.locks) {
      const acquired = await navigator.locks.request(CACHE, {ifAvailable:true}, async lock => {
        if (!lock) return false;
        await download(signal);
        return true;
      });
      if (!acquired && !signal.aborted) {
        present('waiting', '', 'Another tab is saving the archive.');
        await navigator.locks.request(CACHE, {signal}, () => download(signal));
      }
    } else {
      await download(signal);
    }
    displaySaved(signal.aborted ? 'Download paused. Saved tracks are kept.' : '');
  } catch (error) {
    if (signal.aborted) displaySaved('Download paused. Saved tracks are kept.');
    else fail(error);
  } finally {
    active = null;
    channel?.postMessage('finished');
  }
}

async function initialise() {
  present('checking', 'Download all', 'Checking offline availability…');
  if (!window.isSecureContext || !('serviceWorker' in navigator) || !('caches' in window) || !crypto.subtle) {
    present('unavailable', 'Download all', 'Offline storage is unavailable in this browser.');
    return;
  }
  try {
    await Promise.all([setupWorker(), loadManifest()]);
    await refreshSaved();
    initialised = true;
  } catch {
    present('error', 'Try again', 'Unable to check the offline archive. Refresh or reconnect and try again.');
  }
}

button.addEventListener('click', () => { if (initialised) startDownload(); else initialise(); });
const refresh = () => { if (initialised) refreshSaved().catch(fail); };
window.addEventListener('pageshow', refresh);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refresh();
});
try {
  if ('BroadcastChannel' in window) {
    channel = new BroadcastChannel(CACHE);
    channel.onmessage = event => { if (event.data === 'finished') refresh(); };
  }
} catch { /* Saving also works when cross-tab notifications are unavailable. */ }
initialise();
