#!/usr/bin/env bash
# Builds the Android APK (64-bit ARM, which covers current phones and Apple-silicon emulators).
#
#   scripts/android-build.sh debug     # quick compile check, signed with the throw-away debug key
#   scripts/android-build.sh release   # optimised; signed with your release key if provided
#
# Release signing reads these environment variables (set from GitHub secrets in the workflow):
#   ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD
# Without them the release APK is left unsigned (it cannot be installed) and says so in its name.
#
# Needs: JDK 17, Android SDK (ANDROID_HOME), NDK (NDK_HOME), Rust target aarch64-linux-android.
set -euo pipefail

mode="${1:-release}"
version="$(node -p "require('./package.json').version")"
out="dist-android"
rm -rf "$out"
mkdir -p "$out"

if [ ! -d src-tauri/gen/android ]; then
  npm run tauri -- android init --ci
fi

# The generated project starts with the default Tauri launcher icon. Replace it with ours:
# the app icon set first (legacy mipmaps), then the adaptive-icon layers from assets/icon/android.
res=src-tauri/gen/android/app/src/main/res
npm run tauri -- icon assets/icon/icon.png
cp -R assets/icon/android/. "$res/"

# Our MainActivity adds a small bridge so the web layer can set the status-bar icon colour.
activity="$(find src-tauri/gen/android -name MainActivity.kt -path '*/src/main/*' | head -n 1)"
[ -n "$activity" ] || { echo "MainActivity.kt not found in the generated project" >&2; exit 1; }
cp scripts/android/MainActivity.kt "$activity"

# FileBridge.shareCsv hands the CSV to other apps through a FileProvider: declare it in the manifest
# (once) and give it the folder it may serve.
manifest=src-tauri/gen/android/app/src/main/AndroidManifest.xml
[ -f "$manifest" ] || { echo "AndroidManifest.xml not found in the generated project" >&2; exit 1; }
if ! grep -q 'FILE_PROVIDER_PATHS' "$manifest"; then
  python3 - "$manifest" scripts/android/provider.xml <<'PY'
import sys
path, snippet = sys.argv[1], open(sys.argv[2]).read()
text = open(path, encoding="utf-8").read()
assert text.count("</application>") == 1, "unexpected AndroidManifest.xml"
open(path, "w", encoding="utf-8").write(text.replace("</application>", snippet + "</application>"))
PY
fi
mkdir -p "$res/xml"
cp scripts/android/file_paths.xml "$res/xml/file_paths.xml"

if [ "$mode" = "debug" ]; then
  npm run tauri -- android build --apk --debug --target aarch64 --ci
else
  npm run tauri -- android build --apk --target aarch64 --ci
fi

# The exact output path depends on the Tauri/Gradle version, so look for it.
mapfile -t apks < <(find src-tauri/gen/android -name '*.apk' -path "*/$mode/*" -not -path '*/intermediates/*')
if [ "${#apks[@]}" -ne 1 ]; then
  echo "Expected exactly one $mode APK, found ${#apks[@]}:" >&2
  printf '  %s\n' "${apks[@]}" >&2
  exit 1
fi
apk="${apks[0]}"
name="mybooksort-${version}-android-arm64"

if [ "$mode" = "debug" ]; then
  cp "$apk" "$out/${name}-debug.apk"
elif [ -n "${ANDROID_KEYSTORE_BASE64:-}" ]; then
  keystore="$(mktemp)"
  echo "$ANDROID_KEYSTORE_BASE64" | base64 -d > "$keystore"
  build_tools="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -n1)"
  "$build_tools/zipalign" -p -f 4 "$apk" "$out/aligned.apk"
  KS_PASS="$ANDROID_KEYSTORE_PASSWORD" KEY_PASS="${ANDROID_KEY_PASSWORD:-$ANDROID_KEYSTORE_PASSWORD}" \
    "$build_tools/apksigner" sign \
      --ks "$keystore" --ks-pass env:KS_PASS \
      --ks-key-alias "$ANDROID_KEY_ALIAS" --key-pass env:KEY_PASS \
      --out "$out/${name}.apk" "$out/aligned.apk"
  "$build_tools/apksigner" verify --verbose "$out/${name}.apk"
  rm -f "$out/aligned.apk" "$keystore"
else
  echo "::warning::No ANDROID_KEYSTORE_BASE64 secret: the release APK is NOT signed and cannot be installed."
  cp "$apk" "$out/${name}-unsigned.apk"
fi

ls -l "$out"
