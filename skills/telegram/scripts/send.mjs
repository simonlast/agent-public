import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const takeOption = (name) => {
  const idx = args.findIndex((value) => value === name);
  if (idx === -1) return undefined;
  const value = args[idx + 1];
  args.splice(idx, 2);
  return value;
};
const takeFlag = (name) => {
  const idx = args.findIndex((value) => value === name);
  if (idx === -1) return false;
  args.splice(idx, 1);
  return true;
};

const chatIdOverride = takeOption("--chat-id");
let format = (takeOption("--format") || "markdown").toLowerCase();
const filePath = takeOption("--file");
const forceStdin = takeFlag("--stdin");
const usePre = takeFlag("--pre");

const decodeEscapes = (value) => {
  return value
    .replace(/\\\\/g, "\\")
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "\t")
    .replace(/\\r/g, "\r");
};
const escapeHtml = (value) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

let text = "";
if (filePath) {
  text = await readFile(resolve(filePath), "utf8");
} else if (forceStdin || !process.stdin.isTTY) {
  const stdinChunks = [];
  for await (const chunk of process.stdin) stdinChunks.push(chunk);
  text = Buffer.concat(stdinChunks).toString("utf8");
} else {
  text = args.join(" ");
}
if (!text.trim()) {
  console.error(
    "usage: npm run send -- \"message\" [--chat-id <id>] [--format markdown|html|plain] [--pre] [--file <path>] [--stdin]"
  );
  process.exit(1);
}
if (!filePath && !forceStdin) {
  text = decodeEscapes(text);
}
if (usePre) {
  format = "html";
  text = `<pre>${escapeHtml(text)}</pre>`;
}

const repoRoot = resolve(process.cwd(), "../..");
const envrcPath = resolve(repoRoot, ".envrc");

const readEnvrcValue = async (key) => {
  try {
    const raw = await readFile(envrcPath, "utf8");
    const line = raw
      .split("\n")
      .map((value) => value.trim())
      .find((value) => value.startsWith(`export ${key}=`));
    if (!line) return undefined;

    const value = line.slice(`export ${key}=`.length).trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      return value.slice(1, -1);
    }
    return value;
  } catch {
    return undefined;
  }
};

const appPort = process.env.APP_PORT || (await readEnvrcValue("APP_PORT")) || "8787";
const chatId = chatIdOverride || process.env.TELEGRAM_CHAT_ID || (await readEnvrcValue("TELEGRAM_CHAT_ID"));

if (!chatId) {
  console.error("TELEGRAM_CHAT_ID is required (or pass --chat-id)");
  process.exit(1);
}

const sendViaLocalService = async () => {
  const response = await fetch(`http://127.0.0.1:${appPort}/telegram/send`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      text,
      chatId,
      format
    })
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`local telegram service error (${response.status}): ${details}`);
  }
};

await sendViaLocalService();
console.log("sent");
