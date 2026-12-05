#!/bin/bash
# Blocks edits to files that must only change by Will's hand. Exit code 2 = block and tell Claude why.
if ! command -v jq >/dev/null 2>&1; then
  echo "Blocked: 'jq' is not installed, so the safety hook cannot check this edit. Ask Will to run: brew install jq" >&2
  exit 2
fi

FILE=$(jq -r '.tool_input.file_path // empty')
FILE="${FILE//\\//}"
[ -z "$FILE" ] && exit 0

PROTECTED=(
  "/.github/"            # CI, release gate, pinned actions
  "/SECURITY.md"
  "/CODE_SIGNING_POLICY.md"
  "/LICENSE"
  "/vercel.json"
  "/src-tauri/tauri.conf.json"   # updater key + version (version changes only through npm run bump)
  "/package-lock.json"
  "/Cargo.lock"
  "/.env"
  ".key"
  ".jks"
  "keystore.properties"
  "/.git/"
  "/.claude/settings"    # these rules themselves
  "/.claude/hooks/"
)
for p in "${PROTECTED[@]}"; do
  if [[ "$FILE" == *"$p"* ]]; then
    echo "Blocked by .claude/hooks/guard-edit.sh: $FILE is protected ('$p'). Do not edit it or work around this. Tell Will what change you need and why, and let Will make it." >&2
    exit 2
  fi
done
exit 0
