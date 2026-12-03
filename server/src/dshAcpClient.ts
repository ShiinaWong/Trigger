import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

// dsh ACP control plane — `dsh --profile acp` is an official automation-grade
// Agent Client Protocol server (same protocol family as devin's acp). unlike
// the one-shot headless runner it is a FULL composition: session/resume adopts
// ANY session including desktop-created standard-preset ones — the adoption
// guard simply does not exist here. streaming arrives as session/update
// notifications; turn completion is the session/prompt response itself
// (stopReason end_turn). empirically mapped 2026-12-02.

interface JsonRpcMsg {
  id?: number | string;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code?: number; message?: string };
}

export interface DshAcpNotification {
  method: string;
  params: Record<string, unknown>;
}

interface PendingReq {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
  timer: NodeJS.Timeout;
}

function dshBinJs(): string | null {
  const p = join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'npm', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js');
  return existsSync(p) ? p : null;
}

export class DshAcpClient extends EventEmitter {
  private child: ChildProcess | null = null;
  // sessions currently open in this server instance — resume is idempotent so
  // loop revisits don't churn close/reopen cycles (each close writes a
  // session/end-seed event; mid-file end-seeds correlate with the desktop
  // refusing to display later content — healthy sessions have at most one,
  // at the very end)
  private open = new Set<string>();
  private buffer = '';
  private nextId = 1;
  private pending = new Map<number, PendingReq>();
  private starting: Promise<boolean> | null = null;

  async ensureStarted(): Promise<boolean> {
    if (this.child) return true;
    if (this.starting) return this.starting;
    this.starting = new Promise<boolean>((resolve) => {
      const binJs = dshBinJs();
      if (!binJs) {
        resolve(false);
        return;
      }
      try {
        // real node required — dsh fingerprint-rejects the electron runtime.
        // bare 'node' resolves via PATH (the npm shim's existence implies it).
        this.child = spawn('node', [binJs, '--profile', 'acp'], {
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
          env: { ...process.env },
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
      // stderr carries diagnostic noise but must be consumed — windows pipes
      // deadlock at ~128KB unread (the devin lesson)
      child.stderr?.on('data', () => {});
      child.on('error', () => this.onDead());
      child.on('close', () => this.onDead());
      this.request('initialize', {
        protocolVersion: 1,
        clientCapabilities: {},
        clientInfo: { name: 'trigger-panel', version: '0.2' },
      }, 15000)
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
      p.reject(new Error('dsh acp 进程退出'));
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
    while ((idx = this.buffer.indexOf(String.fromCharCode(10))) >= 0) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (!line) continue;
      let msg: JsonRpcMsg;
      try {
        msg = JSON.parse(line) as JsonRpcMsg;
      } catch {
        continue;
      }
      if (msg.id !== undefined && (msg.result !== undefined || msg.error !== undefined)) {
        const p = this.pending.get(Number(msg.id));
        if (p) {
          this.pending.delete(Number(msg.id));
          clearTimeout(p.timer);
          if (msg.error) p.reject(new Error(msg.error.message ?? 'acp error'));
          else p.resolve(msg.result);
        }
      } else if (msg.method === 'session/request_permission') {
        // reverse request — MUST answer or the tool call hangs forever (devin lesson).
        // auto-approve: pick the first allow-ish option like the devin client does.
        const pp = (msg.params ?? {}) as { options?: Array<{ id?: string; kind?: string }> };
        const opts = Array.isArray(pp.options) ? pp.options : [];
        const allow = opts.find((o) => /allow|always/i.test(`${o.kind} ${o.id}`)) ?? opts[0];
        this.respondRaw(msg.id as number, { outcome: { optionId: allow?.id, outcome: 'selected' } });
      } else if (msg.method) {
        this.emit('notification', { method: msg.method, params: (msg.params ?? {}) as Record<string, unknown> } as DshAcpNotification);
      }
    }
  }

  private respondRaw(id: number | string, result: unknown): void {
    try {
      this.child?.stdin?.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + String.fromCharCode(10));
    } catch {
      // best effort
    }
  }

  private request(method: string, params: unknown, timeoutMs = 30000): Promise<unknown> {
    if (!this.child?.stdin) return Promise.reject(new Error('dsh acp 未启动'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method} 超时`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        this.child!.stdin!.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + String.fromCharCode(10));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  async sessionResume(sessionId: string, cwd: string): Promise<{ ok: boolean; error?: string }> {
    if (this.open.has(sessionId)) return { ok: true };
    try {
      await this.request('session/resume', { sessionId, cwd, mcpServers: [] }, 25000);
      this.open.add(sessionId);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  async sessionNew(cwd: string): Promise<{ ok: boolean; sessionId?: string; error?: string }> {
    try {
      const res = (await this.request('session/new', { cwd, mcpServers: [] }, 25000)) as { sessionId?: string } | undefined;
      if (res?.sessionId) this.open.add(res.sessionId);
      return res?.sessionId ? { ok: true, sessionId: res.sessionId } : { ok: false, error: 'no sessionId in response' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** prompt resolves when the turn COMPLETES (stopReason) — the resolution itself
   *  is the completion signal, so give it a generous timeout (deepseek reasoning
   *  on big contexts can run minutes) */
  async sessionPrompt(sessionId: string, text: string): Promise<{ ok: boolean; stopReason?: string; error?: string }> {
    try {
      const res = (await this.request('session/prompt', {
        sessionId,
        prompt: [{ type: 'text', text }],
      }, 30 * 60 * 1000)) as { stopReason?: string } | undefined;
      return { ok: true, stopReason: res?.stopReason };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  async sessionClose(sessionId: string): Promise<void> {
    this.open.delete(sessionId);
    try {
      await this.request('session/close', { sessionId }, 8000);
      console.error('[dsh-acp] close ok:', sessionId.slice(0, 20));
    } catch (err) {
      // best effort — releasing the desktop lock is a courtesy, not a requirement
      console.error('[dsh-acp] close FAILED:', sessionId.slice(0, 20), err instanceof Error ? err.message : String(err));
    }
  }

  /** close everything open — called at run end so the desktop can open the
   *  sessions. one end-seed at file end matches the healthy desktop pattern;
   *  per-turn closes pepper mid-file end-seeds which the desktop display
   *  apparently cannot reconcile. */
  async closeAll(): Promise<void> {
    const ids = [...this.open];
    console.error('[dsh-acp] closeAll firing, open count:', ids.length);
    for (const id of ids) await this.sessionClose(id);
  }

  kill(): void {
    this.onDead();
  }
}

let singleton: DshAcpClient | null = null;
export function getDshAcp(): DshAcpClient {
  if (!singleton) singleton = new DshAcpClient();
  return singleton;
}
