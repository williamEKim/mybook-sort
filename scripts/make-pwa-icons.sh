#!/usr/bin/env bash
# Renders the web app icons into web-public/icons/ (needs rsvg-convert from librsvg).
# The PNGs are committed, so CI and `npm run build:web` do not need this tool.
set -euo pipefail
out=web-public/icons
mkdir -p "$out"
cp assets/icon/pwa-icon.svg "$out/icon.svg"
rsvg-convert -w 180 -h 180 assets/icon/pwa-icon.svg -o "$out/apple-touch-icon.png"
rsvg-convert -w 192 -h 192 assets/icon/pwa-icon.svg -o "$out/icon-192.png"
rsvg-convert -w 512 -h 512 assets/icon/pwa-icon.svg -o "$out/icon-512.png"
rsvg-convert -w 512 -h 512 assets/icon/pwa-maskable.svg -o "$out/icon-maskable-512.png"
