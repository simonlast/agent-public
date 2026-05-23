import { readFile } from "node:fs/promises";
import { CodexRuntimeClient } from "./client.js";
import { envrcPath, upsertEnvExport } from "./env.js";

const usage = `usage:
  npm run appctl -- create-thread --message "..."            # sub-agent
  npm run appctl -- send --thread-id ID --message "..."      # sub-agent
  npm run appctl -- interrupt --thread-id ID                  # sub-agent
  npm run appctl -- send-to-manager --message "..."          # manager
  npm run appctl -- manager-busy [--thread-id ID]            # manager state
  npm run appctl -- set-default --thread-id ID                # recovery only
  npm run appctl -- list-threads
  npm run appctl -- list-loaded
  npm run appctl -- watch --thread-id ID
`;

type JsonObj = Record<string, unknown>;
type TurnLite = { id?: unknown; status?: unknown; startedAt?: unknown; updatedAt?: unknown };
type TurnStatus = "queued" | "pending" | "inProgress" | "running";
type ThreadRead = {
  turns?: unknown;
  thread?: {
    turns?: unknown;
    turn?: unknown;
    updatedAt?: unknown;
  };
};

const args = process.argv.slice(2);
const command = args[0];

const getArg = (name: string): string | undefined => {
  const idx = args.indexOf(name);
  if (idx === -1 || idx + 1 >= args.length) return undefined;
  return args[idx + 1];
};

const readEnvrcValue = async (key: string): Promise<string | undefined> => {
  try {
    const raw = await readFile(envrcPath, "utf8");
    const line = raw
      .split("\n")
      .map((value) => value.trim())
      .find((value) => value.startsWith(`export ${key}=`));
    if (!line) return undefined;
    const value = line.slice(`export ${key}=`.length).trim();
    if (value.startsWith("\"") && value.endsWith("\"")) return value.slice(1, -1);
    return value;
  } catch {
    return undefined;
  }
};

const sleep = async (ms: number): Promise<void> =>
  new Promise((resolveFn) => setTimeout(resolveFn, ms));

const summarizeNotification = (notification: { method: string; params?: unknown }): JsonObj => {
  const params = (notification.params as JsonObj | undefined) ?? {};
  const thread = (params.thread as JsonObj | undefined) ?? {};
  const turn = (params.turn as JsonObj | undefined) ?? {};
  return {
    method: notification.method,
    threadId: thread.id,
    turnId: turn.id,
    status: turn.status || thread.status
  };
};

const toTurns = (value: unknown): TurnLite[] => {
  if (!Array.isArray(value)) return [];
  return value.filter((entry) => typeof entry === "object" && entry !== null) as TurnLite[];
};

// `active` appears to mean "loaded/current thread" in this runtime and can remain set while idle.
// Keep busy detection limited to in-flight turn states.
const activeStatuses = new Set<TurnStatus>(["queued", "pending", "inProgress", "running"]);
const isActiveTurnStatus = (status: unknown): status is TurnStatus =>
  typeof status === "string" && activeStatuses.has(status as TurnStatus);

const toEpochSeconds = (value: unknown): number | undefined => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number.parseFloat(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
};

const getLatestTurn = (read: ThreadRead): TurnLite | undefined => {
  const rootTurns = toTurns(read.turns);
  const thread = read.thread;
  const threadTurns = toTurns(thread?.turns);
  const currentTurn = thread?.turn && typeof thread.turn === "object" ? (thread.turn as TurnLite) : undefined;

  // Prefer the persisted turn list. `thread.turn` may be absent or stale depending on runtime state.
  return (
    (threadTurns.length > 0 ? threadTurns[threadTurns.length - 1] : undefined) ??
    (rootTurns.length > 0 ? rootTurns[rootTurns.length - 1] : undefined) ??
    currentTurn
  );
};

const isFreshActiveTurn = (turn: TurnLite | undefined): boolean => {
  if (!turn || !isActiveTurnStatus(turn.status)) return false;

  const maxAgeSecRaw = Number.parseInt(process.env.CODEX_BUSY_MAX_AGE_SEC ?? "900", 10);
  const maxAgeSec = Number.isFinite(maxAgeSecRaw) ? Math.max(1, maxAgeSecRaw) : 900;
  const referenceSec = toEpochSeconds(turn.updatedAt) ?? toEpochSeconds(turn.startedAt);
  if (referenceSec === undefined) return true;

  const ageSec = Math.max(0, Math.floor(Date.now() / 1000 - referenceSec));
  return ageSec <= maxAgeSec;
};

const findActiveTurnId = async (client: CodexRuntimeClient, threadId: string): Promise<string | undefined> => {
  const read = (await client.request<JsonObj>("thread/read", { threadId, includeTurns: true })) as ThreadRead;
  const latestTurn = getLatestTurn(read);

  if (latestTurn && typeof latestTurn.id === "string" && isFreshActiveTurn(latestTurn)) {
    return latestTurn.id;
  }

  return undefined;
};

const ensureThreadLoaded = async (client: CodexRuntimeClient, threadId: string): Promise<void> => {
  await client.resumeThread(threadId);
};

const isThreadBusy = async (client: CodexRuntimeClient, threadId: string): Promise<boolean> => {
  const read = (await client.request<JsonObj>("thread/read", { threadId, includeTurns: true })) as ThreadRead;
  return isFreshActiveTurn(getLatestTurn(read));
};

const wsUrl = (await readEnvrcValue("CODEX_APP_SERVER_URL")) || process.env.CODEX_APP_SERVER_URL || "ws://127.0.0.1:4500";
const managerThreadId = (await readEnvrcValue("CODEX_MANAGER_THREAD_ID")) || process.env.CODEX_MANAGER_THREAD_ID;

if (!command || command === "-h" || command === "--help") {
  console.error(usage);
  process.exit(command ? 0 : 1);
}

const client = new CodexRuntimeClient(wsUrl);
await client.connect();

try {
  if (command === "create-thread") {
    const message = getArg("--message");
    if (!message) throw new Error("create-thread requires --message");
    const threadId = await client.startThread();
    const turnId = await client.startTurn(threadId, message);
    console.log(JSON.stringify({ threadId, turnId }, null, 2));
    process.exit(0);
  }

  if (command === "set-default") {
    const threadId = getArg("--thread-id");
    if (!threadId) throw new Error("set-default requires --thread-id");
    await upsertEnvExport("CODEX_MANAGER_THREAD_ID", threadId);
    console.log(JSON.stringify({ threadId, setDefault: true }, null, 2));
    process.exit(0);
  }

  if (command === "list-threads") {
    const result = await client.request<JsonObj>("thread/list", {});
    console.log(JSON.stringify(result, null, 2));
    process.exit(0);
  }

  if (command === "list-loaded") {
    const result = await client.request<JsonObj>("thread/loaded/list", {});
    console.log(JSON.stringify(result, null, 2));
    process.exit(0);
  }

  if (command === "watch") {
    const threadId = getArg("--thread-id");
    if (!threadId) throw new Error("watch requires --thread-id");

    const start = Date.now();
    const unsubscribe = client.onNotification((notification) => {
      const event = summarizeNotification(notification);
      if (event.threadId && event.threadId !== threadId) return;
      console.log(JSON.stringify(event));
    });

    console.log(`watching thread=${threadId} for 20s...`);
    while (Date.now() - start < 20_000) await sleep(250);
    unsubscribe();
    process.exit(0);
  }

  if (command === "send") {
    const threadId = getArg("--thread-id");
    const message = getArg("--message");
    if (!threadId || !message) throw new Error("send requires --thread-id and --message");
    await ensureThreadLoaded(client, threadId);
    const turnId = await client.startTurn(threadId, message);
    console.log(JSON.stringify({ threadId, turnId }, null, 2));
    process.exit(0);
  }

  if (command === "send-to-manager") {
    const message = getArg("--message");
    if (!message) throw new Error("send-to-manager requires --message");
    if (!managerThreadId) throw new Error("CODEX_MANAGER_THREAD_ID is not set");
    await ensureThreadLoaded(client, managerThreadId);
    const turnId = await client.startTurn(managerThreadId, message);
    console.log(JSON.stringify({ threadId: managerThreadId, turnId }, null, 2));
    process.exit(0);
  }

  if (command === "manager-busy") {
    const threadId = getArg("--thread-id") ?? managerThreadId;
    if (!threadId) throw new Error("CODEX_MANAGER_THREAD_ID is not set");
    const busy = await isThreadBusy(client, threadId);
    console.log(JSON.stringify({ threadId, busy }, null, 2));
    process.exit(0);
  }

  if (command === "interrupt" || command === "stop") {
    const threadId = getArg("--thread-id");
    if (!threadId) throw new Error("interrupt requires --thread-id");
    const turnId = await findActiveTurnId(client, threadId);
    if (!turnId) throw new Error("interrupt could not find an active turn");
    const result = await client.request<JsonObj>("turn/interrupt", { threadId, turnId });
    console.log(JSON.stringify({ threadId, turnId, result }, null, 2));
    process.exit(0);
  }

  throw new Error(`unknown command: ${command}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  console.error(usage);
  process.exit(1);
} finally {
  client.close();
}
