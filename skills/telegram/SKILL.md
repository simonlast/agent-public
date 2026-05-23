---
name: telegram
description: Run a minimal local Telegram integration for this repo: authenticate a bot, poll updates continuously, and send messages to a target chat/channel.
---

# Telegram

## Goal
Keep Telegram integration minimal and reliable, and forward inbound human messages into the singleton Codex thread.

## Required Env Vars
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID` (for default send target)
- `TELEGRAM_ALLOWED_CHAT_ID` (required; exact inbound chat match)
- `TELEGRAM_ALLOWED_USER_ID` (required; exact inbound sender match)
- `TELEGRAM_ALLOWED_THREAD_ID` (required; exact inbound topic thread match, or literal `none` for non-topic chats)
- `TELEGRAM_TYPING_STATUS_ENABLED` (optional; default `true`; emit Telegram `typing` while manager thread is active)
- `TELEGRAM_TYPING_INTERVAL_SEC` (optional; default `5`; `typing` refresh interval)
- `CODEX_BUSY_MAX_AGE_SEC` (optional; default `900`; stale active turns older than this are treated as idle)
- `TELEGRAM_DOWNLOADS_DIR` (where inbound non-voice files are saved; default `<repo-root>/skills/telegram/downloads`)
- `OPENAI_API_KEY` (for voice-note transcription)
- `OPENAI_TRANSCRIBE_MODEL` (default `gpt-4o-mini-transcribe`)
- `CODEX_MANAGER_THREAD_ID` (set by `skills/codex`; legacy fallback `CODEX_THREAD_ID`)
- `CODEX_APP_SERVER_URL` (default `ws://127.0.0.1:4500`)

## Inbound Trust Boundary
- Inbound forwarding accepts only messages that simultaneously match:
  - `TELEGRAM_ALLOWED_CHAT_ID`
  - `TELEGRAM_ALLOWED_USER_ID`
  - `TELEGRAM_ALLOWED_THREAD_ID` (or no thread when set to `none`)
- There are no trust fallbacks for inbound forwarding.
- Mismatched inbound updates are ignored and logged as rejected.

## Typing Status
- The Telegram service periodically checks manager-thread activity and sends `sendChatAction(typing)` while work is in progress.
- Busy detection uses `skills/codex` `appctl manager-busy` against `CODEX_MANAGER_THREAD_ID`.
- In topic chats, typing status is scoped to `TELEGRAM_ALLOWED_THREAD_ID`.

## Quick Auth Steps
1. Create bot with `@BotFather` (`/newbot`) and copy token.
2. Add bot to your test channel/group.
3. Send one message there.
4. Run the app and inspect logged updates to find the correct `chat.id`.
5. Set `TELEGRAM_CHAT_ID`.

## Commands
```bash
cd <repo-root>/skills/codex
npm run tmux:start

cd <repo-root>/skills/telegram
npm run install:local
npm run tmux:start
npm run send -- "hello from telegram skill"
npm run send -- "**Status**\n- all good\n[Google](https://google.com)"
npm run send -- --pre "COL1  COL2\na     b"
npm run send -- --file /tmp/message.md
cat /tmp/message.md | npm run send -- --stdin
npm run send:file -- /path/to/file.jpg --caption "**Attached**"
```

## Message Formatting
- Write normal Markdown in `npm run send`; the service converts it to Telegram HTML internally.
- Keep formatting concise: `**bold**`, `*italic*`, `- bullets`, `` `code` ``, and `[links](https://...)`.
- Real newlines are supported. Literal `\\n` is converted to newline in the CLI helper.
- For complex content (backticks, shell-sensitive text, multiline blocks), prefer:
  - `npm run send -- --file /path/to/message.md`, or
  - `... | npm run send -- --stdin`
- Optional: `--chat-id <id>` to override the default target.
- Optional: `--format markdown|html|plain` (default: `markdown`).
- For table-like output in Telegram, use `--pre` (sends a monospaced `<pre>` block). Telegram does not support native Markdown tables.

## File Attachments
- Send photos/documents directly to Telegram:
  - `npm run send:file -- /absolute/or/relative/path`
  - Optional: `--caption "text"` and `--chat-id <id>`

## Voice Notes
- Inbound Telegram voice notes are auto-transcribed with OpenAI and forwarded to Codex as:
  - `<telegram_voice_message>...transcript...</telegram_voice_message>`
- Controls:
  - `TELEGRAM_VOICE_FORWARD_TO_CODEX=true|false` (default `true`)

## File Uploads (Non-Voice)
- Inbound non-voice files are downloaded locally to `TELEGRAM_DOWNLOADS_DIR`.
- Forwarding format to manager thread:
  - `<telegram_file ... local_path="/absolute/path/to/file">/absolute/path/to/file</telegram_file>`
- If media includes a caption, it is forwarded with the same `telegram_file` event as `caption="..."` (not split into a separate text event).
- Supported file-bearing message types include document, photo, audio file, video, and animation.
