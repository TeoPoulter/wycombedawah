import { filterSurahs, trackKey, formatTime, formatBytes, safeResume, initialSelection, savedRecordingMatches, normalisePlaylist, groupByJuz, nextQueueIndex, recordingOptions, resolveRecording, normaliseEntry, enabledReciters, recordingForJuz } from './model.mjs';
import { createAudioStore, downloadAudio, validateAudio } from './storage.mjs';

const $ = id => document.getElementById(id);
const audio = $('audio');
const store = createAudioStore();
const prefsKey = 'wmc-hifz-preferences-v1';
const positionsKey = 'wmc-hifz-positions-prayer-v2';
const playlistKey = 'wmc-hifdh-playlist-v1';
const recitersKey = 'wmc-hifdh-enabled-reciters-v1';
let visibleReciters = ['ahmed', 'yasser'];
const viewKey = 'wmc-hifdh-library-view-v1';
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };
let catalogue, state, saved = new Map(), outdated = new Map(), savedOnly = false, selectionVersion = 0;
let objectURL, currentRecording, job, offlineReady = false, storageAvailable = true, customBusy = false;
let playlist = [], queue = null, singleRepeat = true, playlistPersisted = true;
let libraryView = read(viewKey, 'juz');
if (!['surahs', 'juz', 'playlist'].includes(libraryView)) libraryView = 'juz';
let lastPositionWrite = 0;
const positions = read(positionsKey, {});
const currentKey = () => trackKey(state.reciter, state.surah, state.recording);
const surah = () => catalogue.surahs.find(s => s.number === state.surah);
const defaultRecording = () => resolveRecording(surah(), state);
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

const entryKey = entry => trackKey(entry.reciter, entry.surah, entry.recording);
const inPlaylist = entry => playlist.some(item => entryKey(item) === entryKey(entry));
const canPlayEntry = entry => !!resolveRecording(catalogue.surahs.find(s => s.number === entry.surah), entry) || saved.has(entryKey(entry));
const libraryEntry = (s, reciter = state.reciter) => normaliseEntry({surah: s.number, reciter}, catalogue.surahs);

function smallIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', `#i-${name}`); svg.append(use); return svg;
}

function renderReciters() {
  const field = $('reciter-options');
  field.replaceChildren();
  const legend = document.createElement('legend'); legend.className='sr-only'; legend.textContent='Choose a reciter'; field.append(legend);
  // A playlist keeps its explicitly chosen voices, even if hidden from the picker.
  const ids = visibleReciters.includes(state.reciter) ? visibleReciters : [...visibleReciters, state.reciter];
  for (const id of ids) {
    const r = catalogue.reciters[id], label = document.createElement('label'); label.className='reciter';
    const input = document.createElement('input'); input.type='radio'; input.name='reciter'; input.value=id; input.checked=id===state.reciter;
    const span=document.createElement('span'), name=document.createElement('b'), ar=document.createElement('span');
    name.textContent=r.name; ar.textContent=r.arabic; ar.lang='ar'; ar.dir='rtl'; span.append(name,ar); label.append(input,span); field.append(label);
  }
}
function renderSettings() {
  $('enabled-reciters').replaceChildren();
  for (const [id,r] of Object.entries(catalogue.reciters)) {
    const label=document.createElement('label'); label.className='reciter-toggle';
    const copy=document.createElement('span'); copy.className='toggle-copy';
    const name=document.createElement('b'); name.textContent=r.name;
    const note=document.createElement('small'); note.textContent=r.summary || '';
    const input=document.createElement('input'); input.type='checkbox'; input.value=id; input.checked=visibleReciters.includes(id); input.setAttribute('aria-label',r.name);
    copy.append(name,note); label.append(copy,input); $('enabled-reciters').append(label);
  }
}
function renderRecordingChoice() {
  const options=recordingOptions(surah(),state.reciter), source=defaultRecording(), select=$('recording-select');
  select.replaceChildren();
  for (const r of options) { const option=document.createElement('option'); option.value=r.id || ''; option.textContent=r.label || 'Full surah'; select.append(option); }
  select.value=state.recording || '';
  $('recording-choice').hidden=options.length<2;
  $('recording-range').hidden=!source?.label || options.length>1;
  $('recording-range').textContent=source?.label || '';
}

function renderList() {
  if (!catalogue || !state) return;
  const isPlaylist = libraryView === 'playlist', isJuz = libraryView === 'juz';
  let matches = filterSurahs(catalogue.surahs, { query: $('surah-search').value,
    juz: isPlaylist ? '' : $('juz-filter').value, savedOnly: !isPlaylist && savedOnly, saved: new Set(saved.keys()), reciter: state.reciter });
  if (!isPlaylist && state.reciter === 'zubayr') matches = matches.filter(s => recordingOptions(s, 'zubayr').length || [...saved.keys()].some(k => k.startsWith(`zubayr-${s.number}-`) || k === `zubayr-${s.number}`));
  const fragment = document.createDocumentFragment();
  const row = (s, reciter = state.reciter, range, selectedEntry) => {
    const entry = selectedEntry || libraryEntry(s, reciter), added = inPlaylist(entry);
    const wrapper = document.createElement('div'); wrapper.className = 'surah-row';
    const button = document.createElement('button');
    button.className = 'surah-item'; button.type = 'button'; button.dataset.surah = s.number;
    button.dataset.reciter = reciter; button.dataset.recording = entry.recording || '';
    button.disabled = isPlaylist && !canPlayEntry(entry);
    const active = s.number === state.surah && reciter === state.reciter && (!isPlaylist || entryKey(entry) === currentKey());
    button.setAttribute('aria-current', String(active)); wrapper.classList.toggle('is-current', active);
    const hasSaved = saved.has(entryKey(entry));
    button.setAttribute('aria-label', `${s.number}. ${s.name}${hasSaved ? ', recording saved' : ''}`);
    const number = document.createElement('span'); number.className = 'surah-number'; number.textContent = String(s.number).padStart(2, '0');
    const copy = document.createElement('span'); copy.className = 'surah-copy';
    const name = document.createElement('b'); name.textContent = s.name;
    const meta = document.createElement('small');
    if (hasSaved) { const dot = document.createElement('span'); dot.className = 'saved-dot'; dot.setAttribute('aria-hidden', 'true'); meta.append(dot); }
    meta.append(isPlaylist ? `${catalogue.reciters[reciter].name}${entry.recording ? ` · ${resolveRecording(s, entry)?.label || 'Excerpt'}` : ''}`
      : range ? `Ayahs ${range.start_ayah}–${range.end_ayah}`
      : `${s.ayahs} ayahs · Juz ${s.juz.map(j => j.juz).join(', ')}`);
    copy.append(name, meta);
    const ar = document.createElement('span'); ar.className = 'list-arabic'; ar.lang = 'ar'; ar.dir = 'rtl'; ar.textContent = s.arabic;
    const add = document.createElement('button'); add.type = 'button'; add.className = 'icon-button add-track';
    add.dataset.togglePlaylist = s.number; add.dataset.reciter = reciter; add.dataset.recording = entry.recording || '';
    add.setAttribute('aria-pressed', String(added));
    add.setAttribute('aria-label', `${added ? 'Remove' : 'Add'} ${s.name}, ${catalogue.reciters[reciter].name}, ${added ? 'from' : 'to'} playlist`);
    add.title = added ? 'Remove from playlist' : 'Add to playlist';
    add.disabled = !added && !canPlayEntry(entry);
    add.append(smallIcon(added ? (isPlaylist ? 'close' : 'check') : 'plus'));
    button.append(number, copy, ar); wrapper.append(button, add); return wrapper;
  }
  let count = matches.length;
  if (isPlaylist) {
    const numbers = new Set(matches.map(s => s.number));
    const entries = playlist.filter(item => numbers.has(item.surah));
    entries.forEach(item => fragment.append(row(catalogue.surahs.find(s => s.number === item.surah), item.reciter, undefined, item)));
    count = entries.length;
  } else if (isJuz) {
    for (const group of groupByJuz(matches, $('juz-filter').value)) {
      if (state.reciter === 'zubayr') group.entries = group.entries.filter(({surah, range}) => recordingForJuz(surah, state.reciter, range));
      if (!group.entries.length) continue;
      const section = document.createElement('section'); section.className = 'juz-group';
      const heading = document.createElement('div'); heading.className = 'juz-heading';
      const title = document.createElement('h3'); title.textContent = `Juz ${group.juz}`;
      const play = document.createElement('button'); play.type = 'button'; play.className = 'small-play'; play.dataset.playJuz = group.juz;
      play.setAttribute('aria-label', `Play recordings from Juz ${group.juz}`); play.append(smallIcon('play'), 'Play');
      heading.append(title, play); section.append(heading);
      for (const item of group.entries) {
        const best = state.reciter === 'zubayr' ? recordingForJuz(item.surah, state.reciter, item.range) : null;
        section.append(row(item.surah, state.reciter, item.range, best ? {surah:item.surah.number,reciter:state.reciter,recording:best.id} : undefined));
      }
      fragment.append(section);
    }
  } else matches.forEach(s => fragment.append(row(s)));
  $('surah-list').replaceChildren(fragment);
  $('surah-list').setAttribute('aria-label', isPlaylist ? 'Playlist recordings' : 'Surahs');
  $('list-title').textContent = isPlaylist ? 'Your playlist' : isJuz ? 'Juz' : 'Surahs';
  $('list-count').textContent = isPlaylist ? `${count} recording${count === 1 ? '' : 's'}` : `${count} / 114`;
  $('playlist-count').textContent = playlist.length;
  $('juz-note').textContent = state.reciter === 'zubayr' ? 'Available recordings play in order. Some are excerpts; they don’t cover the whole juz.' : 'Full surahs play, including those crossing juz boundaries.';
  $('library-filters').hidden = isPlaylist; $('juz-note').hidden = !isJuz; $('playlist-actions').hidden = !isPlaylist;
  $('play-playlist').disabled = !playlist.some(canPlayEntry);
  $('playlist-actions').querySelector('span').textContent = playlistPersisted ? 'Saved in this browser' : 'This visit only';
  $('surah-search').placeholder = isPlaylist ? 'Find in playlist' : 'Find a surah';
  document.querySelectorAll('[data-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === libraryView)));
  $('empty').hidden = count > 0;
  $('empty').textContent = isPlaylist && !playlist.length ? 'Add recordings using the + button.' : 'No recordings found. Try a different name or filter.';
  $('surah-list').hidden = count === 0;
  renderPlaylistButton();
}

function renderPlaylistButton() {
  const entry = {...state}, added = inPlaylist(entry);
  const button = $('add-current'); button.disabled = !added && !canPlayEntry(entry);
  button.setAttribute('aria-pressed', String(added)); icon(button, added ? 'check' : 'plus');
  button.querySelector('span').textContent = added ? 'In playlist' : 'Add to playlist';
  button.setAttribute('aria-label', added ? 'Remove this recording from playlist' : 'Add this recording to playlist');
}

function renderQueue() {
  $('queue-bar').hidden = !queue;
  const repeat = queue ? queue.repeat : singleRepeat;
  audio.loop = !queue && repeat;
  $('repeat').setAttribute('aria-pressed', String(repeat));
  $('repeat').querySelector('span').textContent = repeat ? queue ? `Repeat whole ${queue.type === 'juz' ? 'juz' : 'playlist'}` : 'Repeat recording' : 'Repeat off';
  if (!queue) return;
  $('queue-title').textContent = queue.label;
  $('queue-position').textContent = `${queue.index + 1} / ${queue.items.length}`;
  $('previous-track').disabled = nextQueueIndex(queue.index, queue.items.length, queue.repeat, -1) < 0;
  $('next-track').disabled = nextQueueIndex(queue.index, queue.items.length, queue.repeat) < 0;
}

function leaveQueue() { queue = null; renderQueue(); }
async function playQueueItem(index, { autoplay = true, scroll = false } = {}) {
  if (!queue || !queue.items[index]) return;
  rememberPosition(); queue.index = index;
  const item = queue.items[index]; state = {...item}; renderReciters();
  renderQueue();
  await selectRecording({ autoplay, scroll, resume: false });
}
function advanceQueue(direction = 1) {
  if (!queue) return;
  const next = nextQueueIndex(queue.index, queue.items.length, queue.repeat, direction);
  if (next >= 0) return playQueueItem(next);
  updatePlayState();
}
function startQueue(items, { type = 'playlist', label = 'Playlist', startKey } = {}) {
  const available = items.filter(canPlayEntry);
  if (!available.length) { notice('No recordings are available for this selection.'); return; }
  const missing = items.length - available.length;
  notice(missing ? `${missing} recording${missing === 1 ? ' is' : 's are'} unavailable; playing the rest.` : '');
  queue = { type, label, items: available.map(item => ({ ...item })), index: 0, repeat: true };
  const index = Math.max(0, available.findIndex(item => entryKey(item) === startKey));
  return playQueueItem(index, { scroll: true });
}

function togglePlaylist(entry) {
  if (inPlaylist(entry)) playlist = playlist.filter(item => entryKey(item) !== entryKey(entry));
  else if (canPlayEntry(entry)) playlist.push(normaliseEntry(entry, catalogue.surahs));
  playlistPersisted = write(playlistKey, playlist);
  if (!playlistPersisted) notice('This browser couldn’t save your playlist. It will last for this visit only.');
  if (queue?.type === 'playlist') {
    const wasPlaying = !audio.paused, oldIndex = queue.index;
    queue.items = playlist.filter(canPlayEntry).map(item => ({ ...item }));
    const index = queue.items.findIndex(item => entryKey(item) === currentKey());
    if (!queue.items.length) { rememberPosition(); audio.pause(); leaveQueue(); updatePlayState(); }
    else if (index < 0) playQueueItem(oldIndex % queue.items.length, { autoplay: wasPlaying });
    else { queue.index = index; renderQueue(); }
  }
  renderList();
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
    : 'Add your preferred recording in Settings.';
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
    $('source-link').hidden = !source.source;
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

async function selectRecording({ scroll = false, autoplay = false, resume = true } = {}) {
  const version = ++selectionVersion;
  const key = currentKey();
  currentRecording = null;
  audio.pause();
  audio.removeAttribute('src'); audio.load();
  updatePlayState();
  if (objectURL) { URL.revokeObjectURL(objectURL); objectURL = null; }
  $('play').disabled = true; $('seek').disabled = true; $('seek').value = 0;
  $('elapsed').textContent = '0:00'; $('duration').textContent = '—:—';
  const s = surah(), source = defaultRecording();
  $('surah-arabic').textContent = s.arabic;
  $('surah-name').textContent = s.name;
  $('surah-meta').textContent = `${s.ayahs} ayahs · Juz ${s.juz.map(j => j.juz).join(', ')}`;
  renderRecordingChoice();
  document.querySelectorAll('input[name=reciter]').forEach(input => { input.checked = input.value === state.reciter; });
  renderList(); renderSource(); renderSave(); status('');
  write(prefsKey, state);
  document.title = `${s.name} · WMC Hifdh`;
  if (scroll && matchMedia('(max-width: 680px)').matches) $('player-panel').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  let stored;
  // Unsaved tracks can start directly in the selection gesture, without waiting
  // for browser storage (important for mobile autoplay permissions).
  try { stored = storageAvailable && saved.has(key) ? await store.get(key) : null; }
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
  if (!currentRecording) { status(`A recording by ${catalogue.reciters[state.reciter].name} hasn’t been added for this surah. Choose another reciter, or add your own in Settings.`); return; }
  currentRecording.resume = resume;
  audio.preload = 'metadata';
  audio.src = currentRecording.url;
  $('play').disabled = false;
  if (!navigator.onLine && !currentRecording.offline) status('This recording is not saved on this device. Connect to the internet to listen or save it.');
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: s.name, artist: catalogue.reciters[state.reciter].name,
      album: 'WMC Hifdh', artwork: [{ src: new URL('../wmc/wmc-logo.png', location.href).href, sizes: '2000x2000', type: 'image/png' }] });
  }
  if (autoplay) await play(version);
}

function updatePlayState() {
  const playing = !audio.paused && !audio.error;
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  icon($('play'), playing ? 'pause' : 'play');
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
}
async function play(version = selectionVersion) {
  if (!currentRecording || version !== selectionVersion) return;
  const recording = currentRecording;
  try {
    status('');
    if (audio.error) audio.load();
    const started = audio.play();
    updatePlayState();
    await started;
  } catch (error) {
    // A superseded play request must not change the new selection's controls.
    if (version !== selectionVersion || error.name === 'AbortError') return;
    audio.pause();
    status(error.name === 'NotAllowedError' ? 'Tap play to start this recording.'
      : !navigator.onLine && !recording.offline
        ? 'This recording needs a connection. Choose a saved recording to listen offline.'
        : 'The recording could not play. Try again, or choose your own audio file in Settings.');
  } finally {
    if (version === selectionVersion) updatePlayState();
  }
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
    const [reciter, number, ...rest] = key.split('-');
    const source = resolveRecording(catalogue.surahs.find(s => s.number === Number(number)), {reciter, recording: rest.join('-') || undefined});
    (savedRecordingMatches(meta, source) ? saved : outdated).set(key, meta);
  }
  renderList(); renderSave(); renderSource();
}
async function ensureOffline() {
  if (!offlineReady && !await offlineSetup) throw new Error('Offline setup is not ready. Reconnect and reload the page, then try again.');
}

$('surah-list').addEventListener('click', event => {
  if (!state) return;
  const add = event.target.closest('[data-toggle-playlist]');
  if (add) { togglePlaylist({ surah: Number(add.dataset.togglePlaylist), reciter: add.dataset.reciter, ...(add.dataset.recording ? {recording: add.dataset.recording} : {}) }); return; }
  const juz = event.target.closest('[data-play-juz]');
  if (juz) {
    const number = Number(juz.dataset.playJuz);
    const entries = catalogue.surahs.filter(s => s.juz.some(j => j.juz === number)).flatMap(s => {
      if (state.reciter !== 'zubayr') return [libraryEntry(s)];
      const boundary = s.juz.find(j => j.juz === number);
      const best = recordingForJuz(s, state.reciter, boundary);
      return best ? [{surah:s.number,reciter:state.reciter,recording:best.id}] : [];
    });
    startQueue(entries, { type: 'juz', label: `Juz ${number}${state.reciter === 'zubayr' ? ' · available recordings' : ''}` }); return;
  }
  const item = event.target.closest('[data-surah]');
  if (!item) return;
  const number = Number(item.dataset.surah);
  if (libraryView === 'playlist') { startQueue(playlist, { startKey: trackKey(item.dataset.reciter, number, item.dataset.recording) }); return; }
  leaveQueue();
  const entry = normaliseEntry({surah:number,reciter:item.dataset.reciter,recording:item.dataset.recording || undefined},catalogue.surahs);
  if (entryKey(entry) === currentKey()) { if (audio.paused) play(); return; }
  rememberPosition(); state = entry; selectRecording({ scroll: true, autoplay: true });
});
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
  libraryView = button.dataset.view; write(viewKey, libraryView); renderList();
}));
$('add-current').addEventListener('click', () => { if (state) togglePlaylist({...state}); });
$('play-playlist').addEventListener('click', () => startQueue(playlist));
$('previous-track').addEventListener('click', () => advanceQueue(-1));
$('next-track').addEventListener('click', () => advanceQueue());
$('leave-queue').addEventListener('click', leaveQueue);
$('reciter-options').addEventListener('change', event => {
  if (!state || event.target.name !== 'reciter') return;
  leaveQueue(); rememberPosition(); state = libraryEntry(surah(), event.target.value); selectRecording({autoplay:true});
});
$('recording-select').addEventListener('change', event => {
  leaveQueue(); rememberPosition(); state.recording = event.target.value; selectRecording({autoplay:true, resume:false});
});
$('open-settings').addEventListener('click', () => $('settings-dialog').showModal());
$('close-settings').addEventListener('click', () => $('settings-dialog').close());
$('settings-dialog').addEventListener('click', event => {
  if (event.target !== $('settings-dialog')) return;
  const r = event.target.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) event.target.close();
});
$('enabled-reciters').addEventListener('change', event => {
  const input = event.target;
  if (!input.matches('input[type=checkbox]')) return;
  const selected = [...$('enabled-reciters').querySelectorAll('input:checked')].map(i => i.value);
  if (!selected.length) { input.checked = true; $('settings-note').textContent = 'Keep at least one reciter switched on.'; return; }
  visibleReciters = enabledReciters(selected, catalogue.reciters);
  const stored = write(recitersKey, visibleReciters);
  $('settings-note').textContent = stored ? 'Saved in this browser. Your playlist stays unchanged.' : 'This browser couldn’t save your choices. They apply for this visit.';
  if (!visibleReciters.includes(state.reciter) && !queue) {
    const wasPlaying = !audio.paused; rememberPosition();
    state = libraryEntry(surah(), visibleReciters[0]); renderReciters(); selectRecording({autoplay:wasPlaying});
  } else renderReciters();
});
$('surah-search').addEventListener('input', renderList);
$('juz-filter').addEventListener('change', renderList);
$('saved-filter').addEventListener('click', () => {
  savedOnly = !savedOnly; $('saved-filter').setAttribute('aria-pressed', String(savedOnly)); renderList();
});
$('play').addEventListener('click', () => { if (audio.paused || audio.error) play(); else { rememberPosition(); audio.pause(); updatePlayState(); } });
$('back').addEventListener('click', () => seekBy(-15));
$('forward').addEventListener('click', () => seekBy(15));
$('seek').addEventListener('input', event => { if (Number.isFinite(audio.duration)) audio.currentTime = Number(event.target.value); });
$('repeat').addEventListener('click', () => {
  if (queue) queue.repeat = !queue.repeat;
  else singleRepeat = !singleRepeat;
  renderQueue();
});
$('speed').addEventListener('change', event => { audio.playbackRate = Number(event.target.value); updateMediaPosition(); });
audio.addEventListener('loadedmetadata', () => {
  if (!Number.isFinite(audio.duration)) return;
  $('seek').max = audio.duration; $('seek').disabled = false; $('duration').textContent = formatTime(audio.duration);
  const position = positions[currentKey()];
  const resume = currentRecording?.resume && position?.source === currentRecording.identity ? position.time : 0;
  if (resume > 0) audio.currentTime = safeResume(resume, audio.duration);
  updateMediaPosition();
});
audio.addEventListener('timeupdate', () => {
  $('seek').value = audio.currentTime; $('elapsed').textContent = formatTime(audio.currentTime);
  if (Date.now() - lastPositionWrite > 4000) { rememberPosition(); lastPositionWrite = Date.now(); }
});
audio.addEventListener('play', updatePlayState);
audio.addEventListener('pause', () => { updatePlayState(); updateMediaPosition(); });
audio.addEventListener('emptied', updatePlayState);
audio.addEventListener('ended', () => { updatePlayState(); advanceQueue(); });
audio.addEventListener('seeked', updateMediaPosition);
audio.addEventListener('playing', () => { status(''); updateMediaPosition(); });
audio.addEventListener('waiting', () => { if (!audio.paused) status('Buffering… Save this recording for uninterrupted listening.'); });
audio.addEventListener('error', () => {
  if (!currentRecording) return;
  audio.pause(); updatePlayState();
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
      rememberPosition(); await selectRecording({ autoplay: wasPlaying });
      if (key === currentKey()) status('Saved. This recording is ready without signal.');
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
  const handlers = { play: () => play(), pause: () => { rememberPosition(); audio.pause(); updatePlayState(); }, seekbackward: event => seekBy(-(event.seekOffset || 15)),
    seekforward: event => seekBy(event.seekOffset || 15), seekto: event => { audio.currentTime = event.seekTime; },
    nexttrack: () => advanceQueue(), previoustrack: () => advanceQueue(-1) };
  for (const [action, handler] of Object.entries(handlers)) { try { navigator.mediaSession.setActionHandler(action, handler); } catch {} }
}

async function init() {
  try {
    const response = await fetch('./catalogue.json');
    if (!response.ok) throw new Error('The surah list could not load. Reconnect and reload this page.');
    catalogue = await response.json();
    visibleReciters = enabledReciters(read(recitersKey, null), catalogue.reciters);
    state = initialSelection(read(prefsKey, {}), catalogue.surahs, visibleReciters);
    renderSettings(); renderReciters();
    playlist = normalisePlaylist(read(playlistKey, []), catalogue.surahs);
    for (let juz = 1; juz <= 30; juz++) {
      const option = document.createElement('option'); option.value = juz; option.textContent = `Juz ${juz}`; $('juz-filter').append(option);
    }
    try { await refreshSaved(); } catch { storageAvailable = false; }
    renderQueue();
    await selectRecording(); updateConnection();
    const active = $('surah-list').querySelector('[aria-current=true]');
    if (active) $('surah-list').scrollTop += active.getBoundingClientRect().top - $('surah-list').getBoundingClientRect().top - 80;
  } catch (error) { notice(error.message || 'The page could not load. Reconnect and try again.'); $('list-count').textContent = 'Unavailable'; }
}
init();
