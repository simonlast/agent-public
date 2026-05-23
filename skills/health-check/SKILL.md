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
npm run silence -- skill home-automation --hours 12 --reason "temporary mute"
npm run silence -- skill home-automation --clear
```

## Behavior
- Integration-backed skills expose `scripts.healthcheck` in `package.json`.
- This service runs checks hourly.
- Before skill checks, it runs a generic resource monitor:
  - sample process CPU/memory usage
  - if any process is above threshold, resample after 30 seconds
  - send alerts only (Telegram + manager XML) for sustained offenders
- For recurring Spotlight spikes, health-check now auto-remediates the hot
  `spotlightknowledged` process with a cooldown (`HEALTHCHECK_SPOTLIGHT_REMEDIATION_COOLDOWN_SEC`, default 1800s).
- For stale agent-browser Chrome CPU spikes, health-check can kill the agent-browser process tree after repeated hot samples
  (`HEALTHCHECK_AGENT_BROWSER_HOT_MIN_COUNT`, default 2; `HEALTHCHECK_AGENT_BROWSER_REMEDIATION_COOLDOWN_SEC`, default 1800s).
- On any failure, it sends Telegram + manager XML alerts.
- Telegram alert path is best-effort and hardened:
  - tries local Telegram service first,
  - falls back to direct Bot API send if local Telegram service is unavailable,
  - queues unsent alerts to disk and retries on the next alert send attempt,
  - never blocks manager alert delivery.
- It alerts on failures only (no recovery alerts).
- Per-skill failure alerts can be temporarily silenced through `state/alert-silences.json` via `npm run silence`.
