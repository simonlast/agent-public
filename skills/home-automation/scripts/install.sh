#!/usr/bin/env bash
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$SKILL_DIR/../.." && pwd)"
PYTHON_BIN="${HOME_AUTOMATION_PYTHON_BIN:-/opt/homebrew/bin/python3.12}"
VENV_DIR="$SKILL_DIR/.venv"
HASS_CONFIG_DIR="${HOME_AUTOMATION_CONFIG_DIR:-$SKILL_DIR/.ha-config}"
CONFIG_FILE="$HASS_CONFIG_DIR/configuration.yaml"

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
mkdir -p "$REPO_ROOT/skills/telegram/downloads" "$REPO_ROOT/skills/image-generation/downloads" "$HASS_CONFIG_DIR/snapshots"

if [ ! -f "$CONFIG_FILE" ]; then
  cat > "$CONFIG_FILE" <<'EOF'
# Loads default set of integrations. Do not remove.
default_config:

# Load frontend themes from the themes folder
frontend:
  themes: !include_dir_merge_named themes

automation: !include automations.yaml
script: !include scripts.yaml
scene: !include scenes.yaml
EOF
fi

if ! rg -n '^homeassistant:' "$CONFIG_FILE" >/dev/null 2>&1; then
  cat >> "$CONFIG_FILE" <<EOF

homeassistant:
  allowlist_external_dirs:
    - /tmp
    - $REPO_ROOT/skills/telegram/downloads
    - $REPO_ROOT/skills/image-generation/downloads
    - $HASS_CONFIG_DIR/snapshots
EOF
fi

echo "home-automation skill install complete"
echo "skill dir: $SKILL_DIR"
echo "python: $PYTHON_BIN"
echo "venv: $VENV_DIR"
echo "config: $HASS_CONFIG_DIR"
echo "next: run npm run tmux:start to launch Home Assistant UI"
echo "after onboarding, export HA_BASE_URL and HA_TOKEN for API control"
