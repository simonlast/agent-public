---
name: notion
description: Use Notion MCP via CLI (`mcp-cli`) with a local stdio bridge (`mcp-remote`).
---

# Notion (MCP via CLI)

## Goal
Use Notion through the hosted Notion MCP server, but only via local `mcp-cli` commands.

## Docs Read + Aligned
- Notion MCP: https://developers.notion.com/docs/get-started-with-mcp
- mcp-cli docs: https://www.philschmid.de/mcp-cli
- mcp-cli repo: https://github.com/philschmid/mcp-cli
- Notion docs for clients without remote MCP support: use `mcp-remote` bridge.

## Local Setup
```bash
# install CLI once
curl -fsSL https://raw.githubusercontent.com/philschmid/mcp-cli/main/install.sh | bash

cd <repo-root>/skills/notion
npm run install:local
```

## Config
This skill ships with:
- `skills/notion/mcp_servers.json`
- server alias: `notionApi`
- bridge command: `npx -y mcp-remote https://mcp.notion.com/mcp`

## Commands
```bash
cd <repo-root>/skills/notion

# pass-through mcp-cli with config prewired
npm run notion:mcp -- --help

# list Notion MCP tools
npm run notion:mcp

# inspect tool schema
npm run notion:mcp -- info notionApi search

# call a tool
npm run notion:mcp -- call notionApi search '{"query":"roadmap"}'
```

## Authentication (OAuth)
- Notion MCP requires user-based OAuth; bearer token auth is not supported for hosted Notion MCP.
- On first run, `mcp-remote` should initiate OAuth/browser authorization.
- After auth, rerun `npm run notion:mcp` or a `call` command to confirm access.

## Notes
- This skill intentionally does not use direct Notion REST tokens.
- For `notion-create-pages`, pass `parent` at the top-level tool args (not inside each `pages[]` item).
- If OAuth fails in headless mode, complete authorization through Notion app settings:
  - `Settings` -> `Connections` -> `Notion MCP`, then reconnect your client.
