#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const skillDir = resolve(__dirname, "..");
const repoRoot = resolve(skillDir, "../..");
const stateDir = resolve(skillDir, "state");
const alertsPath = resolve(stateDir, "alerts.json");
const codexDir = resolve(repoRoot, "skills/codex");
const telegramAlertScript = resolve(repoRoot, "skills/services/scripts/telegram-alert.mjs");

export const nowIso = () => new Date().toISOString();

export const loadState = () => {
  try {
    return JSON.parse(readFileSync(alertsPath, "utf8"));
  } catch {
    return { nextId: 1, alerts: [], runtime: {} };
  }
};

export const saveState = (state) => {
  mkdirSync(stateDir, { recursive: true });
  writeFileSync(alertsPath, JSON.stringify(state, null, 2) + "\n", "utf8");
};

export const ensureStateShape = (state) => {
  state.nextId ||= 1;
  state.alerts ||= [];
  state.runtime ||= {};
  return state;
};

export const makeAlertId = (state) => {
  const id = `alert-${state.nextId}`;
  state.nextId += 1;
  return id;
};

export const sendTelegram = (text) => {
  const res = spawnSync("node", [telegramAlertScript, "--text", text], {
    cwd: resolve(repoRoot, "skills/services"),
    encoding: "utf8",
    env: process.env,
    timeout: 15_000
  });
  return res.status === 0;
};

export const xmlEscape = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");

export const sendManager = (xml) => {
  spawnSync("npm", ["run", "--silent", "appctl", "--", "send-to-manager", "--message", xml], {
    cwd: codexDir,
    stdio: "ignore",
    env: process.env,
    timeout: 15_000
  });
};

const fetchWithTimeout = async (url, ms) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

export const fetchTwelveDataPrice = async (symbol) => {
  const apiKey = process.env.TWELVEDATA_API_KEY || "demo";
  const url = new URL("https://api.twelvedata.com/price");
  url.searchParams.set("symbol", symbol);
  url.searchParams.set("apikey", apiKey);
  const res = await fetchWithTimeout(url, 15_000);
  const json = await res.json();
  const price = Number.parseFloat(json?.price);
  if (!res.ok || !Number.isFinite(price)) {
    const reason = json?.message || json?.status || `HTTP ${res.status}`;
    throw new Error(`Twelve Data quote failed for ${symbol}: ${reason}`);
  }
  return {
    provider: "twelvedata",
    symbol,
    price,
    raw: json
  };
};

export const fetchPrice = async (alert) => {
  if ((alert.provider || "twelvedata") === "twelvedata") {
    return fetchTwelveDataPrice(alert.symbol);
  }
  throw new Error(`unsupported provider: ${alert.provider}`);
};

export const relationFor = (price, alert) => {
  if (alert.direction === "above") {
    return price > alert.threshold ? "above" : "below_or_equal";
  }
  throw new Error(`unsupported direction: ${alert.direction}`);
};

export const formatAlertText = ({ alert, price, previousRelation, now }) =>
  [
    "Stock price alert",
    `Symbol: ${alert.symbol}`,
    `Condition: ${alert.direction} ${alert.threshold}`,
    `Current price: ${price}`,
    `Provider: ${alert.provider || "twelvedata"}`,
    previousRelation ? `Previous state: ${previousRelation}` : null,
    `Time (UTC): ${now}`,
    alert.note ? `Note: ${alert.note}` : null
  ]
    .filter(Boolean)
    .join("\n");

export const formatAlertXml = ({ alert, price, now }) =>
  `<stock_price_alert symbol="${xmlEscape(alert.symbol)}" provider="${xmlEscape(
    alert.provider || "twelvedata"
  )}" direction="${xmlEscape(alert.direction)}" threshold="${xmlEscape(alert.threshold)}" price="${xmlEscape(
    price
  )}" at_utc="${xmlEscape(now)}"/>`;
