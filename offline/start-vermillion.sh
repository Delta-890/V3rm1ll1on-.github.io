#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
if command -v node >/dev/null 2>&1; then
  exec node server.mjs
elif command -v python3 >/dev/null 2>&1; then
  exec python3 -m http.server 8000 --directory site
elif command -v python >/dev/null 2>&1; then
  exec python -m http.server 8000 --directory site
else
  echo "Install Node.js or Python, then run this launcher again." >&2
  exit 1
fi

