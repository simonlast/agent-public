#!/usr/bin/env bash
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="$SKILL_DIR/.venv/lib/python3.12/site-packages/aiohue/discovery.py"
ENUM_TARGET="$SKILL_DIR/.venv/lib/python3.12/site-packages/aiohue/v2/models/zigbee_connectivity.py"

if [ ! -f "$TARGET" ]; then
  echo "aiohue patch skipped: $TARGET not found"
else
  if rg -q "websession.get\\(url, ssl=False, timeout=30\\)" "$TARGET"; then
    echo "aiohue patch already applied"
  else
    python3 - "$TARGET" <<'PY'
from pathlib import Path
import sys

target = Path(sys.argv[1])
text = target.read_text()
old = "async with websession.get(url, timeout=30) as res:"
new = "async with websession.get(url, ssl=False, timeout=30) as res:"

if old not in text:
    raise SystemExit("aiohue patch failed: expected pattern not found")

target.write_text(text.replace(old, new, 1))
print("aiohue patch applied")
PY
  fi
fi

if [ ! -f "$ENUM_TARGET" ]; then
  echo "aiohue enum patch skipped: $ENUM_TARGET not found"
else
  if rg -q 'PENDING_DISCOVERY = "pending_discovery"' "$ENUM_TARGET"; then
    echo "aiohue enum patch already applied"
  else
    python3 - "$ENUM_TARGET" <<'PY'
from pathlib import Path
import sys

target = Path(sys.argv[1])
text = target.read_text()
needle = '    UNIDIRECTIONAL_INCOMING = "unidirectional_incoming"\n'
insert = '    PENDING_DISCOVERY = "pending_discovery"\n'

if needle not in text:
    raise SystemExit("aiohue enum patch failed: expected enum pattern not found")

target.write_text(text.replace(needle, needle + insert, 1))
print("aiohue enum patch applied")
PY
  fi
fi
