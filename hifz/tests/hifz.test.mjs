import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { filterSurahs, normalise, trackKey, safeResume, initialSelection, formatTime, savedRecordingMatches, normalisePlaylist, groupByJuz, nextQueueIndex, enabledReciters, normaliseEntry, resolveRecording, recordingOptions, recordingForJuz, recitersForSurah } from '../model.mjs';
import { createAudioStore, downloadAudio, validateAudio } from '../storage.mjs';

const catalogue = JSON.parse(await readFile(new URL('../catalogue.json', import.meta.url)));
const fakeAudio = () => new Blob(['ID3', new Uint8Array(2048)], { type: 'audio/mpeg' });
function fakeCacheStorage() {
  const entries = new Map();
  return { failPut: false, async open() { const owner = this; return {
    async keys() { return [...entries.keys()].map(url => ({ url })); },
    async match(key) { return entries.get(key.url || key)?.clone(); },
    async put(key, response) { if (owner.failPut) throw new DOMException('Full', 'QuotaExceededError'); entries.set(key, response.clone()); },
    async delete(key) { return entries.delete(key); }
  }; } };
}

test('114 surahs retain both reciter slots; installed defaults are sourced prayer audio', () => {
  assert.deepEqual(catalogue.surahs.map(s => s.number), Array.from({ length: 114 }, (_, i) => i + 1));
  assert.equal(catalogue.surahs.reduce((n, s) => n + s.ayahs, 0), 6236);
  for (const s of catalogue.surahs) {
    assert.ok(s.arabic && s.name && s.juz.length);
    assert.deepEqual(Object.keys(s.recordings).sort(), ['ahmed', 'husary', 'yasser', 'zubayr']);
    assert.ok(s.recordings.yasser, `Yasser missing for ${s.number}`);
    for (const r of [s.recordings.ahmed,s.recordings.yasser]) {
      if (r === null) continue;
      assert.equal(new URL(r.url).hostname, 'raw.githubusercontent.com');
      assert.equal(r.kind, 'prayer');
      assert.match(r.videoId, /^[A-Za-z0-9_-]{11}$/);
      assert.ok(r.bytes > 10000 && r.duration > 5);
      assert.equal(new URL(r.source).hostname, 'www.youtube.com');
      assert.match(r.url, /hifdh-prayer-audio/);
    }
  }
});
test('unavailable sources are explicit and no studio fallback remains', async () => {
  const audit = JSON.parse(await readFile(new URL('../source-audit.json', import.meta.url)));
  const installed = catalogue.surahs.flatMap(s => [s.recordings.ahmed,s.recordings.yasser]).filter(Boolean);
  assert.equal(audit.recordings.length, installed.length);
  assert.equal(installed.length + audit.unavailable.length, 228);
  for (const entry of audit.unavailable) {
    assert.equal(catalogue.surahs[entry.surah - 1].recordings[entry.reciter], null);
  }
  assert.ok(installed.length >= 225);
  assert.doesNotMatch(JSON.stringify(installed), /cdn\.mp3quran|audio\.safwatulqurra/);
});
test('juz intersections cover every ayah once, including partial surahs', () => {
  for (const s of catalogue.surahs) {
    let next = 1;
    for (const j of s.juz) { assert.equal(j.start_ayah, next); assert.ok(j.end_ayah >= next); next = j.end_ayah + 1; }
    assert.equal(next - 1, s.ayahs);
  }
  const juz26 = filterSurahs(catalogue.surahs, { juz: 26 });
  assert.deepEqual(juz26.map(s => s.number), [46,47,48,49,50,51]);
  assert.equal(juz26.at(-1).juz.find(j => j.juz === 26).end_ayah, 30);
});
test('Arabic, English aliases, numbered searches and saved/juz filters combine', () => {
  for (const query of ['الأَحْقَاف', 'الاحقاف', 'surah ahqaaf', '٤٦', '46']) {
    assert.deepEqual(filterSurahs(catalogue.surahs, { query }).map(s => s.number), [46]);
  }
  assert.deepEqual(filterSurahs(catalogue.surahs, { query: 'Yaseen' }).map(s => s.number), [36]);
  assert.equal(normalise('Āl-‘Imrān'), 'alimran');
  assert.deepEqual(filterSurahs(catalogue.surahs, { juz: 26, savedOnly: true, saved: new Set(['ahmed-46','yasser-47','ahmed-2']) }).map(s => s.number), [46,47]);
  assert.equal(filterSurahs(catalogue.surahs, { query: '999' }).length, 0);
});
test('initial selection is valid and resume cannot seek past a recording', () => {
  assert.deepEqual(initialSelection({ surah: 999, reciter: 'other' }, catalogue.surahs), { surah: 46, reciter: 'ahmed' });
  assert.equal(safeResume(998, 999), 0);
  assert.equal(safeResume(31, 200), 31);
  assert.equal(safeResume(-3, 200), 0);
  assert.equal(formatTime(3671), '1:01:11');
});
test('replacing a default cannot silently reuse the old audio; personal files remain selected', () => {
  assert.equal(savedRecordingMatches({kind:'default',source:'https://example.org/old.mp3'}, {url:'https://example.org/prayer.m4a'}), false);
  assert.equal(savedRecordingMatches({kind:'default',source:'https://example.org/prayer.m4a'}, {url:'https://example.org/prayer.m4a'}), true);
  assert.equal(savedRecordingMatches({kind:'custom',name:'My recording.mp3'}, {url:'https://example.org/prayer.m4a'}), true);
  assert.equal(savedRecordingMatches({kind:'default',source:'old'}, null), false);
});
test('downloads validate complete audio and report progress', async () => {
  const body = fakeAudio(); let progress;
  const blob = await downloadAudio('https://example.org/audio', { expectedBytes: body.size, fetcher: async (_, options) => { assert.equal(options.cache, 'no-store'); return new Response(body, { headers: { 'Content-Length': String(body.size), 'Content-Type': body.type } }); },
    onProgress: (done, total) => { progress = [done, total]; } });
  assert.equal(blob.size, body.size); assert.deepEqual(progress, [body.size, body.size]);
});
test('a cached range response is retried as a distinct full-file request', async () => {
  const body = fakeAudio(); const requests = [];
  const blob = await downloadAudio('https://example.org/audio.m4a', { expectedBytes: body.size, fetcher: async url => {
    requests.push(url);
    return requests.length === 1 ? new Response(body, { status: 206 }) : new Response(body);
  }});
  assert.equal(blob.size, body.size);
  assert.deepEqual(requests, ['https://example.org/audio.m4a', 'https://example.org/audio.m4a?wmc-full=1']);
});
test('incomplete, partial, HTML and aborted downloads are never accepted', async () => {
  await assert.rejects(downloadAudio('x', { fetcher: async () => new Response(fakeAudio(), { headers: { 'Content-Length': '9000' } }) }), /incomplete/);
  await assert.rejects(downloadAudio('x', { fetcher: async () => new Response(fakeAudio(), { status: 206 }) }), /complete/);
  await assert.rejects(downloadAudio('x', { expectedBytes: 9000, fetcher: async () => new Response(fakeAudio()) }), /incomplete/);
  await assert.rejects(downloadAudio('x', { fetcher: async () => new Response('<html>error</html>', { headers: { 'Content-Type': 'text/html' } }) }), /webpage/);
  await assert.rejects(validateAudio(new Blob(['<html>', new Uint8Array(500)])), /recognised/);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(downloadAudio('x', { signal: controller.signal, fetcher: async () => new Response(fakeAudio()) }), { name: 'AbortError' });
});
test('custom recordings survive a new store instance and remain isolated by surah and reciter', async () => {
  const storage = fakeCacheStorage(), first = createAudioStore(storage);
  await first.put(trackKey('ahmed', 46), fakeAudio(), { kind: 'custom', name: 'الأحقاف.mp3' });
  await first.put(trackKey('yasser', 46), fakeAudio(), { kind: 'default', name: 'Al-Ahqaf' });
  const reloaded = createAudioStore(storage), saved = await reloaded.list();
  assert.equal(saved.size, 2); assert.equal(saved.get('ahmed-46').name, 'الأحقاف.mp3');
  assert.equal((await reloaded.get('ahmed-46')).blob.size, fakeAudio().size);
  assert.equal(await reloaded.get('ahmed-47'), null);
  await reloaded.remove('ahmed-46'); assert.equal((await reloaded.list()).size, 1);
  assert.ok(await reloaded.get('yasser-46'));
});
test('a failed replacement preserves the previously saved recording', async () => {
  const storage = fakeCacheStorage(), store = createAudioStore(storage);
  await store.put('ahmed-46', fakeAudio(), { kind: 'custom', name: 'Original.mp3' });
  storage.failPut = true;
  await assert.rejects(store.put('ahmed-46', fakeAudio(), { kind: 'custom', name: 'Replacement.mp3' }), { name: 'QuotaExceededError' });
  assert.equal((await store.get('ahmed-46')).meta.name, 'Original.mp3');
});
test('service-worker updates cannot delete saved-audio storage; loop is on initially', async () => {
  const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /startsWith\('wmc-hifz-shell-'\)/);
  assert.doesNotMatch(sw, /wmc-hifz-audio/);
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /<audio[^>]*\bloop\b/);
});

test('a restored playlist preserves order and different reciters, removing invalid or duplicate entries', () => {
  const input = [{surah:46,reciter:'ahmed'}, {surah:46,reciter:'yasser'}, {surah:'46',reciter:'ahmed'},
    null, {surah:999,reciter:'ahmed'}, {surah:47,reciter:'other'}, {surah:47,reciter:'ahmed'}];
  const restored = normalisePlaylist(JSON.parse(JSON.stringify(input)), catalogue.surahs);
  assert.deepEqual(restored, [{surah:46,reciter:'ahmed'}, {surah:46,reciter:'yasser'}, {surah:47,reciter:'ahmed'}]);
  assert.deepEqual(normalisePlaylist('invalid', catalogue.surahs), []);
});

test('juz groups include the correct intersecting verses, including surahs shared by consecutive juz', () => {
  const groups = groupByJuz(catalogue.surahs);
  assert.equal(groups.length, 30);
  assert.deepEqual(groups.map(g => g.juz), Array.from({length:30}, (_,i) => i+1));
  assert.equal(groups.flatMap(g => g.entries).reduce((total, {range}) => total + range.end_ayah - range.start_ayah + 1, 0), 6236);
  const [juz26] = groupByJuz(catalogue.surahs, 26);
  assert.deepEqual(juz26.entries.map(e => e.surah.number), [46,47,48,49,50,51]);
  assert.equal(juz26.entries.at(-1).range.end_ayah, 30);
  const [juz27] = groupByJuz(catalogue.surahs, 27);
  assert.equal(juz27.entries[0].surah.number, 51);
  assert.equal(juz27.entries[0].range.start_ayah, 31);
});

test('playlist playback advances, wraps only with repeat, and handles empty or single-item lists', () => {
  assert.equal(nextQueueIndex(0, 3, true), 1);
  assert.equal(nextQueueIndex(2, 3, true), 0);
  assert.equal(nextQueueIndex(2, 3, false), -1);
  assert.equal(nextQueueIndex(0, 3, true, -1), 2);
  assert.equal(nextQueueIndex(0, 3, false, -1), -1);
  assert.equal(nextQueueIndex(0, 1, true), 0);
  assert.equal(nextQueueIndex(0, 1, false), -1);
  assert.equal(nextQueueIndex(0, 0, true), -1);
});


test('optional reciters are supported without changing first-visit defaults', () => {
  assert.deepEqual(enabledReciters(null,catalogue.reciters),['ahmed','yasser']);
  assert.deepEqual(enabledReciters([],catalogue.reciters),['ahmed','yasser']);
  assert.deepEqual(enabledReciters(['husary','invalid'],catalogue.reciters),['husary']);
  assert.deepEqual(initialSelection({surah:36,reciter:'husary'},catalogue.surahs,['husary']),{surah:36,reciter:'husary'});
  assert.deepEqual(normalisePlaylist([{surah:36,reciter:'husary'}],catalogue.surahs),[{surah:36,reciter:'husary'}]);
  assert.equal(filterSurahs(catalogue.surahs,{savedOnly:true,saved:new Set(['husary-36'])})[0].number,36);
});
test('Husary is the complete Hafs murattal set, never a different riwayah', () => {
  for(const s of catalogue.surahs) {
    const r=s.recordings.husary;
    assert.match(r.url,/mahmoud-husary\/r1\/\d{3}\.mp3$/);
    assert.equal(r.kind,'murattal');assert.equal(r.riwayah,'Hafs an Asim');assert.ok(r.bytes>100000);
  }
});
test('different excerpts keep independent playlist and offline identities', () => {
  const fixture=[{number:36,recordings:{zubayr:[{id:'a',url:'first'},{id:'b',url:'second'}]}}];
  assert.deepEqual(normaliseEntry({surah:36,reciter:'zubayr'},fixture),{surah:36,reciter:'zubayr',recording:'a'});
  const entries=normalisePlaylist([{surah:36,reciter:'zubayr',recording:'a'},{surah:36,reciter:'zubayr',recording:'b'},{surah:36,reciter:'zubayr',recording:'bad'}],fixture);
  assert.equal(entries.length,2);
  assert.equal(resolveRecording(fixture[0],entries[1]).url,'second');
  assert.equal(resolveRecording(fixture[0],{reciter:'zubayr',recording:'bad'}),null);
  assert.notEqual(trackKey('zubayr',36,'a'),trackKey('zubayr',36,'b'));
  assert.equal(recordingOptions(fixture[0],'husary').length,0);
});


test('juz selection excludes unrelated excerpts and chooses the widest available coverage', () => {
  const s={ayahs:100,recordings:{zubayr:[{id:'earlier',startAyah:1,endAyah:20},{id:'partial',startAyah:60,endAyah:70},{id:'widest',startAyah:50,endAyah:100}]}};
  assert.equal(recordingForJuz(s,'zubayr',{start_ayah:60,end_ayah:100}).id,'widest');
  assert.equal(recordingForJuz(s,'zubayr',{start_ayah:21,end_ayah:49}),null);
});

test('Zubayr recordings have valid ranges, distinct files and traceable source intervals', async () => {
  const audit=JSON.parse(await readFile(new URL('../zubayr-sources.json',import.meta.url)));
  const ids=new Set(); let count=0;
  for(const s of catalogue.surahs) for(const r of s.recordings.zubayr) {
    count++; const key=trackKey('zubayr',s.number,r.id);
    assert.ok(!ids.has(key));ids.add(key);
    assert.ok(r.startAyah>=1 && r.endAyah<=s.ayahs && r.startAyah<=r.endAyah);
    assert.ok(r.bytes>10000 && r.duration>5);
    const source=audit.recordings.find(x=>x.id===r.id && x.surah===s.number);
    assert.ok(source);assert.equal(source.bytes,r.bytes);
    assert.ok(source.spans.every(([a,b])=>a>=0 && b>a));
    assert.doesNotMatch(source.sourceLabel,/Ibn Katheer|Khalaf|Susi|Ibn Wardan|Riwayah Switch/i);
  }
  assert.equal(count,audit.recordings.length);
});


test('the player offers only enabled reciters with audio for this surah, including personal files', () => {
  const all=['ahmed','yasser','husary','zubayr'];
  assert.deepEqual(recitersForSurah(catalogue.surahs[45],all),['ahmed','yasser','husary']);
  assert.deepEqual(recitersForSurah(catalogue.surahs[35],all),all);
  assert.deepEqual(recitersForSurah(catalogue.surahs[95],['ahmed','yasser']),['yasser']);
  assert.deepEqual(recitersForSurah(catalogue.surahs[45],['zubayr']),[]);
  assert.deepEqual(recitersForSurah(catalogue.surahs[45],['zubayr'],new Set(['zubayr-46'])),['zubayr']);
  assert.deepEqual(recitersForSurah(catalogue.surahs[45],['zubayr'],new Set(['zubayr-460'])),[]);
});
