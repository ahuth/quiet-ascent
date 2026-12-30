#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if command -v node >/dev/null 2>&1; then
  exec node scripts/validate-level.js "$@"
elif [ -x /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc ]; then
  exec /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc scripts/validate-level.js -- "$@"
else
  echo "Error: neither node nor macOS jsc found." >&2
  exit 1
fi
