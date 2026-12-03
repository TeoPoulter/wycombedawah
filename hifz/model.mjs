export function normalise(value) {
  return String(value).normalize('NFKD').toLowerCase()
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632))
    .replace(/[’'‘\-\s\u00ad]/g, '');
}

export function filterSurahs(surahs, { query = '', juz = '', savedOnly = false, saved = new Set(), reciter = '' } = {}) {
  const q = normalise(query).replace(/^surah|^سوره/, '');
  return surahs.filter(s => (!juz || s.juz.some(j => j.juz === Number(juz)))
    && (!savedOnly || [...saved].some(key => { const [r, n] = key.split('-'); return Number(n) === s.number && (!reciter || r === reciter); }))
    && (!q || (/^\d+$/.test(q) ? s.number === Number(q)
      : [s.arabic, s.name, ...(s.aliases || [])].some(n => normalise(n).includes(q)))));
}

export function trackKey(reciter, surah, recording) { return `${reciter}-${Number(surah)}${recording ? `-${recording}` : ''}`; }
export function recordingOptions(surah, reciter) {
  const value = surah?.recordings?.[reciter];
  return Array.isArray(value) ? value : value ? [value] : [];
}
export function recitersForSurah(surah, reciters, saved = new Set()) {
  return reciters.filter(id => recordingOptions(surah, id).some(r => r.url)
    || [...saved].some(key => key === trackKey(id, surah.number) || key.startsWith(`${trackKey(id, surah.number)}-`)));
}
export function resolveRecording(surah, entry) {
  const options = recordingOptions(surah, entry.reciter);
  return entry.recording ? options.find(r => r.id === entry.recording) || null : options[0] || null;
}
export function recordingForJuz(surah, reciter, range) {
  const overlap = r => Math.max(0, Math.min(r.endAyah || surah.ayahs, range.end_ayah)
    - Math.max(r.startAyah || 1, range.start_ayah) + 1);
  return recordingOptions(surah, reciter).filter(r => overlap(r) > 0)
    .sort((a,b) => overlap(b) - overlap(a))[0] || null;
}
export function normaliseEntry(entry, surahs, reciters = ['ahmed', 'yasser', 'husary', 'zubayr']) {
  const s = surahs.find(s => s.number === Number(entry?.surah));
  if (!s || !reciters.includes(entry?.reciter)) return null;
  const options = recordingOptions(s, entry.reciter);
  if (entry.recording && !options.some(r => r.id === entry.recording)) return null;
  const recording = entry.recording || (Array.isArray(s.recordings[entry.reciter]) ? options[0]?.id : undefined);
  return { surah: s.number, reciter: entry.reciter, ...(recording ? {recording} : {}) };
}
export function enabledReciters(value, available) {
  const keys = Object.keys(available);
  const selected = Array.isArray(value) ? keys.filter(id => value.includes(id)) : [];
  return selected.length ? selected : keys.filter(id => ['ahmed', 'yasser'].includes(id));
}
export function savedRecordingMatches(meta, recording) {
  return !!meta && (meta.kind === 'custom' || (meta.kind === 'default' && !!recording?.url && meta.source === recording.url));
}
export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds), h = Math.floor(total / 3600), m = Math.floor(total / 60) % 60, s = total % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
export function formatBytes(bytes) {
  if (!bytes) return '0 MB';
  return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : `${Math.max(.1, bytes / 1e6).toFixed(1)} MB`;
}
export function safeResume(position, duration) {
  return Number.isFinite(position) && position > 0 && position < duration - 2 ? position : 0;
}
export function initialSelection(stored, surahs, reciters = ['ahmed', 'yasser', 'husary', 'zubayr']) {
  const restored = normaliseEntry(stored, surahs, reciters);
  if (restored) return restored;
  const reciter = reciters[0] || 'ahmed';
  const preferred = surahs.find(s => s.number === 46 && recordingOptions(s, reciter).length)
    || surahs.find(s => recordingOptions(s, reciter).length);
  return normaliseEntry({surah:preferred?.number || 46,reciter},surahs,reciters);
}

export function normalisePlaylist(value, surahs) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.flatMap(item => {
    const entry = normaliseEntry(item, surahs);
    if (!entry) return [];
    const key = trackKey(entry.reciter, entry.surah, entry.recording);
    if (seen.has(key)) return [];
    seen.add(key); return [entry];
  });
}

export function groupByJuz(surahs, selected = '') {
  const groups = new Map();
  for (const surah of surahs) for (const range of surah.juz) {
    if (selected && range.juz !== Number(selected)) continue;
    if (!groups.has(range.juz)) groups.set(range.juz, []);
    groups.get(range.juz).push({ surah, range });
  }
  return [...groups].sort(([a], [b]) => a - b).map(([juz, entries]) => ({ juz, entries }));
}

export function nextQueueIndex(index, length, repeat, direction = 1) {
  if (!length) return -1;
  const next = index + direction;
  if (next >= 0 && next < length) return next;
  return repeat ? (next + length) % length : -1;
}
