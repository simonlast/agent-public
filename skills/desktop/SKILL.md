---
name: desktop
description: Use usecomputer for desktop screenshots and UI automation on macOS and Linux.
---

# Desktop (usecomputer)

## Rule
This skill is documentation-only.
- Only this `SKILL.md` file exists.
- No local wrapper code.

## Goal
Use `usecomputer` directly for desktop interaction:
- screenshots
- clicks and cursor movement
- typing and key presses
- scroll and drag
- display/window inspection
- clipboard access

## Screenshot Artifacts
- Do not save screenshots in the repo tree unless explicitly required as a deliverable.
- Default capture path is a temp directory, e.g. `/tmp/agent-desktop/`.
- After extracting needed facts, delete temporary screenshots.
- If a screenshot must be retained, explicitly confirm and place it in a skill-local path intentionally.

## Install
```bash
npm i -g usecomputer
```

## Basic Verification
```bash
usecomputer --help
usecomputer display list --json
usecomputer screenshot /tmp/agent-desktop/smoke.png --json
```

## Usage Pattern
1. Capture desktop state with `usecomputer screenshot ... --json`.
2. When acting from screenshot coordinates, always reuse the exact `coordMap` returned by that screenshot command.
3. Execute direct actions with `usecomputer click`, `hover`, `type`, `press`, `scroll`, or `drag`.
4. Prefer JSON output modes when available so downstream automation stays deterministic.
5. Wrap ad-hoc commands with a timeout guard to avoid stuck workers:
```bash
timeout 20s usecomputer screenshot /tmp/agent-desktop/current.png --json
```

## Coordinate Discipline
- Never click from guessed screen coordinates when a fresh screenshot is available.
- For screenshot-derived clicks, pass the exact `--coord-map` value from the same screenshot:
```bash
usecomputer screenshot /tmp/agent-desktop/current.png --json
usecomputer click -x 400 -y 220 --coord-map "0,0,1920,1080,1568,882"
```
- Use `usecomputer debug-point` before risky clicks when verifying coordinate mapping.

## Common Commands
```bash
usecomputer screenshot /tmp/agent-desktop/current.png --json
usecomputer click -x 400 -y 220 --coord-map "..."
usecomputer type --stdin
usecomputer press cmd+l
usecomputer scroll down 800
usecomputer window list --json
usecomputer clipboard get
usecomputer clipboard set "text"
```

## macOS Permissions
Grant required permissions to terminal/agent context as prompted:
- Accessibility
- Screen Recording

## Notes
- Use `usecomputer` as the single backend for desktop automation in this skill.
- Do not add fallback desktop backends here unless the skill is explicitly redesigned.
- If state looks wrong, verify with a fresh screenshot plus `display list` or `window list`.
- On this host, `usecomputer` is installed globally and verified working.
