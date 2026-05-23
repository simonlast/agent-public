#!/usr/bin/env bash
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$SKILL_DIR/../.." && pwd)"
ENVRC_PATH="$REPO_ROOT/.envrc"

for cmd in node npm codex; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "missing required command: $cmd"
    exit 1
  fi
done

if ! command -v tmux >/dev/null 2>&1; then
  if command -v brew >/dev/null 2>&1; then
    brew install tmux
  else
    echo "tmux is missing and Homebrew is unavailable"
    exit 1
  fi
fi

cd "$SKILL_DIR"
npm install

if [ ! -f "$ENVRC_PATH" ]; then
  touch "$ENVRC_PATH"
fi

ensure_var() {
  local key="$1"
  local value="$2"
  if ! rg -n "^export ${key}=" "$ENVRC_PATH" >/dev/null 2>&1; then
    printf 'export %s="%s"\n' "$key" "$value" >> "$ENVRC_PATH"
  fi
}

ensure_var "CODEX_APP_SERVER_URL" "ws://127.0.0.1:4500"
ensure_var "CODEX_CWD" "$REPO_ROOT"
ensure_var "CODEX_MODEL" "gpt-5.5"
ensure_var "CODEX_MODEL_REASONING_EFFORT" "high"
ensure_var "CODEX_MANAGER_THREAD_ID" ""

echo "install complete"
