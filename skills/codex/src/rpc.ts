import WebSocket from "ws";

type RpcResponse = {
  id: number;
  result?: unknown;
  error?: { code: number; message: string };
};

type RpcNotification = {
  method: string;
  params?: unknown;
};

export class RpcClient {
  private socket?: WebSocket;
  private nextId = 1;
  private pending = new Map<number, { resolve: (value: unknown) => void; reject: (reason?: unknown) => void }>();
  private notificationHandlers = new Set<(notification: RpcNotification) => void>();

  constructor(private readonly url: string) {}

  async connect(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(this.url);
      ws.on("open", () => {
        this.socket = ws;
        resolve();
      });
      ws.on("error", reject);
      ws.on("message", (raw) => {
        try {
          const parsed = JSON.parse(raw.toString()) as RpcResponse | RpcNotification;
          if (typeof (parsed as RpcResponse).id !== "number") {
            const notification = parsed as RpcNotification;
            if (typeof notification.method === "string") {
              for (const handler of this.notificationHandlers) {
                try {
                  handler(notification);
                } catch {
                  // ignore handler errors
                }
              }
            }
            return;
          }
          const msg = parsed as RpcResponse;
          const pending = this.pending.get(msg.id);
          if (!pending) {
            return;
          }
          this.pending.delete(msg.id);
          if (msg.error) {
            pending.reject(new Error(`${msg.error.code}: ${msg.error.message}`));
            return;
          }
          pending.resolve(msg.result);
        } catch {
          // ignore malformed messages
        }
      });
      ws.on("close", () => {
        this.socket = undefined;
      });
    });
  }

  async request<T>(method: string, params: unknown): Promise<T> {
    if (!this.socket) {
      throw new Error("socket not connected");
    }

    const id = this.nextId++;
    const message = { id, method, params };

    const promise = new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
    });

    this.socket.send(JSON.stringify(message));
    return promise;
  }

  notify(method: string, params: unknown): void {
    if (!this.socket) {
      throw new Error("socket not connected");
    }
    this.socket.send(JSON.stringify({ method, params }));
  }

  close(): void {
    this.socket?.close();
    this.socket = undefined;
  }

  onNotification(handler: (notification: RpcNotification) => void): () => void {
    this.notificationHandlers.add(handler);
    return () => {
      this.notificationHandlers.delete(handler);
    };
  }
}
