#!/usr/bin/env bash
set -euo pipefail

if ! command -v npm >/dev/null 2>&1; then
  echo "missing required command: npm"
  exit 1
fi

npm install -g agent-browser@latest
agent-browser install

CONFIG_DIR="${HOME}/.agent-browser"
CONFIG_PATH="${CONFIG_DIR}/config.json"
mkdir -p "${CONFIG_DIR}"

CHROME_STABLE_PATH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
EXECUTABLE_PATH=""
if [[ -x "${CHROME_STABLE_PATH}" ]]; then
  EXECUTABLE_PATH="${CHROME_STABLE_PATH}"
fi

node - <<'NODE' "${CONFIG_PATH}" "${EXECUTABLE_PATH}"
const fs = require('fs');
const path = process.argv[2];
const executablePath = process.argv[3];
let current = {};
if (fs.existsSync(path)) {
  try {
    current = JSON.parse(fs.readFileSync(path, 'utf8'));
  } catch {
    current = {};
  }
}
const next = {
  ...current,
  headed: true,
  profile: `${process.env.HOME}/.agent-browser/profile`,
};
if (executablePath) {
  next.executablePath = executablePath;
}
fs.writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
NODE

echo "install complete"
echo "configured ~/.agent-browser/config.json with:"
echo "  - headed: true"
echo "  - profile: ~/.agent-browser/profile"
if [[ -n "${EXECUTABLE_PATH}" ]]; then
  echo "  - executablePath: ${EXECUTABLE_PATH}"
else
  echo "  - executablePath: not set (Google Chrome.app not found; agent-browser fallback will be used)"
fi
echo "next: run 'agent-browser --help'"
