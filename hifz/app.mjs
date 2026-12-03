import { filterSurahs, trackKey, formatTime, formatBytes, safeResume, initialSelection, savedRecordingMatches } from './model.mjs';
import { createAudioStore, downloadAudio, validateAudio } from './storage.mjs';

const $ = id => document.getElementById(id);
const audio = $('audio');
const store = createAudioStore();
const prefsKey = 'wmc-hifz-preferences-v1';
const positionsKey = 'wmc-hifz-positions-prayer-v2';
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Playback works without preferences. */ } };
let catalogue, state, saved = new Map(), outdated = new Map(), savedOnly = false, selectionVersion = 0;
let objectURL, currentRecording, job, offlineReady = false, storageAvailable = true, customBusy = false;
let lastPositionWrite = 0;
const positions = read(positionsKey, {});
const currentKey = () => trackKey(state.reciter, state.surah);
const surah = () => catalogue.surahs.find(s => s.number === state.surah);
const defaultRecording = () => surah().recordings[state.reciter];
const icon = (button, name) => button.querySelector('use').setAttribute('href', `#i-${name}`);
const status = message => { $('player-status').textContent = message; };
const notice = message => { $('app-notice').textContent = message; $('app-notice').hidden = !message; };

async function setUpOffline() {
  if (!('serviceWorker' in navigator) || !('caches' in window)) {
    notice('This browser can stream recordings, but offline saving needs Safari or Chrome in a normal browsing window.');
    return false;
  }
  let timer;
  try {
    await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
    await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Offline setup timed out')), 20000);
    })]);
    offlineReady = true;
    return true;
  } catch {
    notice('The page could not finish setting up offline listening. Reconnect and reload before saving a recording.');
    return false;
  } finally { clearTimeout(timer); }
}
const offlineSetup = setUpOffline();

function renderList() {
  if (!catalogue) return;
  const matches = filterSurahs(catalogue.surahs, { query: $('surah-search').value,
    juz: $('juz-filter').value, savedOnly, saved: new Set(saved.keys()) });
  const fragment = document.createDocumentFragment();
  for (const s of matches) {
    const button = document.createElement('button');
    button.className = 'surah-item'; button.type = 'button'; button.dataset.surah = s.number;
    button.setAttribute('aria-current', String(s.number === state.surah));
    const hasSaved = ['ahmed', 'yasser'].some(reciter => saved.has(trackKey(reciter, s.number)));
    button.setAttribute('aria-label', `${s.number}. ${s.name}${hasSaved ? ', recording saved' : ''}`);
    const number = document.createElement('span'); number.className = 'surah-number'; number.textContent = String(s.number).padStart(2, '0');
    const copy = document.createElement('span'); copy.className = 'surah-copy';
    const name = document.createElement('b'); name.textContent = s.name;
    const meta = document.createElement('small');
    if (hasSaved) { const dot = document.createElement('span'); dot.className = 'saved-dot'; dot.setAttribute('aria-hidden', 'true'); meta.append(dot); }
    meta.append(`${s.ayahs} ayahs · Juz ${s.juz.map(j => j.juz).join(', ')}`);
    copy.append(name, meta);
    const ar = document.createElement('span'); ar.className = 'list-arabic'; ar.lang = 'ar'; ar.dir = 'rtl'; ar.textContent = s.arabic;
    button.append(number, copy, ar); fragment.append(button);
  }
  $('surah-list').replaceChildren(fragment);
  $('list-count').textContent = `${matches.length} / 114`;
  $('empty').hidden = matches.length > 0;
  $('surah-list').hidden = matches.length === 0;
}

function updateConnection() {
  if (state) renderSave();
}

function renderSave() {
  const key = currentKey(), meta = saved.get(key), source = defaultRecording(), previous = outdated.get(key);
  const button = $('save');
  button.classList.toggle('is-saved', !!meta);
  icon(button, meta ? 'check' : 'save');
  button.querySelector('span').textContent = meta ? 'Saved offline' : job ? `Saving ${job.name}…` : !source ? 'No recording added' : previous ? 'Update download' : 'Save offline';
  button.disabled = !!meta || !!job || customBusy || !source || !navigator.onLine || !storageAvailable;
  $('cancel-save').hidden = !job;
  $('download-progress').hidden = !job;
  $('audio-file').disabled = !!job || customBusy || !storageAvailable;
  $('remove').hidden = !meta && !previous;
  $('remove').disabled = !!job || customBusy;
  $('remove').textContent = meta?.kind === 'custom' ? 'Restore default recording' : 'Remove download';
  $('save-note').textContent = meta ? `Available on this device · ${formatBytes(meta.bytes)}`
    : source ? `${source.bytes ? `${formatBytes(source.bytes)} · ` : ''}Save before your journey to listen without signal.`
    : 'Add your preferred recording below.';
  const all = [...saved.values(), ...outdated.values()];
  const total = all.reduce((sum, item) => sum + item.bytes, 0);
  $('storage-info').textContent = all.length ? `${all.length} recording${all.length === 1 ? '' : 's'} · ${formatBytes(total)}${outdated.size ? ` · ${outdated.size} awaiting replacement` : ''}` : 'No recordings saved yet.';
  $('custom-name').hidden = meta?.kind !== 'custom';
  $('custom-name').textContent = meta?.kind === 'custom' ? meta.name : '';
}

function renderSource() {
  const meta = saved.get(currentKey()), source = defaultRecording();
  if (meta?.kind === 'custom') {
    $('source-description').textContent = `${meta.name}. Your own audio file; its reciter, surah and riwayah have not been independently checked.`;
    $('source-link').hidden = true;
  } else if (source) {
    $('source-description').textContent = source.description;
    $('source-link').href = source.source;
    $('source-link').hidden = false;
  } else {
    $('source-description').textContent = 'No matching recording has been added yet.';
    $('source-link').hidden = true;
  }
}

function rememberPosition() {
  if (!state || !currentRecording || audio.readyState < 1 || !Number.isFinite(audio.currentTime)) return;
  positions[currentRecording.key] = { source: currentRecording.identity, time: audio.currentTime };
  write(positionsKey, positions);
}

async function selectRecording({ scroll = false } = {}) {
  const version = ++selectionVersion;
  currentRecording = null;
  audio.pause();
  audio.removeAttribute('src'); audio.load();
  if (objectURL) { URL.revokeObjectURL(objectURL); objectURL = null; }
  $('play').disabled = true; $('seek').disabled = true; $('seek').value = 0;
  $('elapsed').textContent = '0:00'; $('duration').textContent = '—:—';
  const s = surah(), source = defaultRecording();
  $('surah-arabic').textContent = s.arabic;
  $('surah-name').textContent = s.name;
  $('surah-meta').textContent = `${s.ayahs} ayahs · Juz ${s.juz.map(j => j.juz).join(', ')}`;
  document.querySelectorAll('input[name=reciter]').forEach(input => { input.checked = input.value === state.reciter; });
  renderList(); renderSource(); renderSave(); status('');
  write(prefsKey, state);
  document.title = `${s.name} · WMC Hifdh`;
  if (scroll && matchMedia('(max-width: 680px)').matches) $('player-panel').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  let stored;
  try { stored = storageAvailable ? await store.get(currentKey()) : null; }
  catch { storageAvailable = false; notice('Saved recordings cannot be accessed in this browser. You can still stream while connected.'); }
  if (version !== selectionVersion) return;
  if (stored && savedRecordingMatches(stored.meta, source)) {
    objectURL = URL.createObjectURL(stored.blob);
    currentRecording = { url: objectURL, offline: true, key: currentKey(), identity: stored.meta.kind === 'custom' ? `custom:${stored.meta.savedAt}` : source.url };
  } else {
    // Browser storage can be evicted. Never show a stale "Saved offline" marker.
    if (saved.delete(currentKey())) { renderList(); renderSource(); renderSave(); }
    if (source) currentRecording = { url: source.url, offline: false, key: currentKey(), identity: source.url };
  }
  if (!currentRecording) { status(`A prayer recording for ${catalogue.reciters[state.reciter].name} hasn’t been added for this surah. Choose the other reciter, or add your own recording below.`); return; }
  audio.preload = 'metadata';
  audio.src = currentRecording.url;
  $('play').disabled = false;
  if (!navigator.onLine && !currentRecording.offline) status('This recording is not saved on this device. Connect to the internet to listen or save it.');
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: s.name, artist: catalogue.reciters[state.reciter].name,
      album: 'WMC Hifdh', artwork: [{ src: new URL('../wmc/wmc-logo.png', location.href).href, sizes: '2000x2000', type: 'image/png' }] });
  }
}

function updatePlayState() {
  const playing = !audio.paused;
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  icon($('play'), playing ? 'pause' : 'play');
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
}
async function play() {
  if (!currentRecording) return;
  try { status(''); await audio.play(); }
  catch (error) { if (error.name !== 'AbortError') status(!navigator.onLine && !currentRecording.offline
    ? 'This recording needs a connection. Choose a saved recording to listen offline.'
    : 'The recording could not play. Try again, or choose your own audio file below.'); }
}
function seekBy(seconds) {
  if (Number.isFinite(audio.duration)) audio.currentTime = Math.max(0, Math.min(audio.duration, audio.currentTime + seconds));
}
function updateMediaPosition() {
  if (navigator.mediaSession?.setPositionState && Number.isFinite(audio.duration) && audio.duration > 0) {
    try { navigator.mediaSession.setPositionState({ duration: audio.duration, playbackRate: audio.playbackRate,
      position: Math.min(audio.currentTime, audio.duration) }); } catch { /* Not supported by every browser. */ }
  }
}
function savingError(error) {
  if (error.name === 'AbortError') return 'Download cancelled. Nothing incomplete was saved.';
  if (error.name === 'QuotaExceededError') return 'There isn’t enough space on this device. Remove a saved recording and try again.';
  if (error instanceof TypeError) return 'The download could not finish. Check your connection and try again.';
  return error.message || 'The recording could not be saved.';
}
async function refreshSaved() {
  const entries = await store.list();
  saved = new Map(); outdated = new Map();
  for (const [key, meta] of entries) {
    const [reciter, number] = key.split('-');
    const source = catalogue.surahs.find(s => s.number === Number(number))?.recordings[reciter];
    (savedRecordingMatches(meta, source) ? saved : outdated).set(key, meta);
  }
  renderList(); renderSave(); renderSource();
}
async function ensureOffline() {
  if (!offlineReady && !await offlineSetup) throw new Error('Offline setup is not ready. Reconnect and reload the page, then try again.');
}

$('surah-list').addEventListener('click', event => {
  const item = event.target.closest('[data-surah]');
  if (!item) return;
  rememberPosition(); state.surah = Number(item.dataset.surah); selectRecording({ scroll: true });
});
document.querySelectorAll('input[name=reciter]').forEach(input => input.addEventListener('change', () => {
  if (!state) return;
  rememberPosition(); state.reciter = input.value; selectRecording();
}));
$('surah-search').addEventListener('input', renderList);
$('juz-filter').addEventListener('change', renderList);
$('saved-filter').addEventListener('click', () => {
  savedOnly = !savedOnly; $('saved-filter').setAttribute('aria-pressed', String(savedOnly)); renderList();
});
$('play').addEventListener('click', () => { if (audio.paused) play(); else { rememberPosition(); audio.pause(); } });
$('back').addEventListener('click', () => seekBy(-15));
$('forward').addEventListener('click', () => seekBy(15));
$('seek').addEventListener('input', event => { if (Number.isFinite(audio.duration)) audio.currentTime = Number(event.target.value); });
$('repeat').addEventListener('click', () => {
  audio.loop = !audio.loop;
  $('repeat').setAttribute('aria-pressed', String(audio.loop));
  $('repeat').querySelector('span').textContent = audio.loop ? 'Repeat on' : 'Repeat off';
});
$('speed').addEventListener('change', event => { audio.playbackRate = Number(event.target.value); updateMediaPosition(); });
audio.addEventListener('loadedmetadata', () => {
  if (!Number.isFinite(audio.duration)) return;
  $('seek').max = audio.duration; $('seek').disabled = false; $('duration').textContent = formatTime(audio.duration);
  const position = positions[currentKey()];
  audio.currentTime = safeResume(position?.source && position.source === currentRecording?.identity ? position.time : 0, audio.duration);
  updateMediaPosition();
});
audio.addEventListener('timeupdate', () => {
  $('seek').value = audio.currentTime; $('elapsed').textContent = formatTime(audio.currentTime);
  if (Date.now() - lastPositionWrite > 4000) { rememberPosition(); lastPositionWrite = Date.now(); }
});
audio.addEventListener('play', updatePlayState);
audio.addEventListener('pause', () => { updatePlayState(); updateMediaPosition(); });
audio.addEventListener('seeked', updateMediaPosition);
audio.addEventListener('playing', () => { status(''); updateMediaPosition(); });
audio.addEventListener('waiting', () => { if (!audio.paused) status('Buffering… Save this recording for uninterrupted listening.'); });
audio.addEventListener('error', () => {
  if (!currentRecording) return;
  status(!navigator.onLine && !currentRecording.offline ? 'This recording isn’t saved on this device. Choose a saved recording to listen offline.'
    : 'The audio source is unavailable or this format cannot play in your browser. Try again or choose another file.');
});

$('save').addEventListener('click', async () => {
  if (job || !defaultRecording() || saved.has(currentKey())) return;
  const key = currentKey(), source = defaultRecording(), name = surah().name;
  const controller = new AbortController(); job = { key, name, controller };
  const progress = $('download-progress'); progress.value = 0;
  renderSave(); status('');
  try {
    await ensureOffline(); controller.signal.throwIfAborted();
    const blob = await downloadAudio(source.url, { signal: controller.signal, expectedBytes: source.bytes, onProgress(received, total) {
      if (total) progress.value = received / total * 100; else progress.removeAttribute('value');
      $('save-note').textContent = `Saving ${name} · ${formatBytes(received)}${total ? ` of ${formatBytes(total)}` : ''}`;
    } });
    controller.signal.throwIfAborted();
    await store.put(key, blob, { kind: 'default', name, source: source.url });
    await refreshSaved();
    navigator.storage?.persist?.().catch(() => {});
    if (key === currentKey()) {
      // Switch immediately to the complete local file before a connection can drop.
      const wasPlaying = !audio.paused;
      rememberPosition(); await selectRecording();
      if (wasPlaying) await play();
      status('Saved. This recording is ready without signal.');
    } else notice(`${name} has been saved for offline listening.`);
  } catch (error) { status(savingError(error)); }
  finally { job = null; renderSave(); }
});
$('cancel-save').addEventListener('click', () => job?.controller.abort());
$('audio-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file || job) return;
  const key = currentKey(); customBusy = true; renderSave(); status('Saving your recording…');
  try {
    await ensureOffline(); await validateAudio(file);
    await store.put(key, file, { kind: 'custom', name: file.name });
    positions[key] = 0; write(positionsKey, positions);
    await refreshSaved();
    navigator.storage?.persist?.().catch(() => {});
    if (key === currentKey()) { await selectRecording(); status('Your recording is saved and ready offline.'); }
  } catch (error) { status(savingError(error)); }
  finally { customBusy = false; event.target.value = ''; renderSave(); }
});
$('remove').addEventListener('click', async () => {
  if (job || customBusy) return;
  const key = currentKey(), custom = saved.get(key)?.kind === 'custom';
  if (custom && !confirm('Remove your custom recording from this device and restore the default?')) return;
  try {
    await store.remove(key); positions[key] = 0; write(positionsKey, positions);
    await refreshSaved(); await selectRecording();
    status(custom ? 'Default recording restored.' : 'Download removed from this device.');
  } catch (error) { status(savingError(error)); }
});
window.addEventListener('online', updateConnection);
window.addEventListener('offline', updateConnection);
window.addEventListener('pagehide', rememberPosition);
document.addEventListener('visibilitychange', () => { if (document.hidden) rememberPosition(); });
if ('mediaSession' in navigator) {
  const handlers = { play, pause: () => { rememberPosition(); audio.pause(); }, seekbackward: event => seekBy(-(event.seekOffset || 15)),
    seekforward: event => seekBy(event.seekOffset || 15), seekto: event => { audio.currentTime = event.seekTime; } };
  for (const [action, handler] of Object.entries(handlers)) { try { navigator.mediaSession.setActionHandler(action, handler); } catch {} }
}

async function init() {
  try {
    const response = await fetch('./catalogue.json');
    if (!response.ok) throw new Error('The surah list could not load. Reconnect and reload this page.');
    catalogue = await response.json();
    state = initialSelection(read(prefsKey, {}), catalogue.surahs);
    for (let juz = 1; juz <= 30; juz++) {
      const option = document.createElement('option'); option.value = juz; option.textContent = `Juz ${juz}`; $('juz-filter').append(option);
    }
    try { await refreshSaved(); } catch { storageAvailable = false; }
    audio.loop = true;
    await selectRecording(); updateConnection();
    const active = $('surah-list').querySelector('[aria-current=true]');
    if (active) $('surah-list').scrollTop += active.getBoundingClientRect().top - $('surah-list').getBoundingClientRect().top - 80;
  } catch (error) { notice(error.message || 'The page could not load. Reconnect and try again.'); $('list-count').textContent = 'Unavailable'; }
}
init();
