#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SVC="$ROOT_DIR/scripts/svc.mjs"

if [ ! -x "$SVC" ]; then
  echo "svc CLI is required: $SVC"
  exit 1
fi

node "$SVC" up-all

echo "all required services are up"
