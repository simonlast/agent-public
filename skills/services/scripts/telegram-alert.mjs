#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const servicesDir = resolve(__dirname, "..");
const repoRoot = resolve(servicesDir, "../..");
const queueDir = resolve(servicesDir, "state");
const queuePath = resolve(queueDir, "telegram-alert-queue.ndjson");

const readArg = (name) => {
  const idx = process.argv.indexOf(name);
  if (idx === -1) return null;
  return process.argv[idx + 1] ?? "";
};

const tryLocalTelegramService = (text) => {
  const script = resolve(repoRoot, "skills/telegram/scripts/send.mjs");
  const res = spawnSync("node", [script, text], {
    cwd: resolve(repoRoot, "skills/telegram"),
    stdio: "ignore",
    env: process.env,
    timeout: 10_000
  });
  return res.status === 0;
};

const tryDirectBotApi = async (text) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return false;

  const body = new URLSearchParams({ chat_id: chatId, text });
  const threadId = process.env.TELEGRAM_ALLOWED_THREAD_ID;
  if (threadId && threadId !== "none") {
    body.set("message_thread_id", threadId);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: controller.signal
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
};

const trySend = async (text) => {
  if (tryLocalTelegramService(text)) return true;
  return tryDirectBotApi(text);
};

const loadQueue = () => {
  try {
    const raw = readFileSync(queuePath, "utf8");
    return raw
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line))
      .filter((v) => typeof v?.text === "string" && v.text.length > 0);
  } catch {
    return [];
  }
};

const saveQueue = (items) => {
  if (items.length === 0) {
    try {
      rmSync(queuePath);
    } catch {}
    return;
  }
  mkdirSync(queueDir, { recursive: true });
  const data = items.map((v) => JSON.stringify(v)).join("\n") + "\n";
  writeFileSync(queuePath, data, "utf8");
};

const flushQueue = async () => {
  const queue = loadQueue();
  if (queue.length === 0) return { sent: 0, remaining: 0 };

  const remaining = [];
  let sent = 0;
  for (const item of queue) {
    const ok = await trySend(item.text);
    if (ok) {
      sent += 1;
    } else {
      remaining.push(item);
    }
  }
  saveQueue(remaining);
  return { sent, remaining: remaining.length };
};

const enqueue = (text) => {
  const queue = loadQueue();
  queue.push({ created_at: new Date().toISOString(), text });
  saveQueue(queue);
};

const readText = async () => {
  const arg = readArg("--text");
  if (arg !== null) return arg;
  if (process.argv.includes("--stdin")) {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    return Buffer.concat(chunks).toString("utf8");
  }
  return "";
};

const main = async () => {
  const text = (await readText()).trim();
  if (!text) {
    console.error("missing alert text");
    process.exit(2);
  }

  const flushed = await flushQueue();
  const ok = await trySend(text);
  if (ok) {
    console.log(flushed.sent > 0 ? `sent;flushed=${flushed.sent}` : "sent");
    return;
  }

  enqueue(text);
  console.log(`queued;flushed=${flushed.sent};remaining=${flushed.remaining + 1}`);
};

await main();
