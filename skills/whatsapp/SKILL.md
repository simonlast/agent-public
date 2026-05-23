---
name: whatsapp
description: Access personal WhatsApp via `wacli` (WhatsApp Web bridge) for sync, search, and send.
---

# WhatsApp (Personal via wacli)

## Goal
Use your personal WhatsApp account from this Mac through `wacli` (QR-paired WhatsApp Web session).

## Install
```bash
brew install steipete/tap/wacli
```

## Auth + Sync (Required First Time)
```bash
# shows QR; scan from WhatsApp mobile app (Linked Devices)
wacli auth

# after auth, keep local DB updated (non-interactive)
wacli sync --follow
```

## Useful Commands
```bash
wacli doctor --json
wacli chats list --json --limit 100
wacli messages search "keyword" --json
wacli send text --to +15550100000 --message "hello"
```

## Notes
- This is not the official personal WhatsApp API; it is a WhatsApp Web bridge.
- `wacli sync --follow` requires prior auth and should run on this always-on Mac if continuous updates are needed.
- Default store path: `~/.wacli`.
