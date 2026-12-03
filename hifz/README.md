# WMC Hifz

Static, unlisted listening tool at `/hifz/`, linked from `/wmc/`. No build step or API keys. Direct MP3 playback; never a YouTube embed.

## Collections

- Ahmed Al Nufais: MP3Quran reciter/moshaf 259, Hafs ‘an ‘Asim, 114 surahs. `https://www.mp3quran.net/api/v3/reciters?language=ar&reciter=259` and `https://www.mp3quran.net/ar/nufais`.
- Yasser Al Dosari: Safwatulqurra **old** mushaf, 1428–1431 AH, Hafs, 114 surahs, listed separately from Haram. `https://safwatulqurra.net/dosari/quran`; metadata `https://safwatulqurra.net/tracks/dosari.js`. Some surahs compile more than one recording. Exact mosque is not identified per file: **do not label the entire set as verified Al-Dakhil**.
- Surah names: MP3Quran `/api/v3/suwar`; ayah counts and juz intersections reuse the site's Quran.com-derived `yasser/chapter-lengths.json` and `yasser/juz-map.json`.

Source metadata and all 228 audio endpoints checked 3 December 2026. Endpoint checks verify delivery, MIME type and ranges; they are not a complete listening audit. Approximate total of both original collections: 3.12 GB; no bulk downloading happens automatically.

The user specifically confirmed Al-Dakhil. A contemporary discussion of the 1428–1431 compilation (https://mazameer.com/vb/threads/144128/) identifies prayer recordings, and Yasser’s 2014 interview (https://www.aleqt.com/2014/07/09/article_865562.html) describes ten years at Al-Dakhil. This corroborates an Al-Dakhil-era inference, **not exact venue verification for all files**. The page therefore labels the set as older recitations and discloses this limit. Do not report the Dakhil-only sourcing requirement as fully verified. Replace tracks individually when exact preferred sources are supplied.

## Offline and personal recordings

The service worker caches only the app shell. Full audio is saved on demand in `wmc-hifz-audio-v1`, independently of app updates. Downloads must complete and pass file-signature checks before CacheStorage commits them. Playback of saved files uses a Blob URL, with native browser seeking; no cross-origin or service-worker byte-range fetch is needed offline. Re-selecting a track re-reads its cache record rather than trusting a stored badge.

Custom audio replaces just one surah/reciter combination on the current device. It is not uploaded. The source panel distinguishes user files from curated recordings. Removing a custom file restores the default URL. A service-worker shell update never deletes audio. Increment the shell cache version after changing shell files. Browser data clearance, private browsing restrictions and storage eviction can remove downloads; the app requests persistent storage after saves, but permission is browser-controlled.

Normal browser streaming still needs connectivity. A fully saved recording switches to its local file as soon as saving finishes, retaining position and playback. Add to Home Screen, then save inside the same app/browser instance intended for listening. No autoplay on page load; whole-surah repeat is on by default each session. Lock-screen play/pause and seek use Media Session where supported.

## Checks

`node --test hifz/tests/*.test.mjs`

Serve the repository root over localhost for development. Service workers require HTTPS or localhost. Test a saved short surah, reload offline, seek, and switch reciters; separately check the custom-file and deletion paths. Avoid clearing unrelated caches on the shared domain.

Browser checks completed 3 December 2026: desktop and 390px mobile layouts; juz 26 filter and numbered search; Ahmed streaming playback; complete downloads for both reciters; reload with network disabled and seek/play from a saved Blob; repeat remained on; custom file import, playback and default restoration; both saved reciters decoded and played; no console errors during the checked flows. Nine Node tests cover catalogue integrity, verse boundaries, search, resume, download failures/cancellation, persistent custom files, failed replacements, and cache isolation. Actual iPhone/Safari background behaviour has not been tested on a device.
