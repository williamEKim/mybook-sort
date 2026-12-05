#!/bin/bash
# Blocks shell commands that only the maintainer (Will) may run. Exit code 2 = block and tell Claude why.
# Fail closed: if jq is missing the hook refuses everything instead of silently allowing.
if ! command -v jq >/dev/null 2>&1; then
  echo "Blocked: 'jq' is not installed, so the safety hook cannot check this command. Ask Will to run: brew install jq" >&2
  exit 2
fi

CMD=$(jq -r '.tool_input.command // empty')
[ -z "$CMD" ] && exit 0

deny() {
  echo "Blocked by .claude/hooks/guard-bash.sh: $1. Do not try another way around it. Tell Will what you wanted to do and let Will run it." >&2
  exit 2
}

# Release, publishing, CI and remote-changing commands belong to Will only.
[[ "$CMD" =~ git([[:space:]]+-[^[:space:]]+([[:space:]]+[^[:space:]]+)?)*[[:space:]]+push ]] && deny "git push"
[[ "$CMD" =~ git([[:space:]]+-[^[:space:]]+([[:space:]]+[^[:space:]]+)?)*[[:space:]]+tag([[:space:]]|$) ]] && [[ ! "$CMD" =~ git[[:space:]]+tag[[:space:]]+(-l|--list) ]] && deny "git tag"
[[ "$CMD" =~ (^|[^[:alnum:]_-])gh[[:space:]]+(release|workflow|api|secret|variable|auth|repo|ruleset)([[:space:]]|$) ]] && deny "gh release/workflow/api/secret/repo"
[[ "$CMD" =~ gh[[:space:]]+run[[:space:]]+(rerun|cancel|delete) ]] && deny "gh run rerun/cancel/delete"
[[ "$CMD" =~ gh[[:space:]]+pr[[:space:]]+(merge|close) ]] && deny "gh pr merge/close"
[[ "$CMD" =~ npm[[:space:]]+(run[[:space:]]+bump|publish|version) ]] && deny "version bump / publish"
[[ "$CMD" =~ (^|[[:space:]])--no-verify ]] && deny "--no-verify"
[[ "$CMD" =~ git[[:space:]].*(reset[[:space:]]+--hard|clean[[:space:]]+-[a-z]*f|branch[[:space:]]+-D|checkout[[:space:]]+--[[:space:]]|restore[[:space:]]+\.) ]] && deny "a command that discards work"
[[ "$CMD" =~ (^|[[:space:]])sudo[[:space:]] ]] && deny "sudo"
[[ "$CMD" =~ (curl|wget)[[:space:]] ]] && deny "downloading/uploading with curl/wget"
[[ "$CMD" =~ rm[[:space:]]+-[a-zA-Z]*[rR] ]] && deny "recursive rm"

# Commits are allowed only on a work branch (claude/...), never on main or release.
if [[ "$CMD" =~ git([[:space:]]+-[^[:space:]]+([[:space:]]+[^[:space:]]+)?)*[[:space:]]+(commit|merge|rebase|cherry-pick|am)([[:space:]]|$) ]]; then
  BRANCH=$(git -C "${CLAUDE_PROJECT_DIR:-.}" rev-parse --abbrev-ref HEAD 2>/dev/null)
  case "$BRANCH" in
    claude/*) ;;
    *) deny "committing on branch '$BRANCH' (work only on a branch named claude/<topic>; create it first with: git switch -c claude/<topic>)" ;;
  esac
fi
exit 0
