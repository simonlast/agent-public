---
name: reminders
description: Manage Apple Reminders via a local Swift CLI and run a watcher service that emits XML events to the manager thread.
---

# Apple Reminders

## Goal
Provide robust local control of Apple Reminders with:
- CRUD operations
- due-date scheduling
- recurrence rules
- paginated listing
- long-lived watcher service that forwards XML events to the manager thread

## Runtime
- Primary binary: `bin/reminders`
- Language: Swift (EventKit)
- Host: always-on Mac mini

## Required CLIs
- `reminders lists --limit N --cursor TOKEN`
- `reminders list --list LIST_ID_OR_NAME --limit N --cursor TOKEN --include-completed true|false`
- `reminders create [--list LIST_ID_OR_NAME] --title TEXT [--notes TEXT] [--due ISO8601] [--rrule RRULE]`
- `reminders update --id REMINDER_ID [--title TEXT] [--notes TEXT|--clear-notes] [--due ISO8601|--clear-due] [--rrule RRULE|--clear-rrule] [--completed true|false]`
- `reminders delete --id REMINDER_ID`
- `reminders watch [--list LIST_ID_OR_NAME] --poll-sec 10 --state-file PATH --forward true|false`

## Default List (Single Path)
- Package settings in `package.json` are source of truth:
  - `config.defaultList = Agent`
  - `config.watchList = Agent`
- `npm run reminders` injects env defaults so `create` uses `Agent` when `--list` is omitted.
- `npm run start` runs watcher scoped to `Agent` only.
- `npm run healthcheck` validates access to `Agent`.

## Event XML
Watcher must forward these tags:
- `<reminder_event type="created|updated|completed|deleted" reminder_id="..." list_id="..." list_name="..." title="..." due_at="..." completed="..." updated_at="..." />`
- `<reminder_due reminder_id="..." list_id="..." list_name="..." title="..." due_at="..." overdue_by_sec="..." />`
- Optional notes payload: `<reminder_notes>...</reminder_notes>`

## Service Integration
- Service id: `agent-reminders`
- Managed by shared watchdog wrapper
- Logs to `skills/services/logs/services/agent-reminders.log`
- Start manually from iTerm via `./skills/services/start-services.sh` (`node skills/services/scripts/svc.mjs up-all`)

## Notes
- First execution requires granting Reminders permission to the binary/terminal session.
- Dates are input/output in ISO-8601.
- Recurrence uses RRULE format (RFC 5545 subset supported by EventKit).
- Keep `state/watch-state.json` persistent across restarts; it prevents historical due-event replay storms.

## Reminder Quality Requirement
- Every reminder created or updated must be self-contained and understandable later without chat history.
- Use a specific title (what action, for whom, and timing/context when helpful).
- Notes must include enough context to execute correctly:
  - requested outcome,
  - source/request context (who asked + when),
  - exact completion criteria (what to send/do),
  - escalation condition if blocked.

## Trigger Semantics
- A reminder is a trigger, not an implementation.
- Recurring reminders are valid for manual routines.
- If a workflow is defined as manual-only, keep execution manual and do not add automation code/scripts for it.
