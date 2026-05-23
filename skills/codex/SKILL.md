---
name: codex
description: Run and control the local Codex App Server with one manager thread and simple sub-agent commands.
---

# Codex

## Commands
```bash
cd <repo-root>/skills/codex
npm run install:local
npm run tmux:start
npm run appctl -- create-thread --message "Initial sub-agent task"
npm run appctl -- send --thread-id <THREAD_ID> --message "..."
npm run appctl -- interrupt --thread-id <THREAD_ID>
npm run appctl -- send-to-manager --message "..."
npm run appctl -- manager-busy
npm run appctl -- list-threads
npm run appctl -- list-loaded
npm run appctl -- watch --thread-id <THREAD_ID>
# recovery only: reset manager thread pointer
npm run appctl -- set-default --thread-id <THREAD_ID>
```

## Notes
- `create-thread`, `send`, and `interrupt` are for sub-agent threads.
- `send-to-manager` sends a message to the manager thread.
- `manager-busy` reports whether the manager thread currently has an active non-terminal turn.
- `set-default` is recovery-only. Use it only when manager thread mapping is broken.
- Default model comes from `CODEX_MODEL` and default reasoning effort comes from `CODEX_MODEL_REASONING_EFFORT`.
