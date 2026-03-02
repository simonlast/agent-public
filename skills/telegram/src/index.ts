import http from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, writeFile } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import { Telegram, loadOffset, saveOffset } from "./telegram.js";

const port = Number.parseInt(process.env.APP_PORT ?? "8787", 10);
const token = process.env.TELEGRAM_BOT_TOKEN;
const defaultChatId = process.env.TELEGRAM_CHAT_ID;
const timeoutSec = Number.parseInt(process.env.TELEGRAM_POLL_TIMEOUT_SEC ?? "30", 10);
const offsetFile = process.env.TELEGRAM_OFFSET_FILE ?? ".telegram-offset";
const codexDir = process.env.CODEX_MANAGER_DIR ?? resolve(process.cwd(), "../codex");
const enableCodexForwarding = process.env.TELEGRAM_FORWARD_TO_CODEX !== "false";
const allowedChatIdRaw = process.env.TELEGRAM_ALLOWED_CHAT_ID;
const allowedUserIdRaw = process.env.TELEGRAM_ALLOWED_USER_ID;
const allowedThreadIdRaw = process.env.TELEGRAM_ALLOWED_THREAD_ID;
const openAiApiKey = process.env.OPENAI_API_KEY;
const openAiTranscribeModel = process.env.OPENAI_TRANSCRIBE_MODEL ?? "gpt-4o-mini-transcribe";
const enableVoiceForwarding = process.env.TELEGRAM_VOICE_FORWARD_TO_CODEX !== "false";
const downloadsDir = process.env.TELEGRAM_DOWNLOADS_DIR
  ? resolve(process.env.TELEGRAM_DOWNLOADS_DIR)
  : resolve(process.cwd(), "downloads");
const enableTypingStatus = process.env.TELEGRAM_TYPING_STATUS_ENABLED !== "false";
const parsedTypingIntervalSec = Number.parseInt(process.env.TELEGRAM_TYPING_INTERVAL_SEC ?? "5", 10);
const typingIntervalSec = Number.isFinite(parsedTypingIntervalSec) ? parsedTypingIntervalSec : 5;

const execFileAsync = promisify(execFile);
type InboundMsg = {
  text?: string;
  caption?: string;
  voice?: { file_id: string; duration?: number; mime_type?: string };
  audio?: { file_id: string; duration?: number; mime_type?: string; file_name?: string };
  document?: { file_id: string; file_name?: string; mime_type?: string };
  photo?: Array<{ file_id: string; file_unique_id?: string; file_size?: number; width?: number; height?: number }>;
  video?: { file_id: string; file_name?: string; mime_type?: string };
  animation?: { file_id: string; file_name?: string; mime_type?: string };
  message_thread_id?: number;
  from?: { id: number; is_bot?: boolean; username?: string };
  chat: { id: number; title?: string; username?: string; type: string };
};
type InboundFile = {
  kind: "document" | "photo" | "audio" | "video" | "animation";
  fileId: string;
  originalName?: string;
  mimeType?: string;
  extHint?: string;
  caption?: string;
};

if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is required");
  process.exit(1);
}

const parseRequiredIntId = (name: string, raw: string | undefined): number => {
  if (raw === undefined || raw.trim() === "") {
    console.error(`${name} is required`);
    process.exit(1);
  }
  if (!/^-?\d+$/.test(raw.trim())) {
    console.error(`${name} must be an integer, got: ${raw}`);
    process.exit(1);
  }
  return Number.parseInt(raw.trim(), 10);
};

const parseRequiredThreadId = (raw: string | undefined): number | "none" => {
  if (raw === undefined || raw.trim() === "") {
    console.error("TELEGRAM_ALLOWED_THREAD_ID is required (integer, or literal 'none' for non-topic chats)");
    process.exit(1);
  }

  const value = raw.trim();
  if (value === "none") return "none";
  if (!/^-?\d+$/.test(value)) {
    console.error(`TELEGRAM_ALLOWED_THREAD_ID must be an integer or 'none', got: ${raw}`);
    process.exit(1);
  }
  return Number.parseInt(value, 10);
};

const allowedChatId = parseRequiredIntId("TELEGRAM_ALLOWED_CHAT_ID", allowedChatIdRaw);
const allowedUserId = parseRequiredIntId("TELEGRAM_ALLOWED_USER_ID", allowedUserIdRaw);
const allowedThreadId = parseRequiredThreadId(allowedThreadIdRaw);

const telegram = new Telegram(token);
let currentOffset = await loadOffset(offsetFile);
let running = true;

const escapeXml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const sanitizeFileStem = (value: string): string => {
  const normalized = value
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "telegram-file";
};

const detectInboundFile = (msg: InboundMsg): InboundFile | undefined => {
  if (msg.document?.file_id) {
    return {
      kind: "document",
      fileId: msg.document.file_id,
      originalName: msg.document.file_name,
      mimeType: msg.document.mime_type,
      caption: msg.caption
    };
  }

  if (msg.photo && msg.photo.length > 0) {
    const photo = msg.photo[msg.photo.length - 1];
    return { kind: "photo", fileId: photo.file_id, extHint: ".jpg", mimeType: "image/jpeg", caption: msg.caption };
  }

  if (msg.audio?.file_id) {
    return {
      kind: "audio",
      fileId: msg.audio.file_id,
      originalName: msg.audio.file_name,
      mimeType: msg.audio.mime_type,
      caption: msg.caption
    };
  }

  if (msg.video?.file_id) {
    return {
      kind: "video",
      fileId: msg.video.file_id,
      originalName: msg.video.file_name,
      mimeType: msg.video.mime_type,
      caption: msg.caption
    };
  }

  if (msg.animation?.file_id) {
    return {
      kind: "animation",
      fileId: msg.animation.file_id,
      originalName: msg.animation.file_name,
      mimeType: msg.animation.mime_type,
      caption: msg.caption
    };
  }

  return undefined;
};

const renderTelegramMarkdown = (raw: string): string => {
  const escapeHtml = (value: string): string =>
    value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

  const inline = (value: string): string => {
    const escaped = escapeHtml(value);
    return escaped
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "<a href=\"$2\">$1</a>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/\*([^*]+)\*/g, "<i>$1</i>");
  };

  return raw
    .split("\n")
    .map((line) => {
      const bullet = line.match(/^\s*[-*]\s+(.*)$/);
      if (bullet) {
        return `• ${inline(bullet[1])}`;
      }
      return inline(line);
    })
    .join("\n");
};

const sendCodexSteeringText = async (steeringText: string): Promise<void> => {
  await execFileAsync(
    "npm",
    ["run", "--silent", "appctl", "--", "send-to-manager", "--message", steeringText],
    {
      cwd: codexDir,
      env: process.env,
      timeout: 30_000
    }
  );
};

const isManagerBusy = async (): Promise<boolean> => {
  try {
    const { stdout } = await execFileAsync(
      "npm",
      ["run", "--silent", "appctl", "--", "manager-busy"],
      {
        cwd: codexDir,
        env: process.env,
        timeout: 15_000
      }
    );

    const parsed = JSON.parse(stdout.trim()) as { busy?: unknown };
    return parsed.busy === true;
  } catch (error) {
    console.error("[typing status check error]", error instanceof Error ? error.message : String(error));
    return false;
  }
};

const isTrustedInbound = (msg: InboundMsg): { ok: true } | { ok: false; reason: string } => {
  if (msg.chat.id !== allowedChatId) {
    return { ok: false, reason: `chat mismatch chat=${msg.chat.id}` };
  }

  const fromId = msg.from?.id;
  if (fromId !== allowedUserId) {
    return { ok: false, reason: `user mismatch user=${fromId ?? "none"}` };
  }

  const threadId = msg.message_thread_id;
  if (allowedThreadId === "none") {
    if (threadId !== undefined) {
      return { ok: false, reason: `thread mismatch thread=${threadId}` };
    }
  } else if (threadId !== allowedThreadId) {
    return { ok: false, reason: `thread mismatch thread=${threadId ?? "none"}` };
  }

  return { ok: true };
};

const forwardTextToCodex = async (chatId: number, text: string): Promise<void> => {
  if (!enableCodexForwarding || !text.trim()) {
    return;
  }

  const steeringText = `<telegram_message>${escapeXml(text)}</telegram_message>`;
  await sendCodexSteeringText(steeringText);
};

const transcribeAudio = async (audioBytes: Uint8Array, filename: string, mimeType: string): Promise<string> => {
  if (!openAiApiKey) {
    throw new Error("OPENAI_API_KEY is not set");
  }

  const form = new FormData();
  form.append("model", openAiTranscribeModel);
  form.append("file", new Blob([Buffer.from(audioBytes)], { type: mimeType }), filename);

  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${openAiApiKey}`
    },
    body: form
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`transcription failed (${response.status}): ${details}`);
  }

  const json = (await response.json()) as { text?: string };
  const transcript = json.text?.trim();
  if (!transcript) {
    throw new Error("transcription response did not include text");
  }
  return transcript;
};

const forwardVoiceToCodex = async (
  fileId: string,
  durationSec: number | undefined,
  mimeType: string,
  fallbackFilename: string
): Promise<void> => {
  if (!enableCodexForwarding || !enableVoiceForwarding) {
    return;
  }

  const file = await telegram.getFile(fileId);
  if (!file.file_path) {
    throw new Error("telegram getFile returned no file_path");
  }

  const audioBytes = await telegram.downloadFile(file.file_path);
  const ext = file.file_path.split(".").pop()?.trim() || "ogg";
  const filename = fallbackFilename || `voice-note.${ext}`;
  const transcript = await transcribeAudio(audioBytes, filename, mimeType);
  const durationAttr = durationSec ? ` duration_sec="${durationSec}"` : "";
  const steeringText = `<telegram_voice_message${durationAttr}>${escapeXml(transcript)}</telegram_voice_message>`;
  await sendCodexSteeringText(steeringText);
};

const forwardFileToCodex = async (updateId: number, fileMeta: InboundFile): Promise<void> => {
  if (!enableCodexForwarding) {
    return;
  }

  const file = await telegram.getFile(fileMeta.fileId);
  if (!file.file_path) {
    throw new Error("telegram getFile returned no file_path");
  }

  const bytes = await telegram.downloadFile(file.file_path);
  await mkdir(downloadsDir, { recursive: true });

  const pathBasename = basename(file.file_path);
  const originalBasename = fileMeta.originalName ? basename(fileMeta.originalName) : undefined;
  const extFromPath = extname(pathBasename);
  const extFromOriginal = originalBasename ? extname(originalBasename) : "";
  const ext = extFromOriginal || extFromPath || fileMeta.extHint || "";
  const stemSource = originalBasename ? originalBasename.replace(new RegExp(`${extFromOriginal}$`), "") : fileMeta.kind;
  const stem = sanitizeFileStem(stemSource || fileMeta.kind);
  const filename = `${new Date().toISOString().replace(/[:.]/g, "-")}-u${updateId}-${stem}${ext}`;
  const localPath = resolve(downloadsDir, filename);

  await writeFile(localPath, Buffer.from(bytes));

  const attrs = [
    `kind="${escapeXml(fileMeta.kind)}"`,
    `local_path="${escapeXml(localPath)}"`,
    `telegram_file_path="${escapeXml(file.file_path)}"`
  ];
  if (fileMeta.originalName) attrs.push(`original_name="${escapeXml(fileMeta.originalName)}"`);
  if (fileMeta.mimeType) attrs.push(`mime_type="${escapeXml(fileMeta.mimeType)}"`);
  if (fileMeta.caption) attrs.push(`caption="${escapeXml(fileMeta.caption)}"`);

  const steeringText = `<telegram_file ${attrs.join(" ")}>${escapeXml(localPath)}</telegram_file>`;
  await sendCodexSteeringText(steeringText);
};

const pollLoop = async () => {
  while (running) {
    try {
      const updates = await telegram.getUpdates(currentOffset, timeoutSec);
      for (const update of updates) {
        currentOffset = update.update_id + 1;
        await saveOffset(offsetFile, currentOffset);

        const msg = update.message ?? update.channel_post;
        if (msg) {
          const isBotMessage = Boolean((msg as { from?: { is_bot?: boolean } }).from?.is_bot);
          const trust = isTrustedInbound(msg as InboundMsg);
          if (!isBotMessage && !trust.ok) {
            console.warn(`[update] rejected untrusted inbound: ${trust.reason}`);
            continue;
          }
          const inboundFile = !isBotMessage ? detectInboundFile(msg as InboundMsg) : undefined;
          const messageText = msg.text ?? (inboundFile ? undefined : msg.caption);
          if (!isBotMessage && messageText) {
            console.log(`[update] chat=${msg.chat.id} text=${messageText}`);
            try {
              await forwardTextToCodex(msg.chat.id, messageText);
              console.log("[codex forward] ok");
            } catch (error) {
              console.error("[codex forward error]", error instanceof Error ? error.message : String(error));
            }
          }
          if (!isBotMessage && msg.voice?.file_id) {
            console.log(`[update] chat=${msg.chat.id} voice file_id=${msg.voice.file_id}`);
            try {
              await forwardVoiceToCodex(
                msg.voice.file_id,
                msg.voice.duration,
                msg.voice.mime_type ?? "audio/ogg",
                "voice-note.ogg"
              );
              console.log("[codex voice forward] ok");
            } catch (error) {
              console.error("[codex voice forward error]", error instanceof Error ? error.message : String(error));
            }
          }

          if (inboundFile) {
            console.log(`[update] chat=${msg.chat.id} ${inboundFile.kind} file_id=${inboundFile.fileId}`);
            try {
              await forwardFileToCodex(update.update_id, inboundFile);
              console.log("[codex file forward] ok");
            } catch (error) {
              console.error("[codex file forward error]", error instanceof Error ? error.message : String(error));
            }
          }
        }
      }
    } catch (err) {
      console.error("[poll error]", err);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
};

void pollLoop();

let typingLoopRunning = false;
const typingTargetChatId = defaultChatId ?? String(allowedChatId);
const typingTargetThreadId = allowedThreadId === "none" ? undefined : allowedThreadId;

const typingLoop = async () => {
  if (!enableTypingStatus || !typingTargetChatId) {
    return;
  }

  if (typingLoopRunning) {
    return;
  }

  typingLoopRunning = true;
  try {
    const busy = await isManagerBusy();
    if (busy) {
      await telegram.sendChatAction(typingTargetChatId, "typing", typingTargetThreadId);
    }
  } catch (error) {
    console.error("[typing status loop error]", error instanceof Error ? error.message : String(error));
  } finally {
    typingLoopRunning = false;
  }
};

const typingLoopIntervalMs = Math.max(1, typingIntervalSec) * 1000;
const typingInterval = setInterval(() => {
  void typingLoop();
}, typingLoopIntervalMs);
void typingLoop();

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, offset: currentOffset }));
    return;
  }

  if (req.method === "POST" && req.url === "/telegram/send") {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);

    try {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
        text?: string;
        chatId?: string;
        format?: "markdown" | "html" | "plain";
      };
      const text = body.text?.trim();
      const chatId = body.chatId ?? defaultChatId;
      const format = body.format ?? "markdown";

      if (!text || !chatId) {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "text and chatId (or TELEGRAM_CHAT_ID) are required" }));
        return;
      }

      const rendered =
        format === "html" ? text : format === "plain" ? escapeXml(text) : renderTelegramMarkdown(text);
      await telegram.sendMessage(chatId, rendered);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      return;
    } catch (err) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      return;
    }
  }

  res.writeHead(404, { "content-type": "application/json" });
  res.end(JSON.stringify({ error: "not found" }));
});

server.listen(port, "127.0.0.1", () => {
  console.log(`server listening on http://localhost:${port}`);
});

const shutdown = () => {
  running = false;
  clearInterval(typingInterval);
  server.close(() => process.exit(0));
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
