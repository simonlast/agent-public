import { readFile, stat } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";

const args = process.argv.slice(2);
const takeOption = (name) => {
  const index = args.findIndex((value) => value === name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  args.splice(index, 2);
  return value;
};

const chatIdOverride = takeOption("--chat-id");
const caption = takeOption("--caption");
const parseMode = (takeOption("--parse-mode") ?? "HTML").toUpperCase();
const targetPath = args[0];

if (!targetPath) {
  console.error('usage: npm run send:file -- <file-path> [--caption "text"] [--chat-id <id>] [--parse-mode HTML|Markdown|MarkdownV2]');
  process.exit(1);
}

const normalizedParseMode =
  parseMode === "HTML" || parseMode === "MARKDOWN" || parseMode === "MARKDOWNV2" ? parseMode : "HTML";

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
    if (value.startsWith('"') && value.endsWith('"')) return value.slice(1, -1);
    return value;
  } catch {
    return undefined;
  }
};

const token = process.env.TELEGRAM_BOT_TOKEN || (await readEnvrcValue("TELEGRAM_BOT_TOKEN"));
const chatId = chatIdOverride || process.env.TELEGRAM_CHAT_ID || (await readEnvrcValue("TELEGRAM_CHAT_ID"));

if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is required");
  process.exit(1);
}
if (!chatId) {
  console.error("TELEGRAM_CHAT_ID is required (or pass --chat-id)");
  process.exit(1);
}

const filePath = resolve(process.cwd(), targetPath);
await stat(filePath);
const data = await readFile(filePath);

const ext = extname(filePath).toLowerCase();
const photoExts = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const method = photoExts.has(ext) ? "sendPhoto" : "sendDocument";

const form = new FormData();
form.append("chat_id", chatId);
if (caption) {
  form.append("caption", caption);
  form.append("parse_mode", normalizedParseMode);
}

if (method === "sendPhoto") {
  form.append("photo", new Blob([data]), basename(filePath));
} else {
  form.append("document", new Blob([data]), basename(filePath));
}

const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
  method: "POST",
  body: form
});

if (!response.ok) {
  const body = await response.text();
  throw new Error(`telegram ${method} failed (${response.status}): ${body}`);
}

console.log("sent");
