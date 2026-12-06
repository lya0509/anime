#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
DIST_DIR="$ROOT_DIR/dist"
OUT_ZIP="$DIST_DIR/echado-roku-channel.zip"

mkdir -p "$DIST_DIR"
rm -f "$OUT_ZIP"

(
  cd "$ROOT_DIR"
  if command -v zip >/dev/null 2>&1; then
    zip -r "$OUT_ZIP" manifest source components images
  else
    python3 -m zipfile -c "$OUT_ZIP" manifest source components images
  fi
)

echo "Roku channel packaged at: $OUT_ZIP"
