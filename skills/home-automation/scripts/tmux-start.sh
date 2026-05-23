#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
WATCHDOG="$REPO_ROOT/skills/services/scripts/service-watchdog.sh"
SESSION_NAME="agent-home-automation"
ENV_FILE="$REPO_ROOT/.envrc"
LOG_FILE="$REPO_ROOT/skills/services/logs/services/agent-home-automation.log"
COMMAND="./scripts/ha-daemon.sh"

if [ ! -x "$WATCHDOG" ]; then
  echo "watchdog missing or not executable: $WATCHDOG"
  exit 1
fi

if tmux has-session -t "$SESSION_NAME" 2>/dev/null; then
  echo "Started service: $SESSION_NAME"
  exit 0
fi

WATCHDOG_CMD="'$WATCHDOG' --service '$SESSION_NAME' --workdir '$ROOT_DIR' --env-file '$ENV_FILE' --log-file '$LOG_FILE' --command '$COMMAND'"
tmux new-session -d -s "$SESSION_NAME" "$WATCHDOG_CMD"
echo "Started service: $SESSION_NAME"
