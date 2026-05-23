---
name: supabase
description: Use Supabase CLI for auth, project linking, database, and function workflows.
---

# Supabase

## Goal
Use Supabase CLI directly for account/project operations and local dev workflows.

## Install
```bash
cd <repo-root>/skills/supabase
./install.sh
```

## Auth
```bash
# TTY/browser login flow
supabase login

# Non-interactive alternative
supabase login --token "$SUPABASE_ACCESS_TOKEN"
```

## Basic Usage
```bash
# Confirm account access (empty table is valid if no projects yet)
supabase projects list

# Create or link a project for local repo work
supabase projects create <project-name> --org-id <org-id>
supabase link --project-ref <project-ref>

# Pull remote schema and run local stack
supabase db pull
supabase start

# Deploy edge functions
supabase functions deploy <function-name>
```

## Notes
- `supabase projects list` can succeed with zero projects; create one when needed.
- CLI login in non-TTY shells requires `--token` or `SUPABASE_ACCESS_TOKEN`.
- Confirm with the user before paid/destructive actions.
