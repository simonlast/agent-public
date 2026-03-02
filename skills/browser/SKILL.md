---
name: browser
description: Single-path browser automation via agent-browser with required headed mode and persistent profile.
---

# Browser

Use this skill when direct browser interaction is required.

## Setup
```bash
cd $REPO_ROOT/skills/browser
./install.sh
```

Installer enforces required defaults in `~/.agent-browser/config.json`:
- `headed: true`
- `profile: ~/.agent-browser/profile`

## Single Path Workflow
```bash
agent-browser close
agent-browser open https://example.com
agent-browser snapshot -i
agent-browser click @e1
agent-browser wait 1000
agent-browser get url
```

Notes:
- Prefer `@ref` clicks from `snapshot -i` over free-text clicks.
- After navigation-triggering actions, add a short `wait` before reads/screenshots.
- For slide/carousel QA, use `snapshot -i` then `click @e2` repeatedly (do not use `mouse click`, which is not a valid subcommand).
- Use explicit viewport checks for mobile QA: `agent-browser set viewport 390 844`.
