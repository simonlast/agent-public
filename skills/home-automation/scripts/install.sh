#!/usr/bin/env bash
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PYTHON_BIN="${HOME_AUTOMATION_PYTHON_BIN:-/opt/homebrew/bin/python3.12}"
VENV_DIR="$SKILL_DIR/.venv"
HASS_CONFIG_DIR="${HOME_AUTOMATION_CONFIG_DIR:-$SKILL_DIR/.ha-config}"

for cmd in node npm curl; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "missing required command: $cmd"
    exit 1
  fi
done

if [ ! -x "$PYTHON_BIN" ]; then
  echo "missing required python runtime: $PYTHON_BIN"
  echo "install with: brew install python@3.12"
  exit 1
fi

if [ ! -d "$VENV_DIR" ]; then
  "$PYTHON_BIN" -m venv "$VENV_DIR"
fi

"$VENV_DIR/bin/python" -m pip install --upgrade pip setuptools wheel >/dev/null
"$VENV_DIR/bin/pip" install --upgrade homeassistant
"$SKILL_DIR/scripts/patch-aiohue.sh"
"$SKILL_DIR/scripts/patch-nest.sh"

mkdir -p "$HASS_CONFIG_DIR"

echo "home-automation skill install complete"
echo "skill dir: $SKILL_DIR"
echo "python: $PYTHON_BIN"
echo "venv: $VENV_DIR"
echo "config: $HASS_CONFIG_DIR"
echo "next: run npm run tmux:start to launch Home Assistant UI"
echo "after onboarding, export HA_BASE_URL and HA_TOKEN for API control"
