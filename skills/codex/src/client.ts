import { RpcClient } from "./rpc.js";

type ThreadResponse = { thread: { id: string } };
type TurnStartResponse = { turn: { id: string } };

export class CodexRuntimeClient {
  private rpc: RpcClient;

  constructor(private readonly wsUrl: string) {
    this.rpc = new RpcClient(wsUrl);
  }

  async connect(): Promise<void> {
    await this.rpc.connect();
    await this.rpc.request("initialize", {
      clientInfo: { name: "agent_runtime", title: "Agent Runtime", version: "0.1.0" }
    });
    this.rpc.notify("initialized", {});
  }

  async startThread(): Promise<string> {
    const cwd = process.env.CODEX_CWD ?? process.cwd();
    const result = await this.rpc.request<ThreadResponse>("thread/start", {
      model: "gpt-5.3-codex",
      cwd,
      approvalPolicy: "never",
      sandbox: "danger-full-access"
    });
    return result.thread.id;
  }

  async resumeThread(threadId: string): Promise<string> {
    const cwd = process.env.CODEX_CWD ?? process.cwd();
    const result = await this.rpc.request<ThreadResponse>("thread/resume", {
      threadId,
      cwd,
      approvalPolicy: "never",
      sandbox: "danger-full-access"
    });
    return result.thread.id;
  }

  async startTurn(threadId: string, text: string): Promise<string> {
    const cwd = process.env.CODEX_CWD ?? process.cwd();
    const result = await this.rpc.request<TurnStartResponse>("turn/start", {
      threadId,
      input: [{ type: "text", text }],
      cwd,
      approvalPolicy: "never",
      sandboxPolicy: { type: "dangerFullAccess" }
    });
    return result.turn.id;
  }

  async request<T>(method: string, params: unknown): Promise<T> {
    return this.rpc.request<T>(method, params);
  }

  onNotification(handler: (notification: { method: string; params?: unknown }) => void): () => void {
    return this.rpc.onNotification(handler);
  }

  close(): void {
    this.rpc.close();
  }
}
