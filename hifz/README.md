# WMC Hifdh

An unlisted, buildless listening tool at `/hifz/`, linked from `/wmc/`. The URL and persistent audio cache keep their original names so existing personal files remain accessible. The interface uses the WMC nasheeds branding.

## Recordings

The defaults are selected prayer recordings: Ahmed Al Nufais leading salah and Yasser Al Dosari's older Al-Dakhil recitations. There are 226 installed prayer recordings:114 Yasser and112 Ahmed. Ahmed’s Al-‘Alaq(96) and Al-Qadr(97) have no qualified prayer source yet and remain explicitly unavailable; Yasser is available for both. No generic or studio audio fills these gaps. Each installed recording has an original video link and a curation record in `source-audit.json`. Source selection uses publisher descriptions, actual prayer imagery, and Arabic captions where available. Alternate-qiraat-labelled clips and guest reciters were excluded. This is source curation, not a specialist phonetic audit of every ayah.

Longer prayer videos and publisher compilations are divided into surahs with caption and local audio gap checks. Al-Fatihah is retained where it belongs to the chosen prayer recording. Original Arabic audio is selected; automatic English dubs are not used. Most files retain the original AAC stream without re-encoding; the two largest recordings use AAC encoding to fit the hosting file limit.

Audio is hosted separately on this repository's `hifdh-prayer-audio` branch, with a `sources.json` manifest containing provenance, original video intervals, durations and file sizes. Main-branch Pages deployments do not include these large audio assets. The player streams direct M4A audio and never embeds a YouTube player.

Surah names, ayah counts and juz intersections reuse the site's Quran.com/MP3Quran-derived reference metadata. The audio source has been replaced independently of that reference data.

## Offline and personal recordings

The service worker caches the app shell. Complete audio is saved on demand in `wmc-hifz-audio-v1`, independently of app updates. Downloads must finish and pass file-signature checks before CacheStorage commits them. Saved audio plays from a Blob URL, including seeking, without remote byte-range requests.

A saved default is used only when its source URL matches the current catalogue entry. Old downloads show an update action instead of silently continuing to play a superseded recording. Replacements commit only after a full successful download; a failed replacement preserves the previous file. Personal audio remains selected and is never uploaded or removed by an app update. Playback positions are tied to the recording source, so changing a recording cannot resume at an unrelated timestamp.

Browser storage clearance, private browsing restrictions and storage eviction can remove downloads. The app requests persistent storage after saves, subject to browser permission. Save recordings before travelling, in the same browser or Home Screen app used for listening. Streaming alone still requires a connection.

Selecting a surah or a reciter starts playback. Whole-recording repeat is on by default. There is no autoplay on page load. A failed or superseded playback request cannot leave the play button showing an outdated state. Lock-screen controls use Media Session where supported. Actual iPhone/Safari background behaviour has not been tested on a physical device.

## Playlist and juz listening

The library has Surahs, Juz and Playlist views. The Juz view includes every intersecting surah with its actual ayah range, so surahs spanning a boundary appear under both relevant headings. The play action queues the full recordings for that juz, in Qur’an order, using the selected reciter. These are full-surah audio files, not verse-aligned juz excerpts; this limitation is stated in the view.

The personal playlist stores ordered surah/reciter pairs in `wmc-hifdh-playlist-v1` in localStorage. Different reciters of the same surah are separate entries; exact duplicates are prevented. Add/remove controls work by touch or keyboard. The playlist survives reloads in the same browser, but does not sync between devices and does not itself download audio. Complete cached recordings retain offline playback in a queue.

Playing a playlist or juz disables native single-track looping and advances on the audio `ended` event. The whole sequence repeats by default; repeat can be switched off. Queued entries start at the beginning instead of applying a previous individual listening position. The player offers previous/next recording controls and an exit back to single-surah listening. Removing the current playlist entry moves to the next remaining entry; removing the last entry stops playback. Reloading retains the playlist without automatically starting it.

## Development checks

Run `node --test hifz/tests/*.test.mjs` and `node --check hifz/app.mjs`. Serve the repository root over localhost. Increment the shell cache version whenever shell files change.

Tests cover catalogue integrity, juz intersections, multilingual search, resume bounds, source-aware cached audio, incomplete downloads, cancellation, custom-file persistence and cache isolation. All 226 audio endpoints returned HTTP 200, matching file sizes and CORS headers. Browser checks include direct AAC playback, replacing a stale saved default, saving and switching immediately to a local Blob, looping with the network disabled, unavailable-source handling and the simplified layout. Earlier checks also covered mobile layout, offline reload and custom-file restoration.

Playlist checks cover stored entry validation, reciter-specific entries, all 30 juz ranges and sequence boundaries. Browser checks verified one-tap surah/reciter switching, saved and streamed playlist entries, natural end advancement, repeat wrapping, stopping with repeat off, removing current and final entries, reload persistence, mixed reciters, juz playback and offline saved sequences. Layouts were reviewed at desktop, 820px tablet and 390px phone widths without horizontal overflow.
