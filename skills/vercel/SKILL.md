---
name: vercel
description: Use Vercel CLI for project/account operations and deploys.
---

# Vercel

## Goal
Use the Vercel CLI directly for account checks, project management, and deployments.

## Install
```bash
cd <repo-root>/skills/vercel
./install.sh
```

## Auth
```bash
# Interactive browser login
vercel login user@example.com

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

## Required Workflow (No Cross-Project Mixups)
```bash
# 1) In the project directory you are deploying, verify local link target
cat .vercel/project.json

# 2) Verify that project exists and name matches this site
vercel project inspect <project-name>

# 3) If missing/wrong, create+link explicitly (one site directory -> one Vercel project)
vercel project add <project-name>
vercel link --project <project-name> --yes

# 4) Deploy production
npx vercel --prod --yes

# 5) If protection/public state is wrong, redeploy explicitly public
npx vercel --prod --public --yes

# 6) Verify URL actually resolves and serves expected content
curl -s -o /tmp/site.html -w "%{http_code}\n" https://<project-default-domain>.vercel.app
```

## Notes
- Keep account/scope explicit before deploys (`vercel whoami`, `vercel switch` if needed).
- Confirm with the user before any paid/destructive action.
- Never let two local project directories point to the same Vercel project.
- Keep a simple one-site-directory-to-one-Vercel-project mapping in `projects/`.
- Prefer each project's default `.vercel.app` domain; do not reshuffle another project's URL/alias.
