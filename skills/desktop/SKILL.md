---
name: desktop
description: Use Peekaboo for desktop screenshots and UI automation on macOS.
---

# Desktop (Peekaboo)

## Rule
This skill is documentation-only.
- Only this `SKILL.md` file exists.
- No local wrapper code.

## Goal
Use Peekaboo directly for desktop interaction (screenshots, clicks, typing, key actions).

## Screenshot Artifacts
- Do not save screenshots in the repo tree unless explicitly required as a deliverable.
- Default capture path is a temp directory, e.g. `/tmp/ricky-desktop/`.
- After extracting needed facts, delete temporary screenshots.
- If a screenshot must be retained, explicitly confirm and place it in a skill-local path intentionally.

## Install
```bash
brew install steipete/tap/peekaboo
```

## Basic Verification
```bash
peekaboo --help
peekaboo --version
```

## Usage Pattern
1. Capture/inspect desktop state via Peekaboo.
2. Execute direct actions (click/type/key/scroll) via Peekaboo.
3. Keep outputs concise and prefer JSON/brief output modes when available.

## macOS Permissions
Grant required permissions to terminal/agent context as prompted:
- Accessibility
- Screen Recording

## Notes
- Use Peekaboo as the single backend for desktop automation.
- Do not add fallback backends in this skill.
- If Peekaboo state is flaky, verify with deterministic window targeting before concluding UI state.
