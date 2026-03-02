---
name: activity-log
description: Append operational actions to daily Pacific Time log files (one file per day).
---

# Activity Log

## Goal
Keep an append-only operational log with one file per Pacific Time day.

## Location
- Logs directory: `skills/activity-log/logs/`
- Daily file format: `YYYY-MM-DD.md`

## Required Command
```bash
skills/activity-log/bin/activity-log "your action"
```

## Rules
- Include only concrete actions (edits, commands, investigations, deployments).
- Do not log routine outbound Telegram messages.
- Timestamp format must be Pacific Time `YYYY-MM-DD HH:MM:SS PST/PDT`.
