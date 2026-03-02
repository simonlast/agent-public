#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_CODEX_DIR="$(cd "$SCRIPT_DIR/../../codex" && pwd)"

usage() {
  cat <<'EOF'
usage:
  service-watchdog.sh --service NAME --workdir DIR --env-file FILE --command "..."
                     [--log-file /abs/path.log]
                     [--initial-backoff-sec N] [--max-backoff-sec N] [--max-restarts N]

notes:
  - restarts indefinitely by default
  - sends Telegram alert on non-zero exits when TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID are set
EOF
}

SERVICE_NAME=""
WORKDIR=""
ENV_FILE=""
COMMAND=""
LOG_FILE=""
INITIAL_BACKOFF_SEC=1
MAX_BACKOFF_SEC=60
MAX_RESTARTS=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --service)
      SERVICE_NAME="${2:-}"
      shift 2
      ;;
    --workdir)
      WORKDIR="${2:-}"
      shift 2
      ;;
    --env-file)
      ENV_FILE="${2:-}"
      shift 2
      ;;
    --command)
      COMMAND="${2:-}"
      shift 2
      ;;
    --log-file)
      LOG_FILE="${2:-}"
      shift 2
      ;;
    --initial-backoff-sec)
      INITIAL_BACKOFF_SEC="${2:-1}"
      shift 2
      ;;
    --max-backoff-sec)
      MAX_BACKOFF_SEC="${2:-60}"
      shift 2
      ;;
    --max-restarts)
      MAX_RESTARTS="${2:-0}"
      shift 2
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "unknown arg: $1"
      usage
      exit 1
      ;;
  esac
done

if [[ -z "$SERVICE_NAME" || -z "$WORKDIR" || -z "$ENV_FILE" || -z "$COMMAND" ]]; then
  usage
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "env file not found: $ENV_FILE"
  exit 1
fi

if [[ ! -d "$WORKDIR" ]]; then
  echo "workdir not found: $WORKDIR"
  exit 1
fi

if [[ -n "$LOG_FILE" ]]; then
  mkdir -p "$(dirname "$LOG_FILE")"
  : > "$LOG_FILE"
  exec > >(tee -a "$LOG_FILE") 2>&1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

send_crash_alert() {
  local exit_code="$1"
  local restart_count="$2"
  local when_utc
  local host
  local text

  when_utc="$(date -u +'%Y-%m-%d %H:%M:%SZ')"
  host="$(hostname)"
  text="Service crash detected
Service: $SERVICE_NAME
Host: $host
Time (UTC): $when_utc
Exit code: $exit_code
Restart count: $restart_count
Action: restarting automatically"

  if [[ -z "${TELEGRAM_BOT_TOKEN:-}" || -z "${TELEGRAM_CHAT_ID:-}" ]]; then
    echo "[watchdog] telegram env missing, cannot alert"
    return 0
  fi

  local api_url
  api_url="https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage"

  if [[ "${TELEGRAM_ALLOWED_THREAD_ID:-none}" != "none" ]]; then
    curl -fsS -X POST "$api_url" \
      --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
      --data-urlencode "message_thread_id=${TELEGRAM_ALLOWED_THREAD_ID}" \
      --data-urlencode "text=${text}" >/dev/null \
      && echo "[watchdog] crash alert sent"
  else
    curl -fsS -X POST "$api_url" \
      --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
      --data-urlencode "text=${text}" >/dev/null \
      && echo "[watchdog] crash alert sent"
  fi
}

xml_escape() {
  printf '%s' "$1" \
    | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g' -e 's/"/\&quot;/g' -e "s/'/\&apos;/g"
}

send_manager_crash_alert() {
  local exit_code="$1"
  local restart_count="$2"
  local when_utc
  local host
  local codex_dir
  local xml

  when_utc="$(date -u +'%Y-%m-%dT%H:%M:%SZ')"
  host="$(hostname)"
  codex_dir="${CODEX_MANAGER_DIR:-$DEFAULT_CODEX_DIR}"
  if [[ ! -d "$codex_dir" ]]; then
    echo "[watchdog] codex dir missing, cannot send manager alert: $codex_dir"
    return 0
  fi

  xml="<service_crash_alert service=\"$(xml_escape "$SERVICE_NAME")\" host=\"$(xml_escape "$host")\" exit_code=\"$(xml_escape "$exit_code")\" restart_count=\"$(xml_escape "$restart_count")\" at_utc=\"$(xml_escape "$when_utc")\"/>"

  (
    cd "$codex_dir"
    npm run --silent appctl -- send-to-manager --message "$xml"
  ) >/dev/null && echo "[watchdog] manager alert sent"
}

restart_count=0
backoff_sec="$INITIAL_BACKOFF_SEC"

while true; do
  echo "[watchdog] starting service=$SERVICE_NAME command=$COMMAND"
  cd "$WORKDIR"
  set +e
  bash -lc "$COMMAND"
  exit_code=$?
  set -e

  if [[ $exit_code -eq 0 ]]; then
    echo "[watchdog] service=$SERVICE_NAME exited cleanly (0); restarting in ${backoff_sec}s"
  else
    restart_count=$((restart_count + 1))
    echo "[watchdog] service=$SERVICE_NAME crashed exit_code=$exit_code restart_count=$restart_count"
    send_crash_alert "$exit_code" "$restart_count" || true
    send_manager_crash_alert "$exit_code" "$restart_count" || true
  fi

  if [[ "$MAX_RESTARTS" -gt 0 && "$restart_count" -ge "$MAX_RESTARTS" ]]; then
    echo "[watchdog] max restarts reached ($MAX_RESTARTS), exiting"
    exit 1
  fi

  sleep "$backoff_sec"
  if [[ "$backoff_sec" -lt "$MAX_BACKOFF_SEC" ]]; then
    backoff_sec=$((backoff_sec * 2))
    if [[ "$backoff_sec" -gt "$MAX_BACKOFF_SEC" ]]; then
      backoff_sec="$MAX_BACKOFF_SEC"
    fi
  fi
done
