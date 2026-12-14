#!/usr/bin/env bash
# Renders the store screenshots, feature graphic and portfolio/release-site images
# from the raw emulator captures in raw/ (phone, 1080x2220) and raw/tablet/ (1536x2048).
# macOS + Brave (or Chrome) + ffmpeg. Run from anywhere: scripts/screenshots/render.sh
set -euo pipefail
cd "$(dirname "$0")"
ROOT=../..
BROWSER="${BROWSER:-/Applications/Brave Browser.app/Contents/MacOS/Brave Browser}"
shot() { "$BROWSER" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
  --virtual-time-budget=3000 --force-device-scale-factor="${4:-1}" --window-size="$2" --screenshot="$3" "file://$PWD/$1" 2>/dev/null; }
enc() { python3 -I -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$1"; }

# 1. Crop the Android status/navigation bars (and the tablet taskbar), add a little top room.
mkdir -p cropped/phone cropped/tablet
for f in raw/*.png; do ffmpeg -loglevel error -y -i "$f" -vf "crop=1080:2088:0:66,pad=1080:2128:0:40:0xF4EDDF" "cropped/phone/$(basename "$f")"; done
for f in raw/tablet/*.png; do ffmpeg -loglevel error -y -i "$f" -vf "crop=1536:1870:0:58,pad=1536:1906:0:36:0xF4EDDF" "cropped/tablet/$(basename "$f")"; done

# 2. Framed store screenshots.
NAMES=(01-home 02-crop 03-color 04-blur 05-text 06-resize)
TITLES=("Five pro tools.\nZero uploads." "Crop, rotate\n& flip" "Color, warmth &\none-tap looks" "Hide what's\nprivate" "Text & logo\nwatermarks" "HEIC in. JPG, PNG,\nWEBP or BMP out.")
P=$ROOT/docs/promotion
for i in "${!NAMES[@]}"; do
  n=${NAMES[$i]}; t=$(enc "$(printf '%s' "${TITLES[$i]}" | sed 's/\\n/\n/g')")
  shot "frame.html?shot=cropped/phone/$n.png&w=1080&h=2400&title=$t" 1080,2400 "$P/android/screenshots/phone/$n.png"
  shot "frame.html?shot=cropped/phone/$n.png&w=1290&h=2796&title=$t" 1290,2796 "$P/ios/screenshots/6.9-inch/$n.png"
  shot "frame.html?shot=cropped/tablet/$n.png&w=2064&h=2752&device=tablet&title=$t" 2064,2752 "$P/ios/screenshots/ipad-13-inch/$n.png"
  echo "framed $n"
done

# 3. Feature graphic (Play Store 1024x500).
shot feature.html 1024,500 "$P/android/feature-graphic/feature-graphic-1024x500.png"

# 4. Release site (../releases) and portfolio (../artfred-portfolio), when checked out next to this repo.
REL=$ROOT/../releases/assets/img/whisker
if [ -d "$REL" ]; then
  for n in "${NAMES[@]}"; do ffmpeg -loglevel error -y -i "$P/android/screenshots/phone/$n.png" -vf scale=630:1400 -q:v 3 "$REL/$n.jpg"; done
  ffmpeg -loglevel error -y -i "$P/android/feature-graphic/feature-graphic-1024x500.png" -q:v 2 "$REL/feature.jpg"
  cp "$ROOT/assets/brand/kit/icon-512.png" "$REL/icon.png"
  echo "release site images updated"
fi
PF=$ROOT/../artfred-portfolio/public/images
if [ -d "$PF" ]; then
  shot feature.html 1024,500 "$PF/ws-cover.png" 2
  shot "gallery.html?a=cropped/phone/01-home.png&b=cropped/phone/02-crop.png&c=cropped/phone/03-color.png" 1600,800 "$PF/ws-shots-1.png"
  shot "gallery.html?a=cropped/phone/04-blur.png&b=cropped/phone/05-text.png&c=cropped/phone/06-resize.png" 1600,800 "$PF/ws-shots-2.png"
  echo "portfolio images updated"
fi
