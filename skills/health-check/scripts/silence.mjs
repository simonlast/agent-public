#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const skillDir = resolve(__dirname, "..");
const stateDir = resolve(skillDir, "state");
const silencesPath = resolve(stateDir, "alert-silences.json");

const usage = () => {
  console.error(
    "usage: node scripts/silence.mjs skill <name> [--hours N | --until ISO8601] [--reason TEXT] [--clear]"
  );
  process.exit(1);
};

const args = process.argv.slice(2);
if (args[0] !== "skill" || !args[1]) usage();

const scope = args[0];
const name = args[1];
let hours = null;
let until = null;
let reason = null;
let clear = false;

for (let i = 2; i < args.length; i += 1) {
  const arg = args[i];
  if (arg === "--hours") {
    hours = Number(args[++i]);
  } else if (arg === "--until") {
    until = args[++i];
  } else if (arg === "--reason") {
    reason = args[++i];
  } else if (arg === "--clear") {
    clear = true;
  } else {
    usage();
  }
}

const load = () => {
  try {
    return JSON.parse(readFileSync(silencesPath, "utf8"));
  } catch {
    return { skillFailures: {} };
  }
};

if (scope !== "skill") usage();

const data = load();
data.skillFailures ||= {};

if (clear) {
  delete data.skillFailures[name];
} else {
  let untilIso = until;
  if (!untilIso) {
    const hourCount = Number.isFinite(hours) && hours > 0 ? hours : 12;
    untilIso = new Date(Date.now() + hourCount * 60 * 60 * 1000).toISOString();
  }
  if (Number.isNaN(Date.parse(untilIso))) {
    console.error("invalid --until value");
    process.exit(1);
  }
  data.skillFailures[name] = {
    until: untilIso,
    reason: reason ?? null,
    updatedAt: new Date().toISOString()
  };
}

mkdirSync(stateDir, { recursive: true });
writeFileSync(silencesPath, JSON.stringify(data, null, 2));
console.log(clear ? `cleared skill silence ${name}` : `silenced skill ${name} until ${data.skillFailures[name].until}`);
