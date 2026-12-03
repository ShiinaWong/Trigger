import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';

// codex app-server control plane — the official thread/turn protocol.
// `codex app-server` (no subcommand) is a stdio JSON-RPC service structurally
// isomorphic to devin's ACP: newline-delimited frames, id-keyed responses,
// method-keyed notifications. driving threads through it makes them
// first-class citizens of the canonical thread/list set (visible in the
// codex desktop app) and routes writer-lock management through the server
// instead of blunt filesystem conflicts.

interface JsonRpcResponse {
  id?: number | string;
  result?: unknown;
  error?: { code?: number; message?: string };
  method?: string;
  params?: unknown;
}

export interface CodexTurnEvent {
  method: string;
  params: Record<string, unknown>;
}

export interface CodexTurnHandle {
  turnId: string;
  threadId: string;
}

interface PendingReq {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
  timer: NodeJS.Timeout;
}

export class CodexAppServerClient extends EventEmitter {
  private child: ChildProcess | null = null;
  private buffer = '';
  private nextId = 1;
  private pending = new Map<number, PendingReq>();
  private starting: Promise<boolean> | null = null;

  constructor(private binary: string) {
    super();
  }

  /** ensure the persistent stdio service is running and initialized */
  async ensureStarted(): Promise<boolean> {
    if (this.child) return true;
    if (this.starting) return this.starting;
    this.starting = new Promise<boolean>((resolve) => {
      try {
        this.child = spawn(this.binary, ['app-server'], {
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
        });
      } catch {
        resolve(false);
        return;
      }
      const child = this.child;
      if (!child.stdout || !child.stdin) {
        resolve(false);
        return;
      }
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => this.onData(chunk));
      child.stderr?.on('data', () => {
        // server logs config warnings etc — noise for our purposes
      });
      child.on('error', () => this.onDead());
      child.on('close', () => this.onDead());
      this.request('initialize', { clientInfo: { name: 'trigger-panel', version: '0.2' } }, 15000)
        .then(() => resolve(true))
        .catch(() => resolve(false));
    });
    const ok = await this.starting;
    this.starting = null;
    if (!ok) this.onDead();
    return ok;
  }

  private onDead(): void {
    for (const [, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(new Error('codex app-server 进程退出'));
    }
    this.pending.clear();
    if (this.child) {
      try {
        this.child.kill();
      } catch {
        // already dead
      }
    }
    this.child = null;
  }

  private onData(chunk: string): void {
    this.buffer += chunk;
    let idx: number;
    while ((idx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (!line) continue;
      let msg: JsonRpcResponse;
      try {
        msg = JSON.parse(line) as JsonRpcResponse;
      } catch {
        continue;
      }
      if (msg.id !== undefined && msg.method) {
        // server-initiated reverse request — MUST be answered or the turn hangs
        // forever (same disease as devin's session/request_permission: agent runs
        // a command needing approval, server asks the client, nobody answers).
        // orchestration is unattended by definition, so auto-approve. an
        // orchestration node that needs human judgment is a design smell anyway.
        const method = String(msg.method);
        const result = /requestApproval/i.test(method) ? { decision: 'accept' } : {};
        try {
          this.child?.stdin?.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }) + String.fromCharCode(10));
        } catch { /* dying child — nothing to save */ }
        this.emit('notification', { method: `reverse/${method}`, params: (msg.params ?? {}) as Record<string, unknown> } as CodexTurnEvent);
      } else if (msg.id !== undefined && (msg.result !== undefined || msg.error !== undefined)) {
        const p = this.pending.get(Number(msg.id));
        if (p) {
          this.pending.delete(Number(msg.id));
          clearTimeout(p.timer);
          if (msg.error) p.reject(new Error(msg.error.message ?? 'rpc error'));
          else p.resolve(msg.result);
        }
      } else if (msg.method) {
        this.emit('notification', { method: msg.method, params: (msg.params ?? {}) as Record<string, unknown> } as CodexTurnEvent);
      }
    }
  }

  private request(method: string, params: unknown, timeoutMs = 30000): Promise<unknown> {
    if (!this.child?.stdin) return Promise.reject(new Error('app-server 未启动'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} 超时`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.child!.stdin!.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  // threads created via thread/start in this connection — they are live here
  // by definition, and resume on them is untested/unnecessary (probe: turn/start
  // works directly). especially important because thread/start persistence to
  // disk is unproven — a resume that round-trips storage may well fail.
  private createdThreads = new Set<string>();

  async threadResume(threadId: string): Promise<{ ok: boolean; error?: string }> {
    if (this.createdThreads.has(threadId)) return { ok: true };
    try {
      await this.request('thread/resume', { threadId }, 20000);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** start a turn injecting user text; resolves when the turn is ACCEPTED (streaming
   *  events flow through the notification listener afterwards) */
  async turnStart(threadId: string, text: string, effort?: string): Promise<{ ok: boolean; turnId?: string; error?: string }> {
    try {
      const res = (await this.request('turn/start', {
        threadId,
        input: [{ type: 'text', text }],
        ...(effort ? { effort } : {}),
      }, 20000)) as { turn?: { id?: string } } | undefined;
      return { ok: true, turnId: res?.turn?.id };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** create a fresh thread. NOTE: thread/start has NO input field in the schema —
   *  it only creates the thread; the first turn needs an explicit turn/start.
   *  cwd must use forward slashes — backslash-separator paths get mangled by the
   *  server (probe-verified: backslashes stripped, path resolved against server cwd). */
  async threadStart(cwd: string): Promise<{ ok: boolean; threadId?: string; error?: string }> {
    try {
      const res = (await this.request('thread/start', {
        cwd: cwd.replace(/\\/g, '/'),
        ephemeral: false,
        threadSource: 'vscode',
      }, 25000)) as { thread?: { id?: string } } | undefined;
      if (res?.thread?.id) this.createdThreads.add(res.thread.id);
      return { ok: true, threadId: res?.thread?.id, error: res?.thread?.id ? undefined : 'no thread id in response' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  kill(): void {
    this.onDead();
  }
}

let singleton: CodexAppServerClient | null = null;
export function getCodexAppServer(binary: string): CodexAppServerClient {
  if (!singleton) singleton = new CodexAppServerClient(binary);
  return singleton;
}

/** writers are held per-connection and there is NO protocol release method
 *  (probe-verified: unsubscribe doesn't release; turn completion doesn't either).
 *  the only release is connection death — OS file-lock semantics. so at run end
 *  we kill the singleton: every writer the panel holds drops at once, the desktop
 *  can open the threads, and the next run lazily spawns a fresh server (few
 *  seconds, amortized per run not per turn). */
export function releaseCodexWriters(): void {
  if (!singleton) return;
  try { singleton.kill(); } catch { /* best effort */ }
  singleton = null;
}
