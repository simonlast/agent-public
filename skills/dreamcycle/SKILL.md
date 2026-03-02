---
name: dreamcycle
description: Manual nightly review protocol (no automation).
---

# DreamCycle

## Rule
DreamCycle is manual only.
- No scripts
- No daemon
- No automation code

## When to Run
Run at the 2:00 AM DreamCycle prompt (or manually when requested).

## Manual Procedure
1. Review recent `skills/activity-log/logs/YYYY-MM-DD.md` entries.
2. If you spot issues, truth-seek root cause and fix them before moving on.
3. Sweep `skills/memory/` and clean/reorganize only what is clearly stale.
4. Check Gmail inbox, all calendars, and iMessage for current-day signal.
5. Replace `skills/memory/coming_up_today.md` with a concise daily dossier.
6. Send one Telegram message:
- short "what’s up today"
- short summary of DreamCycle actions taken
7. Ensure git is clean, then commit/push any changes.

## Output Style
Keep DreamCycle outputs concise, scannable, and action-oriented.
