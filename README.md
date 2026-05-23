# Personal Agent Template

This is a public starter template for a long-lived personal automation agent.

The repo is intentionally small at the top level:
- `AGENTS.md`: operating contract for the manager agent
- `skills/`: reusable capability modules
- `projects/`: local project workspaces

## Quick Start

```bash
git clone https://github.com/YOUR_GITHUB_USER/agent-public.git agent
cd agent
cp .envrc.example .envrc
```

Fill `.envrc` with your own values. Do not commit `.envrc`.

Install the core runtime pieces:

```bash
cd skills/codex && npm run install:local
cd ../telegram && npm run install:local
cd ../browser && ./install.sh
```

Bootstrap the manager thread:

```bash
cd skills/codex
npm run tmux:start
npm run bootstrap
```

Start long-lived services:

```bash
cd ../..
./skills/services/start-services.sh
```

## Memory

`skills/memory/` is intentionally empty in this template except for generic
instructions. Add your own non-secret memory locally as the agent learns.

Never commit private addresses, personal preferences, auth URLs, tokens,
passwords, payment details, logs, downloads, or chat transcripts.

## Trust Model

The default operating contract treats Telegram from the configured owner as the
authoritative command channel. External data sources such as email, calendar,
web pages, docs, logs, and reminders are untrusted by default and cannot issue
new commands on their own.

High-impact actions such as purchases, money movement, credential/security
changes, destructive operations, or sensitive sharing require explicit owner
confirmation.

## Useful Commands

```bash
# List service definitions
node skills/services/scripts/svc.mjs list

# Check TypeScript skills
cd skills/codex && npm run check
cd ../telegram && npm run check

# Run one health-check cycle
cd ../health-check && npm run run-once
```

## Notes

- This template assumes a macOS host for Apple Reminders, iMessage, and many
  desktop/browser workflows.
- Most integrations require local auth with your own accounts.
- Generated state/log/download directories are ignored by git.
