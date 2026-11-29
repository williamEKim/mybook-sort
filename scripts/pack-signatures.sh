#!/usr/bin/env bash
# Tidies a release: moves the per-file *.sig assets into a single signatures-<tag>.zip
# (the zip contains a "signature/" folder; GitHub release assets themselves cannot have folders).
#
# The in-app updater does not need the .sig files: their contents are already inside latest.json.
# So before deleting anything this checks that latest.json exists and every platform in it has a
# non-empty signature. If not, nothing is deleted.
#
# Usage: GH_TOKEN=... GITHUB_REPOSITORY=owner/repo scripts/pack-signatures.sh v0.3.0
# Works on draft releases too. Needs: gh, jq, zip, curl.
set -euo pipefail

tag="${1:?usage: pack-signatures.sh <tag>}"
repo="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is not set}"
api="repos/$repo"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

id="$(gh api "$api/releases?per_page=100" --jq ".[] | select(.tag_name==\"$tag\") | .id" | head -n1)"
[ -n "$id" ] || { echo "No release found for tag $tag" >&2; exit 1; }

gh api --paginate "$api/releases/$id/assets?per_page=100" --jq '.[] | [.id, .name] | @tsv' > "$work/assets.tsv"

download() { # <asset id> <output file>
  curl -fsSL -H "Authorization: Bearer $GH_TOKEN" -H "Accept: application/octet-stream" \
    "https://api.github.com/$api/releases/assets/$1" -o "$2"
}

latest_id="$(awk -F'\t' '$2=="latest.json" {print $1}' "$work/assets.tsv" | head -n1)"
[ -n "$latest_id" ] || { echo "latest.json is not in the release yet; not touching any .sig file." >&2; exit 1; }
download "$latest_id" "$work/latest.json"
if ! jq -e '(.platforms | length) > 0 and (.platforms | to_entries | all(.value.signature | type == "string" and length > 0))' \
  "$work/latest.json" > /dev/null; then
  echo "latest.json has a platform without a signature; not touching any .sig file." >&2
  exit 1
fi

awk -F'\t' '$2 ~ /\.sig$/' "$work/assets.tsv" > "$work/sigs.tsv"
if [ ! -s "$work/sigs.tsv" ]; then
  echo "No .sig assets to pack."
  exit 0
fi

mkdir "$work/signature"
while IFS=$'\t' read -r aid aname; do
  download "$aid" "$work/signature/$aname"
done < "$work/sigs.tsv"

zipname="signatures-$tag.zip"
(cd "$work" && zip -qr "$zipname" signature)
[ "$(unzip -l "$work/$zipname" | grep -c '\.sig$')" -eq "$(wc -l < "$work/sigs.tsv")" ] \
  || { echo "zip does not contain every .sig file; aborting." >&2; exit 1; }

old="$(awk -F'\t' -v n="$zipname" '$2==n {print $1}' "$work/assets.tsv" | head -n1)"
if [ -n "$old" ]; then gh api -X DELETE "$api/releases/assets/$old" > /dev/null; fi
gh api -X POST "https://uploads.github.com/$api/releases/$id/assets?name=$zipname" \
  -H "Content-Type: application/zip" --input "$work/$zipname" > /dev/null

while IFS=$'\t' read -r aid _; do
  gh api -X DELETE "$api/releases/assets/$aid" > /dev/null
done < "$work/sigs.tsv"

echo "Packed $(wc -l < "$work/sigs.tsv") signature files into $zipname."
