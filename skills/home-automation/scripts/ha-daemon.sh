#!/usr/bin/env bash
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$SKILL_DIR/../.." && pwd)"
ENV_FILE="$REPO_ROOT/.envrc"
VENV_DIR="$SKILL_DIR/.venv"
HASS_BIN="$VENV_DIR/bin/hass"
HASS_CONFIG_DIR="${HOME_AUTOMATION_CONFIG_DIR:-$SKILL_DIR/.ha-config}"
BACKOFF=2

if [ -f "$ENV_FILE" ]; then
  set -a
  source "$ENV_FILE"
  set +a
fi

mkdir -p "$HASS_CONFIG_DIR"

while true; do
  if [ ! -x "$HASS_BIN" ]; then
    echo "home-automation: missing Home Assistant runtime at $HASS_BIN"
    echo "home-automation: run npm run install:local in $SKILL_DIR"
    sleep 30
    continue
  fi

  echo "home-automation: starting Home Assistant at http://127.0.0.1:8123 (config: $HASS_CONFIG_DIR)"
  set +e
  "$HASS_BIN" -c "$HASS_CONFIG_DIR"
  code=$?
  set -e
  echo "home-automation: Home Assistant exited with code $code"
  echo "home-automation: restarting in ${BACKOFF}s"
  sleep "$BACKOFF"
  if [ "$BACKOFF" -lt 60 ]; then
    BACKOFF=$((BACKOFF * 2))
  fi
done
