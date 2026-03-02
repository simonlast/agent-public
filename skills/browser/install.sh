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

node - <<'NODE' "${CONFIG_PATH}"
const fs = require('fs');
const path = process.argv[2];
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
fs.writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
NODE

echo "install complete"
echo "configured ~/.agent-browser/config.json with:"
echo "  - headed: true"
echo "  - profile: ~/.agent-browser/profile"
echo "next: run 'agent-browser --help'"
