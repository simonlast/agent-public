---
name: imessage
description: Read, send, and stream iMessages/SMS from the logged-in macOS Messages app using `imsg`.
---

# iMessage

## Goal
Use the already logged-in Messages app on the Mac mini via upstream `steipete/imsg` CLI.

## What This Skill Can Do
- List chats.
- Read chat history with limits/filters.
- Watch live incoming messages.
- Send text/files to iMessage or SMS recipients.

## Important macOS Permissions
On first send, macOS will likely show an Automation prompt to allow Terminal/Node to control `Messages`.
Click `OK` or send commands will fail.

If commands still fail, check:
- `System Settings` -> `Privacy & Security` -> `Automation` (allow Terminal/iTerm/Node -> Messages)

For history/watch reads, macOS also requires:
- `System Settings` -> `Privacy & Security` -> `Full Disk Access` for your terminal app (`Terminal`, `iTerm`, or whatever runs `npm`)

## Commands
```bash
cd <repo-root>/skills/imessage
npm run install:local

# list chats
npm run imsg -- chats --limit 20 --json

# read history for one chat
npm run imsg -- history --chat-id <CHAT_ID> --limit 50 --json

# stream new messages
npm run imsg -- watch --chat-id <CHAT_ID> --json

# send text
npm run imsg -- send --to "+15551234567" --text "hello" --service auto

# send file attachment
npm run imsg -- send --to "+15551234567" --text "photo" --file /abs/path/image.jpg --service imessage
```

## Notes
- This skill is local-only and relies on upstream `imsg` (https://github.com/steipete/imsg).
- `imsg` reads Messages DB in read-only mode and uses AppleScript only for send.
- Keep message sends human-confirmed for high-impact actions.
