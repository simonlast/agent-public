#!/usr/bin/env bash
set -euo pipefail

: "${TELEGRAM_BOT_TOKEN:?missing TELEGRAM_BOT_TOKEN}"
: "${TELEGRAM_CHAT_ID:?missing TELEGRAM_CHAT_ID}"

api_url="https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getMe"
resp="$(curl -fsS "$api_url")"
[[ "$resp" == *'"ok":true'* ]] || { echo "telegram getMe failed" >&2; exit 1; }

echo "telegram healthcheck ok"
