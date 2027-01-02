#!/usr/bin/env bash
# Runs every check. The two long searches go in their own processes alongside the rest.
set -uo pipefail
cd "$(dirname "$0")/.."

if ! command -v node >/dev/null 2>&1; then
  if [ -x /opt/homebrew/bin/fnm ]; then
    eval "$(/opt/homebrew/bin/fnm env)"
    /opt/homebrew/bin/fnm use default >/dev/null 2>&1 || /opt/homebrew/bin/fnm use "$(/opt/homebrew/bin/fnm list | awk '/v[0-9]/{print $2; exit}')" >/dev/null 2>&1 || true
  fi
fi

if command -v node >/dev/null 2>&1; then
  run() { node scripts/validate-level.js "$@"; }
elif [ -x /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc ]; then
  run() { /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc scripts/validate-level.js -- "$@"; }
else
  echo "Error: neither node nor macOS jsc found." >&2
  exit 1
fi

out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
run leap "$@" >"$out/leap" 2>&1 & leap=$!
run ridge "$@" >"$out/ridge" 2>&1 & ridge=$!
failed=0
run routes "$@" || failed=1
wait $leap || failed=1
cat "$out/leap"
wait $ridge || failed=1
cat "$out/ridge"
exit $failed
