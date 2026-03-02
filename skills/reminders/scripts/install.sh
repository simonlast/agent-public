#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
mkdir -p "$ROOT_DIR/bin" "$ROOT_DIR/state"

if ! command -v swift >/dev/null 2>&1; then
  echo "swift is required but not found"
  exit 1
fi

"$ROOT_DIR/scripts/build.sh"
echo "reminders installed"
