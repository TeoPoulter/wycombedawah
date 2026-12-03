// Audio is separate from the versioned app shell. App updates never remove downloads.
export const AUDIO_CACHE = 'wmc-hifz-audio-v1';
const META = 'X-WMC-Recording';
const base = new URL('./', import.meta.url);
const keyURL = key => new URL(`saved-audio/${encodeURIComponent(key)}`, base).href;

function metadata(response) {
  try { return JSON.parse(decodeURIComponent(response.headers.get(META))); } catch { return null; }
}
export function createAudioStore(cacheStorage = globalThis.caches) {
  async function cache() {
    if (!cacheStorage) throw new Error('Offline storage is unavailable in this browser. Try Safari or Chrome in a normal browsing window.');
    return cacheStorage.open(AUDIO_CACHE);
  }
  return {
    async list() {
      const c = await cache(), entries = await c.keys();
      const result = new Map();
      await Promise.all(entries.map(async entry => {
        const response = await c.match(entry), meta = response && metadata(response);
        if (meta?.key && meta.bytes > 0) result.set(meta.key, meta);
      }));
      return result;
    },
    async get(key) {
      const response = await (await cache()).match(keyURL(key));
      if (!response) return null;
      const meta = metadata(response);
      return meta ? { blob: await response.blob(), meta } : null;
    },
    async put(key, blob, details) {
      if (!blob.size) throw new Error('The recording is empty.');
      const meta = { ...details, key, bytes: blob.size, savedAt: Date.now() };
      const response = new Response(blob, { headers: {
        'Content-Type': blob.type || 'audio/mpeg',
        'Content-Length': String(blob.size), [META]: encodeURIComponent(JSON.stringify(meta))
      } });
      // Cache.put is atomic: an interrupted/failed replacement preserves the old recording.
      await (await cache()).put(keyURL(key), response);
      return meta;
    },
    async remove(key) { return (await cache()).delete(keyURL(key)); }
  };
}

export async function validateAudio(blob) {
  const b = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const text = String.fromCharCode(...b);
  const recognised = text.startsWith('ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)
    || text.startsWith('OggS') || text.startsWith('RIFF') || text.startsWith('fLaC')
    || text.slice(4, 8) === 'ftyp' || (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3);
  if (blob.size < 128 || !recognised) throw new Error('This file is not a recognised audio recording. Please use an MP3, M4A, AAC, WAV, OGG, FLAC or WebM file.');
  return blob;
}

export async function downloadAudio(url, { signal, onProgress = () => {}, expectedBytes = 0, fetcher = fetch } = {}) {
  const options = { mode: 'cors', credentials: 'omit', cache: 'no-store', signal };
  let response = await fetcher(url, options);
  if (response.status === 206) {
    // Keep an audio element's cached Range response out of the full-file download.
    await response.body?.cancel().catch(() => {});
    signal?.throwIfAborted();
    response = await fetcher(`${url}${url.includes('?') ? '&' : '?'}wmc-full=1`, options);
  }
  if (!response.ok || response.status === 206 || response.type === 'opaque') {
    throw new Error('The audio source did not return a complete recording. Please try again.');
  }
  const type = response.headers.get('content-type') || 'audio/mpeg';
  if (/text\/|json|xml/i.test(type)) throw new Error('The source returned a webpage instead of audio.');
  const total = Number(response.headers.get('content-length')) || 0;
  const chunks = [];
  let received = 0;
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    try {
      while (true) {
        signal?.throwIfAborted();
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); received += value.byteLength;
        onProgress(received, total);
      }
    } catch (error) { await reader.cancel().catch(() => {}); throw error; }
    finally { reader.releaseLock(); }
  } else {
    const data = await response.arrayBuffer(); chunks.push(data); received = data.byteLength;
  }
  signal?.throwIfAborted();
  // A partial file must never be advertised as available offline.
  if ((total && !response.headers.get('content-encoding') && received !== total) || (expectedBytes && received !== expectedBytes)) {
    throw new Error('The download was incomplete. Please reconnect and try again.');
  }
  onProgress(received, total || received);
  return validateAudio(new Blob(chunks, { type }));
}
