#!/usr/bin/env bash
set -euo pipefail

SKILL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="$SKILL_DIR/.venv/lib/python3.12/site-packages/homeassistant/components/nest/climate.py"

if [ ! -f "$TARGET" ]; then
  echo "nest patch skipped: $TARGET not found"
  exit 0
fi

if rg -q "self.target_temperature_high is not None and abs\\(high_temp - self.target_temperature_high\\) < 0.01" "$TARGET"; then
  echo "nest patch already applied"
  exit 0
fi

python3 - "$TARGET" <<'PY'
from pathlib import Path
import sys

target = Path(sys.argv[1])
text = target.read_text()
old = "if abs(high_temp - self.target_temperature_high) < 0.01:"
new = "if self.target_temperature_high is not None and abs(high_temp - self.target_temperature_high) < 0.01:"

if old not in text:
    raise SystemExit("nest patch failed: expected pattern not found")

target.write_text(text.replace(old, new, 1))
print("nest patch applied")
PY

