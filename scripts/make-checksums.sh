#!/usr/bin/env bash
# Two modes, both for a (draft) release identified by tag:
#   make-checksums.sh <tag> <dir>      download every asset into <dir> and write <dir>/../SHA256SUMS.txt
#                                      (the file goes next to <dir>, so it is not attested/hashed itself)
#   make-checksums.sh <tag> upload     upload SHA256SUMS.txt (replacing an old one) to the release
# Usage: GH_TOKEN=... GITHUB_REPOSITORY=owner/repo scripts/make-checksums.sh v0.4.4 assets
# Needs: gh, curl, sha256sum.
set -euo pipefail

tag="${1:?usage: make-checksums.sh <tag> <dir|upload>}"
mode="${2:?usage: make-checksums.sh <tag> <dir|upload>}"
repo="${GITHUB_REPOSITORY:?GITHUB_REPOSITORY is not set}"
api="repos/$repo"

id="$(gh api "$api/releases?per_page=100" --jq ".[] | select(.tag_name==\"$tag\") | .id" | head -n1)"
[ -n "$id" ] || { echo "No release found for tag $tag" >&2; exit 1; }

if [ "$mode" = "upload" ]; then
  [ -s SHA256SUMS.txt ] || { echo "SHA256SUMS.txt not found; run the download step first." >&2; exit 1; }
  old="$(gh api "$api/releases/$id/assets?per_page=100" --jq '.[] | select(.name=="SHA256SUMS.txt") | .id')"
  if [ -n "$old" ]; then gh api -X DELETE "$api/releases/assets/$old" > /dev/null; fi
  gh api -X POST "https://uploads.github.com/$api/releases/$id/assets?name=SHA256SUMS.txt" \
    -H "Content-Type: text/plain" --input SHA256SUMS.txt > /dev/null
  echo "Uploaded SHA256SUMS.txt to release $id."
  exit 0
fi

dir="$mode"
mkdir -p "$dir"
gh api --paginate "$api/releases/$id/assets?per_page=100" --jq '.[] | select(.name != "SHA256SUMS.txt") | [.id, .name] | @tsv' > "$dir.tsv"
[ -s "$dir.tsv" ] || { echo "Release has no assets." >&2; exit 1; }
while IFS=$'\t' read -r aid aname; do
  curl -fsSL -H "Authorization: Bearer $GH_TOKEN" -H "Accept: application/octet-stream" \
    "https://api.github.com/$api/releases/assets/$aid" -o "$dir/$aname"
done < "$dir.tsv"
(cd "$dir" && find . -maxdepth 1 -type f -printf "%f\n" | LC_ALL=C sort | xargs -d "\n" sha256sum --) > SHA256SUMS.txt
echo "Wrote SHA256SUMS.txt for $(wc -l < SHA256SUMS.txt) files."
