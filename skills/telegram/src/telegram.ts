import { readFile, writeFile } from "node:fs/promises";
import { request } from "node:https";

type Update = {
  update_id: number;
  message?: {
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
  channel_post?: {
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
};

type ApiResponse<T> = { ok: boolean; result: T; description?: string };
type TelegramFile = { file_id: string; file_path?: string };

export class Telegram {
  private baseUrl: string;

  constructor(private token: string) {
    this.baseUrl = `https://api.telegram.org/bot${token}`;
  }

  async getUpdates(offset: number, timeoutSec: number): Promise<Update[]> {
    return this.call<Update[]>("getUpdates", {
      offset,
      timeout: timeoutSec,
      allowed_updates: ["message", "channel_post"]
    });
  }

  async sendMessage(chatId: string, text: string): Promise<void> {
    await this.call("sendMessage", {
      chat_id: chatId,
      text,
      parse_mode: "HTML"
    });
  }

  async sendChatAction(
    chatId: string,
    action: "typing",
    messageThreadId?: number
  ): Promise<void> {
    const body: Record<string, unknown> = {
      chat_id: chatId,
      action
    };
    if (messageThreadId !== undefined) {
      body.message_thread_id = messageThreadId;
    }
    await this.call("sendChatAction", body);
  }

  async getFile(fileId: string): Promise<TelegramFile> {
    return this.call<TelegramFile>("getFile", { file_id: fileId });
  }

  async downloadFile(filePath: string): Promise<Uint8Array> {
    const body = await httpsRequest(
      new URL(`https://api.telegram.org/file/bot${this.token}/${filePath}`),
      "GET"
    );
    return new Uint8Array(body);
  }

  private async call<T>(method: string, body: Record<string, unknown>): Promise<T> {
    const raw = await httpsRequest(new URL(`${this.baseUrl}/${method}`), "POST", body);
    const json = JSON.parse(raw.toString("utf8")) as ApiResponse<T>;
    if (!json.ok) throw new Error(json.description ?? `${method} failed`);
    return json.result;
  }
}

const httpsRequest = (
  url: URL,
  method: "GET" | "POST",
  body?: Record<string, unknown>
): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    const payload = body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    const req = request(
      {
        method,
        hostname: url.hostname,
        path: `${url.pathname}${url.search}`,
        port: url.port ? Number(url.port) : 443,
        family: 4,
        timeout: 35_000,
        headers:
          payload === undefined
            ? undefined
            : {
                "content-type": "application/json",
                "content-length": String(payload.length)
              }
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () => {
          const responseBody = Buffer.concat(chunks);
          if (res.statusCode === undefined || res.statusCode < 200 || res.statusCode >= 300) {
            reject(new Error(`telegram HTTP ${res.statusCode ?? "unknown"}`));
            return;
          }
          resolve(responseBody);
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error("telegram request timed out")));
    req.on("error", reject);
    if (payload !== undefined) req.write(payload);
    req.end();
  });

export const loadOffset = async (file: string): Promise<number> => {
  try {
    const raw = await readFile(file, "utf8");
    const parsed = Number.parseInt(raw.trim(), 10);
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
};

export const saveOffset = async (file: string, offset: number): Promise<void> => {
  await writeFile(file, String(offset), "utf8");
};
