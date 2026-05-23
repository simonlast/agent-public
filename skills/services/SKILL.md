---
name: services
description: Manage long-lived local services discovered from per-skill package.json metadata.
---

# Services

## Goal
Run and supervise long-lived services discovered from `skills/*/package.json`.

## Core Paths
- CLI: `skills/services/scripts/svc.mjs`
- Watchdog: `skills/services/scripts/service-watchdog.sh`
- Logs: `skills/services/logs/services/`
- Manual start command: `skills/services/start-services.sh`

## Commands
```bash
node skills/services/scripts/svc.mjs list
node skills/services/scripts/svc.mjs up-all
node skills/services/scripts/svc.mjs status
node skills/services/scripts/svc.mjs restart <service>
node skills/services/scripts/svc.mjs logs <service> 200
./skills/services/start-services.sh
```

## Rules
- Services are defined in each skill's `package.json` under `service`.
- Health checks are opt-in via `scripts.healthcheck` for integration-backed skills.
- Crash alerts are handled by the shared watchdog layer.
- Watchdog Telegram alerts use a shared sender with fallback + disk queue, so outages do not block restarts and missed alerts are retried later.
- Services are started manually from an interactive shell session when needed.
