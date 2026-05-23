---
name: browser
description: Single-path browser automation via agent-browser with required headed mode and persistent profile.
---

# Browser

Use this skill when direct browser interaction is required.

## Setup
```bash
cd <repo-root>/skills/browser
./install.sh
```

Installer enforces required defaults in `~/.agent-browser/config.json`:
- `headed: true`
- `profile: ~/.agent-browser/profile`
- `executablePath: /Applications/Google Chrome.app/Contents/MacOS/Google Chrome` when Chrome stable is installed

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
- Default target browser should be the installed Chrome stable app. If Chrome stable is unavailable, agent-browser may fall back to its managed browser build.
- `agent-browser` is daemonized. The daemon persists between commands via `~/.agent-browser/default.sock` and `default.pid`.
- If `agent-browser open ...` fails with `Chrome exited before providing DevTools URL`, first check for a stale Chrome process still using `~/.agent-browser/profile`. That launch failure was reproduced on this host and cleared by killing the stale Chrome process and removing `Singleton*` lock files from the profile.
- `--auto-connect` is not a reliable fix for this host's configured profile. The upstream CLI docs say it discovers Chrome from the default user-data directory's `DevToolsActivePort` or common ports, so it may miss Chrome instances launched against the custom `~/.agent-browser/profile`.
- Recovery sequence for this host:
```bash
pkill -f "$HOME/.agent-browser/profile" || true
rm -f ~/.agent-browser/profile/SingletonLock ~/.agent-browser/profile/SingletonSocket ~/.agent-browser/profile/SingletonCookie
agent-browser close
agent-browser open https://example.com
```
