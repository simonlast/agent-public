#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$ROOT_DIR/src/main.swift"
OUT="$ROOT_DIR/bin/reminders"

mkdir -p "$(dirname "$OUT")"
swiftc "$SRC" -O -o "$OUT"
chmod +x "$OUT"
echo "built $OUT"
