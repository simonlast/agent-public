#!/usr/bin/env node
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const skillDir = resolve(__dirname, "..");
const timeoutMs = Number(process.env.NOTION_HEALTHCHECK_TIMEOUT_MS ?? 20_000);

const child = spawn(
  "./scripts/notion-mcp.sh",
  ["call-tool", "notionApi:__healthcheck_probe__", "--args", "{}"],
  {
    cwd: skillDir,
    detached: true,
    stdio: ["ignore", "pipe", "pipe"]
  }
);

let stdout = "";
let stderr = "";
let timedOut = false;
let killTimer;

child.stdout.setEncoding("utf8");
child.stderr.setEncoding("utf8");
child.stdout.on("data", (chunk) => {
  stdout += chunk;
});
child.stderr.on("data", (chunk) => {
  stderr += chunk;
});

const killProcessGroup = (signal) => {
  if (!child.pid) return;
  try {
    process.kill(-child.pid, signal);
  } catch {
    // The process may have exited between timeout and cleanup.
  }
};

const timer = setTimeout(() => {
  timedOut = true;
  killProcessGroup("SIGTERM");
  killTimer = setTimeout(() => killProcessGroup("SIGKILL"), 2_000);
  killTimer.unref();
}, timeoutMs);
timer.unref();

child.on("error", (error) => {
  clearTimeout(timer);
  if (killTimer) clearTimeout(killTimer);
  console.error(error.message);
  process.exit(1);
});

child.on("close", () => {
  clearTimeout(timer);
  if (killTimer) clearTimeout(killTimer);

  const output = `${stdout}${stderr}`.trim();
  if (timedOut) {
    if (output) console.error(output);
    console.error(`notion mcp healthcheck timed out after ${timeoutMs}ms`);
    process.exit(1);
  }

  if (/Tool .*not found/.test(output)) {
    console.log("notion mcp healthcheck ok");
    process.exit(0);
  }

  if (output) console.error(output);
  process.exit(1);
});
