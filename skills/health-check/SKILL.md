---
name: health-check
description: Hourly health checker for all skills; alerts Telegram + manager on failures.
---

# Health Check

## Goal
Run every skill health check once per hour and send failure alerts.

## Commands
```bash
cd skills/health-check
npm run run-once
npm run start
```

## Behavior
- Integration-backed skills expose `scripts.healthcheck` in `package.json`.
- This service runs checks hourly.
- On any failure, it sends Telegram + manager XML alerts.
- It alerts on failures only (no recovery alerts).
