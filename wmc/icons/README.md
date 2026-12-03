# WMC application icons

Shared by the WMC menu, Hifdh, Nasheeds, Yasser Archives and Yasser Radio.
All artwork is exported from the existing `wmc/wmc-logo.png`; no lettering is recreated.

- Apple: opaque PNGs at 152, 167 and 180 px.
- App launchers and media artwork: opaque 192 and 512 px PNGs.
- Android adaptive launchers: a separate 512 px maskable icon with the wordmark inside the central 80% safe circle.
- Browser tabs: the gold WMC monogram at 16, 32 and 48 px.

Regenerate with `sh wmc/scripts/export-icons.sh` from the repository root (requires FFmpeg).
Keep the full square backgrounds: operating systems apply their own corner masks.
When changing artwork, increment the filename version, update all five HTML heads and manifests,
and increment Hifdh's shell cache in `hifz/sw.js`. Each page retains its own manifest ID and scope.
