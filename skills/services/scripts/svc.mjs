#!/usr/bin/env node
import { readdir, readFile, access } from "node:fs/promises";
import { constants } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const serviceRoot = resolve(__dirname, "..");
const repoRoot = resolve(__dirname, "../../..");
const skillsRoot = resolve(repoRoot, "skills");
const watchdogPath = resolve(serviceRoot, "scripts/service-watchdog.sh");

const usage = `usage:
  node skills/services/scripts/svc.mjs list
  node skills/services/scripts/svc.mjs up <name>
  node skills/services/scripts/svc.mjs down <name>
  node skills/services/scripts/svc.mjs restart <name>
  node skills/services/scripts/svc.mjs status [name]
  node skills/services/scripts/svc.mjs logs <name> [lines]
  node skills/services/scripts/svc.mjs up-all
`;

const args = process.argv.slice(2);
const cmd = args[0];

const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

const shQuote = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;

const runTmux = (argv, opts = {}) => execFileSync("tmux", argv, { stdio: "pipe", encoding: "utf8", ...opts });

const hasSession = (session) => {
  try {
    runTmux(["has-session", "-t", session]);
    return true;
  } catch {
    return false;
  }
};

const resolvePathFromSkill = (skillDir, value, fallbackRelative) => {
  if (typeof value === "string" && value.length > 0) {
    if (value.startsWith("/")) return value;
    return resolve(skillDir, value);
  }
  return resolve(skillDir, fallbackRelative);
};

const loadServices = async () => {
  const entries = await readdir(skillsRoot, { withFileTypes: true });
  const services = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillName = entry.name;
    const skillDir = resolve(skillsRoot, skillName);
    const pkgPath = resolve(skillDir, "package.json");

    let raw;
    try {
      raw = await readFile(pkgPath, "utf8");
    } catch {
      continue;
    }

    let pkg;
    try {
      pkg = JSON.parse(raw);
    } catch {
      fail(`invalid JSON in ${pkgPath}`);
    }

    const cfg = pkg?.service;
    if (!cfg || cfg.enabled === false || typeof cfg.run !== "string" || !cfg.run.trim()) continue;

    const name = typeof cfg.name === "string" && cfg.name.trim() ? cfg.name.trim() : `agent-${skillName}`;
    const session = typeof cfg.session === "string" && cfg.session.trim() ? cfg.session.trim() : name;
    const workdir = resolvePathFromSkill(skillDir, cfg.workdir, ".");
    const env_file = cfg.envFile
      ? resolvePathFromSkill(skillDir, cfg.envFile, ".envrc")
      : resolve(repoRoot, ".envrc");
    const log_file = cfg.logFile
      ? resolvePathFromSkill(skillDir, cfg.logFile, "")
      : resolve(repoRoot, `skills/services/logs/services/${name}.log`);
    const startOrder = Number.isFinite(cfg.startOrder) ? Number(cfg.startOrder) : 1000;

    services.push({
      name,
      session,
      workdir,
      env_file,
      log_file,
      command: cfg.run,
      startOrder,
      skill: skillName,
    });
  }

  services.sort((a, b) => {
    if (a.startOrder !== b.startOrder) return a.startOrder - b.startOrder;
    return a.name.localeCompare(b.name);
  });

  return services;
};

const getService = (services, name) => {
  const svc = services.find((s) => s.name === name);
  if (!svc) fail(`service not found: ${name}`);
  return svc;
};

const ensurePrereqs = async () => {
  try {
    execFileSync("tmux", ["-V"], { stdio: "ignore" });
  } catch {
    fail("tmux is required");
  }
  await access(watchdogPath, constants.X_OK).catch(() => fail(`watchdog missing or not executable: ${watchdogPath}`));
};

const up = (svc) => {
  if (hasSession(svc.session)) {
    console.log(`${svc.name}: already running`);
    return;
  }
  const watchdogCmd = [
    shQuote(watchdogPath),
    "--service",
    shQuote(svc.name),
    "--workdir",
    shQuote(svc.workdir),
    "--env-file",
    shQuote(svc.env_file),
    "--log-file",
    shQuote(svc.log_file),
    "--command",
    shQuote(svc.command),
  ].join(" ");

  runTmux(["new-session", "-d", "-s", svc.session, watchdogCmd]);
  console.log(`${svc.name}: started`);
  console.log(`log file: ${svc.log_file}`);
};

const down = (svc) => {
  if (!hasSession(svc.session)) {
    console.log(`${svc.name}: not running`);
    return;
  }
  runTmux(["kill-session", "-t", svc.session]);
  console.log(`${svc.name}: stopped`);
};

const printStatus = (svc) => {
  console.log(`${svc.name}: ${hasSession(svc.session) ? "running" : "stopped"}`);
};

const printLogs = (svc, lines) => {
  const count = Number.isFinite(lines) && lines > 0 ? lines : 50;
  try {
    const output = execFileSync("tail", ["-n", String(count), svc.log_file], { encoding: "utf8" });
    process.stdout.write(output);
  } catch {
    fail(`failed to read log file: ${svc.log_file}`);
  }
};

if (!cmd || cmd === "-h" || cmd === "--help") {
  console.error(usage);
  process.exit(cmd ? 0 : 1);
}

await ensurePrereqs();
const services = await loadServices();

if (cmd === "list") {
  for (const svc of services) console.log(svc.name);
  process.exit(0);
}

if (cmd === "up-all") {
  for (const svc of services) up(svc);
  process.exit(0);
}

if (cmd === "status" && !args[1]) {
  for (const service of services) printStatus(service);
  process.exit(0);
}

const name = args[1];
if (!name) fail(`missing service name\n\n${usage}`);
const svc = getService(services, name);

if (cmd === "up") {
  up(svc);
  process.exit(0);
}
if (cmd === "down") {
  down(svc);
  process.exit(0);
}
if (cmd === "restart") {
  down(svc);
  up(svc);
  process.exit(0);
}
if (cmd === "status") {
  printStatus(svc);
  process.exit(0);
}
if (cmd === "logs") {
  const lines = Number.parseInt(args[2] ?? "50", 10);
  printLogs(svc, lines);
  process.exit(0);
}

fail(`unknown command: ${cmd}\n\n${usage}`);
