---
name: home-automation
description: Control home devices through a single Home Assistant hub (Nest + Hue), with a practical CLI for read/write actions.
---

# Home Automation

## Goal
Use one local control plane on the always-on Mac mini (Home Assistant), then control:
- Nest thermostat/camera devices via Home Assistant Nest integration
- Hue lights/scenes via Home Assistant Hue integration

## Required Env Vars
- `HA_BASE_URL` (example: `http://127.0.0.1:8123`)
- `HA_TOKEN` (Home Assistant long-lived access token)

## Install
```bash
cd $REPO_ROOT/skills/home-automation
npm run install:local
```

## Long-Lived Runtime
This skill includes a persistent tmux runtime (`agent-home-automation`) that runs Home Assistant Core continuously on the always-on Mac mini.

```bash
cd $REPO_ROOT/skills/home-automation

# start or restart runtime
npm run tmux:start

# inspect runtime + recent logs
npm run tmux:status

# stop runtime
npm run tmux:stop
```

`./skills/services/start-services.sh` is configured to keep this runtime session up automatically.

## Commands
```bash
cd $REPO_ROOT/skills/home-automation

# list entities (optional domain filter)
npm run homectl -- entities
npm run homectl -- entities --domain climate

# inspect one entity state
npm run homectl -- get climate.downstairs

# generic service call
npm run homectl -- call climate set_temperature --data '{"entity_id":"climate.downstairs","temperature":70}'

# thermostat helper
npm run homectl -- climate-set --entity climate.downstairs --temperature 70

# light helper (on/off + optional brightness 0-255)
npm run homectl -- light-set --entity light.living_room --on --brightness 120
npm run homectl -- light-set --entity light.living_room --off

# scene helper
npm run homectl -- scene --entity scene.relax

# camera snapshot helper
npm run homectl -- camera-snapshot --entity camera.front_door --path $REPO_ROOT/skills/telegram/downloads/front-door.jpg
```

`climate-set` is unit-safe: if Home Assistant expects Celsius and you pass a Fahrenheit value (for example `72`), it auto-converts before sending.

## Recommended Setup Sequence
1. Stand up Home Assistant on the always-on Mac mini.
2. Add Hue integration in Home Assistant first (quick local validation).
3. Add Nest integration in Home Assistant via Device Access OAuth.
4. Verify entity inventory with `homectl entities`.
5. Apply safety policy:
   - camera actions require explicit confirmation
   - thermostat actions constrained to a safe range
   - all control actions logged

## If Thermostat Writes Fail
- Symptom: `climate.set_temperature` returns `500` with `Accepted range is 10 to 32`.
- Cause: Home Assistant is in Celsius and the request used Fahrenheit (for example `72`).
- Default fix: use `npm run homectl -- climate-set --entity <climate.id> --temperature 72` and let it auto-convert.
- If writes still do not apply: restart the runtime (`npm run tmux:stop && npm run tmux:start`) and retry.
- If Nest throws a `TypeError` in `homeassistant/components/nest/climate.py`, re-run installer to reapply patches: `npm run install:local`.

## Notes
- This skill uses only Home Assistant APIs; vendor-specific auth is handled inside Home Assistant integrations.
- Keep `HA_TOKEN` in local env only; never commit.
- Runtime defaults:
  - Home Assistant config directory: `skills/home-automation/.ha-config`
  - Home Assistant URL (local): `http://127.0.0.1:8123`
  - Override config path with `HOME_AUTOMATION_CONFIG_DIR` in `.envrc`.
