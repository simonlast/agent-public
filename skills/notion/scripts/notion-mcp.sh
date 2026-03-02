#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILL_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
CONFIG_PATH="${NOTION_MCP_CONFIG_PATH:-${SKILL_DIR}/mcp_servers.json}"

if ! command -v mcp-cli >/dev/null 2>&1; then
  echo "mcp-cli is not installed. Install it first:"
  echo "curl -fsSL https://raw.githubusercontent.com/philschmid/mcp-cli/main/install.sh | bash"
  echo "Docs: https://www.philschmid.de/mcp-cli"
  exit 1
fi

if [[ ! -f "${CONFIG_PATH}" ]]; then
  echo "Missing MCP config: ${CONFIG_PATH}"
  exit 1
fi

exec mcp-cli -c "${CONFIG_PATH}" "$@"
