#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="$ROOT_DIR/bin/reminders"
STATE_FILE="$ROOT_DIR/state/smoke-watch-state.json"

if [[ ! -x "$BIN" ]]; then
  echo "binary missing; run npm run build"
  exit 1
fi

LIST_ID="$($BIN lists --limit 1 --cursor "" | jq -r '.items[0].list_id')"
if [[ -z "$LIST_ID" || "$LIST_ID" == "null" ]]; then
  echo "no reminder lists found"
  exit 1
fi

STAMP="$(date +%s)"
TITLE="AGENT_REMINDERS_SMOKE_TEST_${STAMP}"
UPDATED_TITLE="${TITLE}_UPDATED"

CREATE_JSON="$($BIN create --list "$LIST_ID" --title "$TITLE" --notes "smoke create" --due "" --rrule "")"
RID="$(printf '%s' "$CREATE_JSON" | jq -r '.reminder_id')"
if [[ -z "$RID" || "$RID" == "null" ]]; then
  echo "create failed"
  exit 1
fi

echo "created $RID"

DUE_AT="$(date -u -v-1M +%Y-%m-%dT%H:%M:%SZ)"
$BIN update --id "$RID" --title "$UPDATED_TITLE" --notes "smoke update" --clear-notes false --due "$DUE_AT" --clear-due false --rrule "FREQ=DAILY;INTERVAL=1" --clear-rrule false --completed "" >/dev/null
echo "updated $RID"

set +e
"$BIN" watch --poll-sec 10 --state-file "$STATE_FILE" --forward false >/tmp/reminders-smoke-watch.log 2>&1 &
WATCH_PID=$!
sleep 15
kill "$WATCH_PID" >/dev/null 2>&1 || true
wait "$WATCH_PID"
WATCH_EXIT=$?
set -e
if [[ "$WATCH_EXIT" -ne 0 && "$WATCH_EXIT" -ne 143 ]]; then
  echo "watch command failed"
  cat /tmp/reminders-smoke-watch.log
  exit 1
fi

echo "watch loop executed"

$BIN update --id "$RID" --title "$UPDATED_TITLE" --notes "smoke complete" --clear-notes false --due "" --clear-due false --rrule "" --clear-rrule false --completed true >/dev/null
echo "completed $RID"

$BIN delete --id "$RID" >/dev/null
echo "deleted $RID"

echo "smoke ok"
