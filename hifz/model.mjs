export function normalise(value) {
  return String(value).normalize('NFKD').toLowerCase()
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632))
    .replace(/[’'‘\-\s\u00ad]/g, '');
}

export function filterSurahs(surahs, { query = '', juz = '', savedOnly = false, saved = new Set() } = {}) {
  const q = normalise(query).replace(/^surah|^سوره/, '');
  return surahs.filter(s => (!juz || s.juz.some(j => j.juz === Number(juz)))
    && (!savedOnly || saved.has(`ahmed-${s.number}`) || saved.has(`yasser-${s.number}`))
    && (!q || (/^\d+$/.test(q) ? s.number === Number(q)
      : [s.arabic, s.name, ...(s.aliases || [])].some(n => normalise(n).includes(q)))));
}

export function trackKey(reciter, surah) { return `${reciter}-${Number(surah)}`; }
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
export function initialSelection(stored, surahs) {
  const number = Number(stored?.surah);
  return { surah: surahs.some(s => s.number === number) ? number : 46,
    reciter: stored?.reciter === 'yasser' ? 'yasser' : 'ahmed' };
}
