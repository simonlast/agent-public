import { setTimeout as delay } from "node:timers/promises";
import { CodexRuntimeClient } from "./client.js";
import { upsertEnvExport } from "./env.js";

const wsUrl = process.env.CODEX_APP_SERVER_URL ?? "ws://127.0.0.1:4500";
const existingThreadId = process.env.CODEX_MANAGER_THREAD_ID;

const connectWithRetry = async (): Promise<CodexRuntimeClient> => {
  let lastError: unknown;
  for (let i = 0; i < 20; i += 1) {
    try {
      const client = new CodexRuntimeClient(wsUrl);
      await client.connect();
      return client;
    } catch (error) {
      lastError = error;
      await delay(500);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("failed to connect to app-server");
};

const client = await connectWithRetry();

try {
  let threadId = "";

  if (existingThreadId) {
    try {
      threadId = await client.resumeThread(existingThreadId);
    } catch {
      threadId = await client.startThread();
    }
  } else {
    threadId = await client.startThread();
  }

  await upsertEnvExport("CODEX_MANAGER_THREAD_ID", threadId);
  console.log(`codex thread ready: ${threadId}`);
} finally {
  client.close();
}
