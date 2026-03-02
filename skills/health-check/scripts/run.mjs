#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const skillDir = resolve(__dirname, "..");
const repoRoot = resolve(skillDir, "../..");
const codexDir = resolve(repoRoot, "skills/codex");
const stateDir = resolve(skillDir, "state");
const statePath = resolve(stateDir, "health-state.json");

const CHECK_INTERVAL_MS = 60 * 60 * 1000;
const ONCE = process.argv.includes("--once");

const xmlEscape = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

const loadState = () => {
  try {
    return JSON.parse(readFileSync(statePath, "utf8"));
  } catch {
    return { failing: {} };
  }
};

const saveState = (state) => {
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(statePath, JSON.stringify(state, null, 2));
};

const runHealthChecks = () => {
  const result = spawnSync("node", [resolve(skillDir, "scripts/run-once.mjs")], {
    cwd: skillDir,
    encoding: "utf8",
    env: process.env,
    timeout: 120_000
  });

  return {
    ok: result.status === 0,
    status: result.status ?? 1,
    stdout: (result.stdout ?? "").trim(),
    stderr: (result.stderr ?? "").trim()
  };
};

const sendTelegram = (text) => {
  const script = resolve(repoRoot, "skills/telegram/scripts/send.mjs");
  spawnSync("node", [script, text], {
    cwd: resolve(repoRoot, "skills/telegram"),
    stdio: "ignore",
    env: process.env
  });
};

const sendManager = (xml) => {
  spawnSync("npm", ["run", "--silent", "appctl", "--", "send-to-manager", "--message", xml], {
    cwd: codexDir,
    stdio: "ignore",
    env: process.env
  });
};

const parseFailures = (stderr) => {
  const failures = [];
  for (const line of stderr.split("\n")) {
    const m = line.match(/^\[FAIL\] ([^:]+):\s*(.*)$/);
    if (!m) continue;
    failures.push({ skill: m[1], reason: m[2] || "healthcheck failed" });
  }
  return failures;
};

const runCycle = () => {
  const nowIso = new Date().toISOString();
  console.log(`[health-check] cycle-start ${nowIso}`);
  const state = loadState();
  const result = runHealthChecks();

  if (result.ok) {
    state.failing = {};
    saveState(state);
    console.log(`[health-check] ok ${nowIso}`);
    return;
  }

  const failures = parseFailures(result.stderr);
  for (const failure of failures) {
    state.failing[failure.skill] = nowIso;

    const telegramText = [
      "Health check failure",
      `Skill: ${failure.skill}`,
      `Time (UTC): ${nowIso}`,
      `Reason: ${failure.reason}`,
      "Action: alerting hourly until resolved"
    ].join("\n");
    sendTelegram(telegramText);

    const xml = `<skill_healthcheck_alert skill="${xmlEscape(failure.skill)}" at_utc="${xmlEscape(nowIso)}" status="failed" reason="${xmlEscape(failure.reason)}"/>`;
    sendManager(xml);
  }

  saveState(state);

  console.error(`[health-check] failed ${nowIso}`);
  if (result.stderr) console.error(result.stderr);
};

const sleep = (ms) => new Promise((resolvePromise) => setTimeout(resolvePromise, ms));

const main = async () => {
  while (true) {
    runCycle();
    if (ONCE) break;
    await sleep(CHECK_INTERVAL_MS);
  }
};

await main();
