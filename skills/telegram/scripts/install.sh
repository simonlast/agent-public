#!/usr/bin/env bash
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$SKILL_DIR/../.." && pwd)"

need_cmd() {
  local name="$1"
  if ! command -v "$name" >/dev/null 2>&1; then
    echo "missing required command: $name"
    return 1
  fi
}

install_tmux_if_possible() {
  if command -v tmux >/dev/null 2>&1; then
    return 0
  fi

  if command -v brew >/dev/null 2>&1; then
    echo "tmux not found; installing with Homebrew..."
    brew install tmux
    return 0
  fi

  echo "tmux is missing and Homebrew is unavailable. Install tmux manually."
  return 1
}

need_cmd node
need_cmd npm
install_tmux_if_possible

CODEX_MANAGER_DIR="$REPO_ROOT/skills/codex"
if [ ! -f "$CODEX_MANAGER_DIR/package.json" ]; then
  echo "missing codex skill at $CODEX_MANAGER_DIR"
  exit 1
fi

cd "$SKILL_DIR"
npm install

ENVRC_PATH="$REPO_ROOT/.envrc"
if [ ! -f "$ENVRC_PATH" ]; then
  cp "$SKILL_DIR/.env.example" "$ENVRC_PATH"
  echo "created $ENVRC_PATH from skills/telegram/.env.example"
fi

echo "install complete"
echo "next: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in $ENVRC_PATH"
