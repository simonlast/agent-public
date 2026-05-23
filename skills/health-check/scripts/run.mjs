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
const silencesPath = resolve(stateDir, "alert-silences.json");

const CHECK_INTERVAL_MS = 60 * 60 * 1000;
const ONCE = process.argv.includes("--once");
const HOT_CPU_THRESHOLD = Number(process.env.HEALTHCHECK_CPU_PCT_THRESHOLD ?? "80");
const HOT_MEM_THRESHOLD = Number(process.env.HEALTHCHECK_MEM_PCT_THRESHOLD ?? "15");
const HOT_SAMPLE_SEC = Number(process.env.HEALTHCHECK_HOT_SAMPLE_SEC ?? "30");
const SPOTLIGHT_REMEDIATION_COOLDOWN_SEC = Number(
  process.env.HEALTHCHECK_SPOTLIGHT_REMEDIATION_COOLDOWN_SEC ?? "1800"
);
const AGENT_BROWSER_REMEDIATION_COOLDOWN_SEC = Number(
  process.env.HEALTHCHECK_AGENT_BROWSER_REMEDIATION_COOLDOWN_SEC ?? "1800"
);
const AGENT_BROWSER_HOT_MIN_COUNT = Number(
  process.env.HEALTHCHECK_AGENT_BROWSER_HOT_MIN_COUNT ?? "2"
);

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
    return { failing: {}, remediations: {} };
  }
};

const loadSilences = () => {
  try {
    return JSON.parse(readFileSync(silencesPath, "utf8"));
  } catch {
    return { skillFailures: {} };
  }
};

const getSkillFailureSilence = (skill, nowMs) => {
  const silences = loadSilences();
  const entry = silences?.skillFailures?.[skill];
  if (!entry?.until) return null;
  const untilMs = Date.parse(entry.until);
  if (Number.isNaN(untilMs) || untilMs <= nowMs) return null;
  return entry;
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
  const script = resolve(repoRoot, "skills/services/scripts/telegram-alert.mjs");
  const out = spawnSync("node", [script, "--text", text], {
    cwd: resolve(repoRoot, "skills/services"),
    stdio: "ignore",
    env: process.env,
    timeout: 15_000
  });
  if (out.status !== 0) {
    console.error("[health-check] telegram alert helper failed");
  }
};

const sendManager = (xml) => {
  spawnSync("npm", ["run", "--silent", "appctl", "--", "send-to-manager", "--message", xml], {
    cwd: codexDir,
    stdio: "ignore",
    env: process.env
  });
};

const collectProcessSnapshot = () => {
  const ps = spawnSync("ps", ["-axo", "pid,ppid,%cpu,%mem,rss,command"], {
    cwd: repoRoot,
    encoding: "utf8",
    env: process.env
  });
  if (ps.status !== 0) return [];

  const out = [];
  const lines = (ps.stdout ?? "").split("\n").slice(1);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(/^(\d+)\s+(\d+)\s+([0-9.]+)\s+([0-9.]+)\s+(\d+)\s+(.+)$/);
    if (!m) continue;
    const pid = Number.parseInt(m[1], 10);
    const ppid = Number.parseInt(m[2], 10);
    const cpuPct = Number.parseFloat(m[3]) || 0;
    const memPct = Number.parseFloat(m[4]) || 0;
    const rssKb = Number.parseInt(m[5], 10) || 0;
    const command = m[6];
    if (!pid) continue;
    out.push({ pid, ppid, cpuPct, memPct, rssKb, command });
  }
  return out;
};

const findHotProcesses = (snapshot) =>
  snapshot.filter((p) => p.cpuPct >= HOT_CPU_THRESHOLD || p.memPct >= HOT_MEM_THRESHOLD);

const truncate = (value, maxLen) => {
  const text = String(value).replace(/\s+/g, " ").trim();
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 3))}...`;
};

const describeHotProcess = (process) =>
  `pid=${process.pid} cpu=${process.cpuPct.toFixed(1)}% mem=${process.memPct.toFixed(1)}% cmd=${truncate(
    process.command,
    140
  )}`;

const isAgentBrowserProcess = (process) =>
  process.command.includes(".agent-browser/profile") ||
  process.command.includes("agent-browser-darwin-arm64");

const remediateAgentBrowser = (nowIso, state, sustained, snapshot) => {
  const hotAgentBrowser = sustained.filter(isAgentBrowserProcess);
  if (hotAgentBrowser.length < AGENT_BROWSER_HOT_MIN_COUNT) return null;

  const nowMs = Date.now();
  const lastKillMs = state.remediations.agent_browser_last_kill_at
    ? Date.parse(state.remediations.agent_browser_last_kill_at)
    : Number.NaN;
  const cooldownMs = Math.max(0, AGENT_BROWSER_REMEDIATION_COOLDOWN_SEC) * 1000;
  const canRemediate = Number.isNaN(lastKillMs) || nowMs - lastKillMs >= cooldownMs;
  if (!canRemediate) {
    return `agent-browser auto-remediation cooldown active (${AGENT_BROWSER_REMEDIATION_COOLDOWN_SEC}s)`;
  }

  const pids = [
    ...new Set(
      snapshot
        .filter(isAgentBrowserProcess)
        .map((process) => process.pid)
        .filter((pid) => Number.isInteger(pid) && pid > 1)
    )
  ];
  if (pids.length === 0) return "agent-browser remediation found no matching pids";

  const killResult = spawnSync("kill", ["-9", ...pids.map(String)], {
    encoding: "utf8",
    env: process.env,
    timeout: 5_000
  });
  if (killResult.status === 0) {
    state.remediations.agent_browser_last_kill_at = nowIso;
    return `agent-browser stale Chrome tree killed pids=${pids.join(",")}`;
  }
  return `agent-browser stale Chrome tree kill failed pids=${pids.join(",")}`;
};

const monitorResourcePressure = async (nowIso, state) => {
  const first = collectProcessSnapshot();
  const firstHot = findHotProcesses(first);
  if (firstHot.length === 0) return [];

  await sleep(Math.max(1, HOT_SAMPLE_SEC) * 1000);
  const second = collectProcessSnapshot();
  const secondByPid = new Map(second.map((p) => [p.pid, p]));
  const sustained = [];
  for (const initial of firstHot) {
    const current = secondByPid.get(initial.pid);
    if (!current) continue;
    if (current.cpuPct >= HOT_CPU_THRESHOLD || current.memPct >= HOT_MEM_THRESHOLD) {
      sustained.push(current);
    }
  }

  if (sustained.length > 0) {
    if (!state.remediations || typeof state.remediations !== "object") {
      state.remediations = {};
    }

    const remediationNotes = [];
    const spotlight = sustained.find(
      (p) =>
        p.command.includes("CoreSpotlight.framework/spotlightknowledged") &&
        !p.command.includes("spotlightknowledged -x") &&
        !p.command.includes("spotlightknowledged -u")
    );
    if (spotlight) {
      const nowMs = Date.now();
      const lastKillMs = state.remediations.spotlight_last_kill_at
        ? Date.parse(state.remediations.spotlight_last_kill_at)
        : Number.NaN;
      const cooldownMs = Math.max(0, SPOTLIGHT_REMEDIATION_COOLDOWN_SEC) * 1000;
      const canRemediate = Number.isNaN(lastKillMs) || nowMs - lastKillMs >= cooldownMs;
      if (canRemediate) {
        const killResult = spawnSync("kill", [String(spotlight.pid)], {
          encoding: "utf8",
          env: process.env,
          timeout: 5_000
        });
        if (killResult.status === 0) {
          state.remediations.spotlight_last_kill_at = nowIso;
          remediationNotes.push(`spotlightknowledged pid=${spotlight.pid} restarted`);
        } else {
          remediationNotes.push(`spotlightknowledged pid=${spotlight.pid} restart failed`);
        }
      } else {
        remediationNotes.push(
          `spotlightknowledged auto-remediation cooldown active (${SPOTLIGHT_REMEDIATION_COOLDOWN_SEC}s)`
        );
      }
    }

    const agentBrowserRemediation = remediateAgentBrowser(nowIso, state, sustained, second);
    if (agentBrowserRemediation) remediationNotes.push(agentBrowserRemediation);

    const summary = sustained.slice(0, 5).map(describeHotProcess).join("; ");
    const remediationSummary = remediationNotes.join("; ");
    sendTelegram(
      [
        "Resource pressure alert",
        `Time (UTC): ${nowIso}`,
        `Sustained hot processes: ${sustained.length}`,
        `Thresholds: cpu>=${HOT_CPU_THRESHOLD}% or mem>=${HOT_MEM_THRESHOLD}%`,
        `Sample window: ${HOT_SAMPLE_SEC}s`,
        `Details: ${summary}`,
        remediationNotes.length > 0 ? `Remediation: ${remediationSummary}` : null
      ]
        .filter(Boolean)
        .join("\n")
    );
    const attrs = [
      `at_utc="${xmlEscape(nowIso)}"`,
      `hot_count="${sustained.length}"`,
      `cpu_threshold="${xmlEscape(HOT_CPU_THRESHOLD)}"`,
      `mem_threshold="${xmlEscape(HOT_MEM_THRESHOLD)}"`,
      `sample_sec="${xmlEscape(HOT_SAMPLE_SEC)}"`,
      `hot_processes="${xmlEscape(summary)}"`,
      remediationSummary ? `remediation="${xmlEscape(remediationSummary)}"` : null
    ].filter(Boolean);
    const xml = `<resource_pressure_alert ${attrs.join(" ")}/>`;
    sendManager(xml);
  }

  return sustained;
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

const runCycle = async () => {
  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  console.log(`[health-check] cycle-start ${nowIso}`);
  const state = loadState();
  const hot = await monitorResourcePressure(nowIso, state);
  if (hot.length > 0) {
    const details = hot.slice(0, 5).map(describeHotProcess).join("; ");
    console.log(
      `[health-check] sustained hot processes count=${hot.length} details=${details}`
    );
  }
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

    const silence = getSkillFailureSilence(failure.skill, nowMs);
    if (silence) {
      console.log(
        `[health-check] suppressed skill=${failure.skill} until=${silence.until} reason=${silence.reason ?? "none"}`
      );
      continue;
    }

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
    await runCycle();
    if (ONCE) break;
    await sleep(CHECK_INTERVAL_MS);
  }
};

await main();
