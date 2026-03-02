---
name: vercel
description: Use Vercel CLI for project/account operations and deploys.
---

# Vercel

## Goal
Use the Vercel CLI directly for account checks, project management, and deployments.

## Install
```bash
cd $REPO_ROOT/skills/vercel
./install.sh
```

## Auth
```bash
# Interactive browser login
vercel login <your-email>

# Verify active account
vercel whoami
```

## Basic Usage
```bash
# List projects in active scope
vercel project ls

# List teams/scopes
vercel teams ls

# Pull env + project settings into local .vercel
vercel pull --yes

# Deploy preview
vercel deploy

# Deploy production
vercel deploy --prod
```

## Notes
- Keep account/scope explicit before deploys (`vercel whoami`, `vercel switch` if needed).
- Confirm with the user before any paid/destructive action.
- After deploy, verify the alias URL resolves and do a quick headed smoke pass in browser.
