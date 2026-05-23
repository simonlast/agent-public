---
name: stocks
description: Track stock price threshold alerts and notify via Telegram + manager alerts.
---

# Stocks

## Goal
Create and run stock price threshold alerts so the agent and the user are notified when a symbol crosses a target price.

## Backend
- Default provider: Twelve Data
- API key env var: `TWELVEDATA_API_KEY`
- For smoke tests only, the scripts fall back to Twelve Data's public `demo` key.

## State
- Alert definitions: `skills/stocks/state/alerts.json`
- No secrets are stored in state.

## Commands
```bash
cd <repo-root>/skills/stocks
npm run list
npm run add -- AAPL above 260
npm run remove -- alert-1
npm run clear
npm run check
npm run check:dry
npm run start
```

## Behavior
- Alerts are threshold-based and currently support `above`.
- On a crossing event, the skill sends:
  - Telegram alert text
  - manager XML alert
- The service only alerts on a fresh crossing into the triggered state; it does not spam continuously while already above the threshold.

## Notes
- This is a prototype polling service, not a low-latency trading system.
- Twelve Data is a practical prototype provider because the quote API is easy to poll and demo-friendly.
- For a higher-end production path, use a better market data provider such as Polygon and switch the provider adapter.
