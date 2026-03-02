#!/usr/bin/env bash
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$SKILL_DIR/../.." && pwd)"
SVC="$REPO_ROOT/skills/services/scripts/svc.mjs"

if [ ! -x "$SVC" ]; then
  echo "svc CLI missing or not executable: $SVC"
  exit 1
fi

node "$SVC" up codex-app-server

cd "$SKILL_DIR"
node_modules/.bin/tsx src/bootstrap.ts

echo "Started service: codex-app-server"
