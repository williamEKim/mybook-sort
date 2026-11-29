#!/usr/bin/env bash
# Re-renders the Android adaptive-icon layers from assets/icon/android-*.svg into assets/icon/android/.
# Needs rsvg-convert (librsvg). The results are committed, so CI does not need this tool.
set -euo pipefail
out=assets/icon/android
declare -A px=([mdpi]=108 [hdpi]=162 [xhdpi]=216 [xxhdpi]=324 [xxxhdpi]=432)
for d in "${!px[@]}"; do
  mkdir -p "$out/mipmap-$d"
  rsvg-convert -w "${px[$d]}" -h "${px[$d]}" assets/icon/android-foreground.svg -o "$out/mipmap-$d/ic_launcher_foreground.png"
  rsvg-convert -w "${px[$d]}" -h "${px[$d]}" assets/icon/android-monochrome.svg -o "$out/mipmap-$d/ic_launcher_monochrome.png"
done
mkdir -p "$out/values" "$out/mipmap-anydpi-v26"
cat > "$out/values/ic_launcher_background.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<resources>
  <color name="ic_launcher_background">#422701</color>
</resources>
XML
cat > "$out/mipmap-anydpi-v26/ic_launcher.xml" <<'XML'
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
  <background android:drawable="@color/ic_launcher_background"/>
  <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
XML
