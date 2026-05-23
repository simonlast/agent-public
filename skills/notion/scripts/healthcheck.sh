#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

# Real MCP round-trip without any paid/write action.
# We intentionally call a non-existent tool and require the remote server
# to return a structured "Tool not found" response.
out="$(./scripts/notion-mcp.sh call-tool notionApi:__healthcheck_probe__ --args '{}' 2>&1 || true)"

if printf '%s' "$out" | grep -Eq "Tool .*not found"; then
  echo "notion mcp healthcheck ok"
  exit 0
fi

printf '%s\n' "$out" >&2
exit 1
