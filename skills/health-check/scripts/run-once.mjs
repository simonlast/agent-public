#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const skillDir = resolve(__dirname, "..");
const repoRoot = resolve(skillDir, "../..");
const skillsRoot = resolve(repoRoot, "skills");

const HEALTH_TIMEOUT_MS = 30_000;

const loadSkillDirs = async () => {
  const entries = await readdir(skillsRoot, { withFileTypes: true });
  return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
};

const runHealthcheck = async (name) => {
  const dir = resolve(skillsRoot, name);
  const pkgPath = resolve(dir, "package.json");

  let pkg;
  try {
    pkg = JSON.parse(await readFile(pkgPath, "utf8"));
  } catch {
    return null;
  }

  const hasHealthcheck = !!pkg?.scripts?.healthcheck;
  if (!hasHealthcheck) {
    return null;
  }

  const result = spawnSync("npm", ["run", "--silent", "healthcheck"], {
    cwd: dir,
    encoding: "utf8",
    timeout: HEALTH_TIMEOUT_MS,
    env: process.env
  });

  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
  if (result.error) {
    return {
      skill: name,
      ok: false,
      output: `${output}\n${result.error.message}`.trim(),
      code: result.status ?? 1
    };
  }

  return {
    skill: name,
    ok: result.status === 0,
    output,
    code: result.status ?? 1
  };
};

const main = async () => {
  const skills = await loadSkillDirs();
  const results = [];

  for (const skill of skills) {
    const result = await runHealthcheck(skill);
    if (result) results.push(result);
  }

  const failures = results.filter((r) => !r.ok);
  if (failures.length > 0) {
    for (const failure of failures) {
      console.error(`[FAIL] ${failure.skill}: ${failure.output || `exit ${failure.code}`}`);
    }
    process.exit(1);
  }

  console.log(`healthcheck ok (${results.length} skills)`);
};

await main();
