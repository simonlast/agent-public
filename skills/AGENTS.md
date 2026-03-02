# Skills

`skills/` contains reusable capability modules for Ricky.

Pattern:
- Each skill lives in its own directory under `skills/`.
- Each skill directory must include a concise `SKILL.md`.
- Skills should include a `package.json`; add `scripts.healthcheck` for integration-backed skills.
- Long-lived skills are declared via `service` in that same `package.json`.
- `SKILL.md` should define: goal, required setup, core commands/workflow, and key constraints.
- Keep skill docs short and single-path; avoid optional/fallback-heavy instructions.

Allowed contents per skill:
- `SKILL.md` (required)
- scripts/binaries/installers/docs/tests as needed for that skill
