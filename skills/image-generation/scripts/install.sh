#!/usr/bin/env bash
set -euo pipefail

if ! command -v node >/dev/null 2>&1; then
  echo "node is required"
  exit 1
fi

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
mkdir -p "$SKILL_DIR/downloads/generated-images"
echo "install complete"
echo "next: run 'npm run imggen -- --prompt \"your prompt\"'"
