#!/bin/sh
# Export the existing WMC artwork at platform sizes; never redraw the logo.
set -eu
cd "$(dirname "$0")/.."
mkdir -p icons
export_icon() {
  size="$1"; width="$2"; crop="$3"; name="$4"
  ffmpeg -hide_banner -loglevel error -y \
    -f lavfi -i "color=c=0x0b1113:s=${size}x${size}:d=1" -i wmc-logo.png \
    -filter_complex "[1:v]crop=${crop},scale=${width}:-1:flags=lanczos[mark];[0:v][mark]overlay=(W-w)/2:(H-h)/2,format=rgb24" \
    -frames:v 1 -update 1 "icons/$name.png"
}
export_icon 512 410 '1300:665:350:641' wmc-app-512-v1
export_icon 192 154 '1300:665:350:641' wmc-app-192-v1
# Keep the complete artwork inside the maskable icon's central 80% circle.
export_icon 512 346 '1300:665:350:641' wmc-maskable-512-v1
export_icon 180 144 '1300:665:350:641' wmc-apple-180-v1
export_icon 167 134 '1300:665:350:641' wmc-apple-167-v1
export_icon 152 122 '1300:665:350:641' wmc-apple-152-v1
# Only the WMC monogram remains legible at browser-tab sizes.
export_icon 48 44 '1300:365:350:641' wmc-favicon-48-v1
export_icon 32 30 '1300:365:350:641' wmc-favicon-32-v1
export_icon 16 16 '1300:365:350:641' wmc-favicon-16-v1
