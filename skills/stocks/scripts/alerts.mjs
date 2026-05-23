#!/usr/bin/env node
import { ensureStateShape, loadState, makeAlertId, nowIso, saveState } from "./lib.mjs";

const usage = `usage:
  node scripts/alerts.mjs list
  node scripts/alerts.mjs add <SYMBOL> above <PRICE> [--note TEXT]
  node scripts/alerts.mjs remove <ALERT_ID>
  node scripts/alerts.mjs clear
`;

const args = process.argv.slice(2);
const cmd = args[0];

if (!cmd) {
  console.error(usage);
  process.exit(1);
}

const readFlag = (name) => {
  const idx = args.indexOf(name);
  return idx === -1 ? null : args[idx + 1] ?? "";
};

const state = ensureStateShape(loadState());

if (cmd === "list") {
  console.log(JSON.stringify(state.alerts, null, 2));
  process.exit(0);
}

if (cmd === "add") {
  const symbol = (args[1] || "").toUpperCase();
  const direction = args[2];
  const threshold = Number.parseFloat(args[3] || "");
  const note = readFlag("--note");
  if (!symbol || direction !== "above" || !Number.isFinite(threshold)) {
    console.error(usage);
    process.exit(1);
  }
  const alert = {
    id: makeAlertId(state),
    symbol,
    direction,
    threshold,
    provider: "twelvedata",
    enabled: true,
    note: note || null,
    createdAt: nowIso()
  };
  state.alerts.push(alert);
  saveState(state);
  console.log(JSON.stringify(alert, null, 2));
  process.exit(0);
}

if (cmd === "remove") {
  const id = args[1];
  if (!id) {
    console.error(usage);
    process.exit(1);
  }
  state.alerts = state.alerts.filter((alert) => alert.id !== id);
  delete state.runtime[id];
  saveState(state);
  console.log(`removed ${id}`);
  process.exit(0);
}

if (cmd === "clear") {
  state.alerts = [];
  state.runtime = {};
  saveState(state);
  console.log("cleared");
  process.exit(0);
}

console.error(usage);
process.exit(1);
