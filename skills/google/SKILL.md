---
name: google
description: Use `gog` CLI directly for Gmail and Google Calendar checks across all calendars.
---

# Google

## Goal
Use `gog` directly (no wrappers) for fast mailbox and calendar checks.
Default flow: inbox status + tomorrow calendar scan across every calendar.

## Install
```bash
brew install steipete/tap/gogcli
```

## One-time Auth Setup
```bash
# 1) Store OAuth Desktop client credentials
gog auth credentials set ~/Downloads/client_secret_xxx.json

# 2) Authorize account with broad access
gog auth add you@example.com --services all --manual

# 3) Verify auth
gog auth list --check
```

## Inbox Checks
```bash
# Recent inbox threads
gog --account you@example.com --json gmail search "in:inbox" --max 20

# Unread inbox threads
gog --account you@example.com --json gmail search "in:inbox is:unread" --max 20
```

For each thread, summarize: sender, subject, timestamp, and snippet.

## Thread Detail
```bash
gog --account you@example.com --json gmail thread get THREAD_ID
```

Use when user asks for details/history on one conversation.

## Calendar Checks
```bash
# List calendars (to confirm shared + personal IDs)
gog --account you@example.com --json calendar calendars

# Tomorrow across all calendars
gog --account you@example.com --json calendar events --all --tomorrow --all-pages

# Tomorrow for one specific calendar ID
gog --account you@example.com --json calendar events CALENDAR_ID --tomorrow --all-pages
```

Report event title + start/end time and always confirm shared calendars were included.

## Notes
- Prefer `--json` output for stable parsing.
- Use full email in `--account` to pick the account explicitly.
- Keep responses concise and scannable.
