#!/usr/bin/env bash
set -euo pipefail

if ! command -v mcp-cli >/dev/null 2>&1; then
  echo "mcp-cli is not installed yet."
  echo "Install: curl -fsSL https://raw.githubusercontent.com/philschmid/mcp-cli/main/install.sh | bash"
  echo "Docs: https://www.philschmid.de/mcp-cli"
  exit 1
fi

echo "notion mcp skill ready"
echo "mcp-cli: $(command -v mcp-cli)"

if ! command -v npx >/dev/null 2>&1; then
  echo "npx is required (comes with Node.js/npm)."
  exit 1
fi
