#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
SVC="$REPO_ROOT/skills/services/scripts/svc.mjs"

if [ ! -x "$SVC" ]; then
  echo "svc CLI missing or not executable: $SVC"
  exit 1
fi

node "$SVC" up agent-home-automation
echo "Started service: agent-home-automation"
