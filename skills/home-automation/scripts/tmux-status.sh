#!/usr/bin/env bash
set -euo pipefail

SESSION_NAME="agent-home-automation"

if ! command -v tmux >/dev/null 2>&1; then
  echo "tmux is not installed"
  exit 1
fi

if tmux has-session -t "$SESSION_NAME" 2>/dev/null; then
  echo "$SESSION_NAME: running"
  tmux capture-pane -pt "$SESSION_NAME" | tail -n 20
else
  echo "$SESSION_NAME: not running"
  exit 1
fi
