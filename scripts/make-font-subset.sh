#!/usr/bin/env bash
# Builds the self-hosted UI font src/fonts/PretendardSubset.woff2 from the full PretendardVariable.woff2
# (not committed; default path assets/fonts-src/). Needs Python fontTools with brotli.
# Kept: weight axis 400-700, Basic Latin, the 2,350 KS X 1001 Hangul syllables, Hangul compatibility jamo (choseong
# search) and every other non-ASCII character used in the UI sources. Anything else falls back to the
# system fonts listed after "Pretendard" in src/styles.css.
# Run again after adding UI text with new symbols; the woff2 and license copies are committed.
set -euo pipefail
src_dir=${1:-assets/fonts-src}
out=src/fonts
mkdir -p "$out" web-public/fonts public/fonts
chars=$(mktemp)
full=$(mktemp --suffix=.woff2)
trap 'rm -f "$chars" "$full"' EXIT

python3 -I - "$chars" <<'PY'
import glob, sys
text = set()
# KS X 1001 Hangul block: EUC-KR lead bytes 0xB0-0xC8, trail bytes 0xA1-0xFE (25 x 94 = 2,350).
for hi in range(0xB0, 0xC9):
    for lo in range(0xA1, 0xFF):
        text.add(bytes([hi, lo]).decode("euc-kr"))
files = glob.glob("src/locales/*.json") + ["index.html"] + glob.glob("src/**/*.ts", recursive=True) + glob.glob("src/**/*.css", recursive=True)
for f in files:
    text.update(c for c in open(f, encoding="utf-8").read() if ord(c) > 0x7E)
text.discard("﻿")
with open(sys.argv[1], "w", encoding="utf-8") as fh:
    fh.write("".join(sorted(text)))
PY

python3 -I -m fontTools.subset "$src_dir/PretendardVariable.woff2" \
  --unicodes="U+0020-007E,U+00A0,U+3131-318E" \
  --text-file="$chars" \
  --layout-features='*' \
  --no-hinting \
  --desubroutinize \
  --flavor=woff2 \
  --output-file="$full"

# The UI only uses weights 400-700; cutting the axis to that range keeps the file under 400 KB.
python3 -I -m fontTools.varLib.instancer "$full" wght=400:700 -o "$out/PretendardSubset.woff2"

for d in "$out" web-public/fonts public/fonts; do cp "$src_dir/LICENSE" "$d/LICENSE-Pretendard.txt"; done
ls -l "$out/PretendardSubset.woff2"
