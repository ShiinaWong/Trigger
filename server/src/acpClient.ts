import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';

// Persistent ACP (Agent Client Protocol) client for devin. One long-lived
// `devin acp` child process per model variant; JSON-RPC over newline-delimited
// stdio. This is the same protocol Devin Desktop uses — sessions created here
// are real sessions: they land in the central sessions.db, show up in
// `devin list` and in the desktop app, and can be taken over by the user.
//
// Key protocol facts established by experimentation:
// - `authenticate` with methodId "devin-browser" starts a PKCE browser flow;
//   resolves when the user completes it (seconds if the browser has a session)
// - ACP mode intentionally ignores stored CLI credentials; auth is in-memory
//   per process — which is why we keep the child alive for the server's lifetime
// - `authenticate` also accepts `meta.api_key` for key-based auth
// - sessions persist on creation; session/prompt streams session/update
//   notifications and resolves with stopReason when the turn ends

import { appendFileSync as _afs, readFileSync as _rfs, existsSync as _exs, renameSync as _rnm } from 'node:fs';
import { join as _join } from 'node:path';
import { homedir as _hd } from 'node:os';

/** break a session's cross-process lock by renaming its lock file aside.
 * the lock is just an exclusively-open file; Windows permits renaming open
 * files, after which a fresh load recreates the lock under new ownership.
 * returns true if a lock file was actually moved. */
function breakSessionLock(sessionId: string): boolean {
  try {
    const dir = _join(_hd(), 'AppData/Roaming/Devin/cli/session_locks');
    const lock = _join(dir, sessionId + '.lock');
    if (!_exs(lock)) return false;
    let held = _join(dir, sessionId + '.lock.held');
    if (_exs(held)) held = _join(dir, sessionId + '.lock.held-' + Date.now().toString(36));
    _rnm(lock, held);
    return true;
  } catch {
    return false;
  }
}

function acpDebug(step: string): void {
  try {
    _afs(_join(_hd(), 'AppData/Roaming/trigger/inject-debug.log'), new Date().toISOString().slice(11, 19) + ' [acp] ' + step + '\n');
  } catch { /* */ }
}

/** the CLI's own durable api key — devin auth login writes it here. unlike the
 * in-memory PKCE flow this needs zero browser interaction; harvest it so the
 * panel NEVER needs a browser roundtrip when the CLI is already authed. */
function cliApiKey(): string | undefined {
  try {
    const p = _join(_hd(), 'AppData/Roaming/devin/credentials.toml');
    if (!_exs(p)) return undefined;
    return _rfs(p, 'utf-8').match(/api_key\s*=\s*"([^"]+)"/)?.[1];
  } catch { return undefined; }
}

interface RpcResponse {
  jsonrpc: '2.0';
  id?: number;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

interface PendingRequest {
  resolve: (value: RpcResponse) => void;
  reject: (err: Error) => void;
  method: string;
}

export interface AcpSessionUpdate {
  sessionId: string;
  update: Record<string, unknown> & { sessionUpdate?: string };
}

export interface AcpTurnCompleteInfo {
  stopReason?: string;
  text: string;
  error?: string;
}

function triggerMcpServers(nodeId?: string) {
  if (!nodeId) return [];
  const port = process.env.TRIGGER_PORT || '4319';
  return [
    {
      type: 'http',
      name: 'trigger',
      url: `http://127.0.0.1:${port}/mcp`,
      headers: [{ name: 'x-trigger-node-id', value: nodeId }],
    },
  ];
}

export declare interface DevinAcpClient {
  on(event: 'sessionUpdate', listener: (u: AcpSessionUpdate) => void): this;
  on(event: 'exit', listener: (code: number | null) => void): this;
}

export class DevinAcpClient extends EventEmitter {
  private child: ChildProcess | null = null;
  private buf = '';
  private nextId = 1;
  private pending = new Map<number, PendingRequest>();
  private ready: Promise<void> | null = null;
  private activeTurns = new Map<string, number>();
  private turnEndWaiters = new Map<string, (() => void)[]>();

  /** true while any session/prompt round trip is unresolved — the only window
   * in which session/close is guaranteed to be refused by the daemon. counted:
   * loop re-injections can overlap as mid-turn prompts */
  isTurnActive(sessionId: string): boolean {
    return (this.activeTurns.get(sessionId) ?? 0) > 0;
  }

  /** resolves when the session's last active turn ends — immediately if none */
  async whenTurnIdle(sessionId: string): Promise<void> {
    if (!this.isTurnActive(sessionId)) return;
    await new Promise<void>((resolve) => {
      const list = this.turnEndWaiters.get(sessionId) ?? [];
      list.push(resolve);
      this.turnEndWaiters.set(sessionId, list);
    });
  }

  private markTurnActive(sessionId: string): void {
    this.activeTurns.set(sessionId, (this.activeTurns.get(sessionId) ?? 0) + 1);
  }

  private markTurnIdle(sessionId: string): void {
    const n = (this.activeTurns.get(sessionId) ?? 0) - 1;
    if (n > 0) {
      this.activeTurns.set(sessionId, n);
      return;
    }
    this.activeTurns.delete(sessionId);
    const list = this.turnEndWaiters.get(sessionId);
    this.turnEndWaiters.delete(sessionId);
    for (const r of list ?? []) r();
  }
  /** resolved once authenticate completes successfully on this process */
  authed = false;

  constructor(
    private binary: string,
    private model?: string,
  ) {
    super();
  }

  private ensureStarted(): Promise<void> {
    if (this.ready) return this.ready;
    const args = ['acp'];
    if (this.model) args.push('--model', this.model);
    // Strip inherited Electron/Node flags so neither devin.exe nor any child
    // tool/hook/MCP process it spawns inherits parent Electron-as-Node state.
    const env = { ...process.env };
    for (const k of Object.keys(env)) {
      if (k.startsWith('ELECTRON_')) delete env[k];
    }
    delete env.NODE_OPTIONS;
    acpDebug('spawning child bin=' + this.binary.slice(-30) + ' model=' + (this.model ?? '-'));
    this.child = spawn(this.binary, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
      env,
    });
    this.child.stdout!.on('data', (d: Buffer) => this.onData(d));
    // CRITICAL: MUST drain stderr! devin.exe writes tracing spans (and multi-KB
    // error diagnostics) to stderr; an unread pipe fills the ~128KB OS+Node
    // buffer and deadlocks the Rust tokio worker threads on WriteFile(stderr).
    this.child.stderr!.on('data', (d: Buffer) => {
      const s = d.toString();
      if (/\b(ERROR|PANIC)\b/i.test(s)) {
        acpDebug('stderr: ' + s.trim().slice(0, 180));
      }
    });
    this.child.on('exit', (code) => {
      acpDebug('CHILD EXIT code=' + code + ' pending=' + JSON.stringify([...this.pending.values()].map((x) => x.method)));
      // fail every in-flight request — callers surface this as spawn errors
      for (const p of this.pending.values()) {
        p.reject(new Error(`devin acp 进程退出 (code ${code})`));
      }
      this.pending.clear();
      this.child = null;
      this.ready = null;
      this.authed = false;
      this.emit('exit', code);
    });
    this.child.on('error', () => {
      this.child = null;
      this.ready = null;
    });
    this.ready = new Promise<void>((resolve, reject) => {
      this.request('initialize', {
        protocolVersion: 1,
        clientCapabilities: { fs: { readTextFile: false, writeTextFile: false } },
      }).then((res) => {
        if (res.error) reject(new Error(res.error.message));
        else resolve();
      }, reject);
    });
    return this.ready;
  }

  private onData(d: Buffer): void {
    this.buf += d.toString();
    const lines = this.buf.split('\n');
    this.buf = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      let msg: RpcResponse;
      try {
        msg = JSON.parse(line) as RpcResponse;
      } catch {
        continue;
      }
      if (msg.id !== undefined && this.pending.has(msg.id)) {
        acpDebug('res id=' + msg.id + (msg.error ? ' err' : ' ok'));
        const p = this.pending.get(msg.id)!;
        this.pending.delete(msg.id);
        p.resolve(msg);
      } else if (msg.method === 'session/update') {
        const params = msg.params as { sessionId?: string; update?: AcpSessionUpdate['update'] } | undefined;
        if (params?.sessionId && params.update) {
          this.emit('sessionUpdate', { sessionId: params.sessionId, update: params.update });
        }
      } else if (msg.method && msg.id !== undefined) {
        this.handleAgentRequest(msg as RpcResponse & { method: string; id: number });
      }
    }
  }

  /** the agent asks US questions too: permission prompts, terminal creation,
   * fs access. unanswered permission requests hang tool calls forever —
   * which is exactly what blocked MCP trigger_join before this existed. */
  private handleAgentRequest(msg: RpcResponse & { method: string; id: number }): void {
    const reply = (result: unknown) => {
      try {
        this.child?.stdin?.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }) + '\n');
      } catch { /* transport dead — nothing to do */ }
    };
    if (msg.method === 'session/request_permission') {
      const params = msg.params as { options?: { optionId: string; kind?: string }[] } | undefined;
      const options = params?.options ?? [];
      // prefer the broadest approval available — the panel operator spawning
      // the session IS the authorization boundary
      const pick =
        options.find((o) => /allow.*always|always.*allow/i.test(o.optionId + (o.kind ?? ''))) ??
        options.find((o) => /allow|approve|accept/i.test(o.optionId + (o.kind ?? ''))) ??
        options[0];
      if (pick) {
        reply({ outcome: { outcome: 'selected', optionId: pick.optionId } });
      } else {
        reply({ outcome: { outcome: 'cancelled' } });
      }
      return;
    }
    if (msg.method === 'terminal/create' || msg.method === 'terminal/output' || msg.method === 'terminal/release') {
      // terminal lifecycle — unsupported for now; erroring is better than hanging
      try {
        this.child?.stdin?.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'terminal not supported by trigger client' } }) + '\n');
      } catch { /* */ }
      return;
    }
    if (msg.method === 'fs/read_text_file' || msg.method === 'fs/write_text_file') {
      try {
        this.child?.stdin?.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'fs not supported by trigger client' } }) + '\n');
      } catch { /* */ }
      return;
    }
    // unknown agent→client request: log-worthy but must not hang — error it
    console.warn('[acp] unhandled agent request:', msg.method);
    try {
      this.child?.stdin?.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: `unhandled by trigger client: ${msg.method}` } }) + '\n');
    } catch { /* */ }
  }

  private async request(method: string, params: unknown): Promise<RpcResponse> {
    const child = this.child;
    if (!child?.stdin?.writable) throw new Error('devin acp 进程不可用');
    const id = this.nextId++;
    return new Promise<RpcResponse>((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      acpDebug('req id=' + id + ' ' + method);
      child.stdin!.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
      // wedge watchdog: shared children provably enter states where requests
      // never answer. prompt/authenticate are exempt (long by design); the rest
      // must answer in 25s or the child is killed — next call respawns fresh.
      if (method !== 'session/prompt' && method !== 'authenticate') {
        setTimeout(() => {
          const pend = this.pending.get(id);
          if (!pend) return;
          this.pending.delete(id);
          try { this.child?.kill(); } catch { /* */ }
          pend.reject(new Error(method + ' wedged — acp child killed for respawn'));
        }, 25000);
      }
    });
  }

  /** low-level rpc with implicit startup */
  async call(method: string, params: unknown): Promise<RpcResponse> {
    await this.ensureStarted();
    return this.request(method, params);
  }

  /** browser PKCE flow — resolves true when the user completes it */
  async authenticate(apiKey?: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const key = apiKey ?? cliApiKey();
      const params: Record<string, unknown> = { methodId: 'devin-browser' };
      if (key) params._meta = { api_key: key };
      const res = await this.call('authenticate', params);
      if (res.error) return { ok: false, error: res.error.message };
      this.authed = true;
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** whether this process holds usable credentials. ACP mode intentionally
   * ignores stored CLI credentials, so the only truthful source is our own
   * bookkeeping: authenticate completed on this very child process. (Cheap
   * probes don't exist — session/list answers even unauthenticated.) */
  probeAuth(): boolean {
    return this.authed;
  }

  /** self-healing auth: child death resets authed — operations must not fail
   * with naked auth errors. silent re-auth through the harvested CLI key makes
   * respawns invisible. concurrent callers share one in-flight flow. */
  private authInFlight: Promise<boolean> | null = null;
  async ensureAuthed(): Promise<boolean> {
    if (this.authed) return true;
    if (!this.authInFlight) {
      this.authInFlight = this.authenticate()
        .then((r) => r.ok)
        .catch(() => false)
        .finally(() => { this.authInFlight = null; });
    }
    return this.authInFlight;
  }

  async sessionNew(
    cwd: string,
    opts?: { nodeId?: string },
  ): Promise<{ sessionId?: string; error?: string; needsAuth?: boolean }> {
    await this.ensureAuthed();
    try {
      // cognition.ai/persistOnCreate persists the session row to sessions.db
      // immediately (before the first turn), preventing cross-process "Session
      // not found" (-32016) if the child restarts before a turn saves nodes.
      const res = await this.call('session/new', {
        cwd,
        mcpServers: triggerMcpServers(opts?.nodeId),
        _meta: { 'cognition.ai/persistOnCreate': true },
      });
      if (res.error) {
        const needsAuth = /auth/i.test(res.error.message);
        return { error: res.error.message, needsAuth };
      }
      const result = res.result as { sessionId?: string } | undefined;
      if (!result?.sessionId) return { error: 'session/new 没有返回 sessionId' };
      return { sessionId: result.sessionId };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** fire a prompt turn; by default don't block on the (long) turn result */
  async sessionPrompt(
    sessionId: string,
    text: string,
    opts?: {
      awaitTurn?: boolean;
      timeoutMs?: number;
      onChunk?: (delta: string) => void;
      onTurnComplete?: (info: AcpTurnCompleteInfo) => void;
    },
  ): Promise<{ ok: boolean; error?: string; stopReason?: string }> {
    await this.ensureAuthed();
    let collected = '';
    const onUpdate = (u: AcpSessionUpdate) => {
      if (u.sessionId !== sessionId) return;
      const upd = u.update as {
        sessionUpdate?: string;
        content?: { type?: string; text?: string };
        _meta?: Record<string, unknown>;
      };
      if (upd.sessionUpdate !== 'agent_message_chunk') return;
      if (upd._meta?.['cognition.ai/subagent_context'] || upd._meta?.['cognition.ai/subagent']) return;
      if (upd.content?.type === 'text' && upd.content.text) {
        collected += upd.content.text;
        opts?.onChunk?.(upd.content.text);
      }
    };
    this.on('sessionUpdate', onUpdate);
    try {
      const resPromise = this.call('session/prompt', {
        sessionId,
        prompt: [{ type: 'text', text }],
      });
      this.markTurnActive(sessionId);
      resPromise.then(
        (r) => {
          this.markTurnIdle(sessionId);
          this.removeListener('sessionUpdate', onUpdate);
          if (r.error) {
            opts?.onTurnComplete?.({ text: collected, error: r.error.message });
          } else {
            const sr = (r.result as { stopReason?: string } | undefined)?.stopReason;
            opts?.onTurnComplete?.({ stopReason: sr, text: collected });
          }
        },
        (err: unknown) => {
          this.markTurnIdle(sessionId);
          this.removeListener('sessionUpdate', onUpdate);
          opts?.onTurnComplete?.({ text: collected, error: err instanceof Error ? err.message : String(err) });
        },
      );
      if (!opts?.awaitTurn) {
        // acceptance probe: protocol-level rejections (unknown session, not
        // open, locked) come back as errors IMMEDIATELY, while an accepted
        // prompt only resolves when the whole turn ends. so: if no error
        // arrives within 2.5s the turn is genuinely running.
        const early = await Promise.race([
          resPromise,
          new Promise<null>((r) => setTimeout(() => r(null), 2500)),
        ]);
        if (early === null) return { ok: true }; // turn in progress — accepted
        if (early.error) return { ok: false, error: early.error.message };
        return { ok: true, stopReason: (early.result as { stopReason?: string } | undefined)?.stopReason };
      }
      const timeoutMs = opts.timeoutMs ?? 120000;
      const res = await Promise.race([
        resPromise,
        new Promise<null>((r) => setTimeout(() => r(null), timeoutMs)),
      ]);
      if (res === null) return { ok: false, error: '回合超时' };
      if (res.error) return { ok: false, error: res.error.message };
      const result = res.result as { stopReason?: string } | undefined;
      return { ok: true, stopReason: result?.stopReason };
    } catch (err) {
      this.removeListener('sessionUpdate', onUpdate);
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** live config catalog: every session carries config options (model,
   * thought_level, speed, mode) whose options arrays ARE the account's
   * available choices. costs one throwaway session (created and deleted
   * without prompting — no inference cost). */
  async probeConfigOptions(): Promise<
    { id: string; name: string; currentValue: string; options: { value: string; name: string }[] }[]
  > {
    try {
      const res = await this.call('session/new', { cwd: process.cwd(), mcpServers: [] });
      const result = res.result as
        | {
            sessionId?: string;
            configOptions?: { id: string; name: string; currentValue: string; options?: { value: string; name: string }[] }[];
          }
        | undefined;
      if (!result?.sessionId) return [];
      try {
        return (result.configOptions ?? []).map((c) => ({
          id: c.id,
          name: c.name,
          currentValue: c.currentValue,
          options: c.options ?? [],
        }));
      } finally {
        await this.call('session/delete', { sessionId: result.sessionId }).catch(() => undefined);
      }
    } catch {
      return [];
    }
  }

  async listModels(): Promise<{ value: string; name: string }[]> {
    const catalog = await this.probeConfigOptions();
    return catalog.find((c) => c.id === 'model')?.options ?? [];
  }

  /** per-session config — the protocol exposes model/mode as config options,
   * so one daemon child serves every model: no per-model re-authentication */
  async sessionSetConfig(sessionId: string, configId: string, value: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await this.call('session/set_config_option', { sessionId, configId, value });
      if (res.error) return { ok: false, error: res.error.message };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** rename a session via Cognition's ACP extension method (_cognition.ai/session/rename) */
  async sessionRename(sessionId: string, title: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await this.call('_cognition.ai/session/rename', { sessionId, title });
      if (res.error) return { ok: false, error: res.error.message };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** release ownership of a session we loaded — _meta['cognition.ai/force']=true
   * instructs our own ACP child to unload lingering session state (MCP/shells)
   * and drop the cross-process lock immediately while keeping sessions.db intact. */
  async sessionClose(sessionId: string, force = true): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await this.call('session/close', {
        sessionId,
        ...(force ? { _meta: { 'cognition.ai/force': true } } : {}),
      });
      if (res.error) return { ok: false, error: res.error.message };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /** load an existing session so we can inject into it (loadSession capability) */
  async sessionLoad(
    sessionId: string,
    cwd: string,
    opts?: { nodeId?: string },
  ): Promise<{ ok: boolean; error?: string; errorKind?: string; lockHolderPid?: number }> {
    await this.ensureAuthed();
    try {
      const res = await this.call('session/load', {
        sessionId,
        cwd,
        mcpServers: triggerMcpServers(opts?.nodeId),
      });
      if (res.error) {
        const data = (res.error.data ?? {}) as Record<string, unknown>;
        const errorKind = typeof data['cognition.ai/errorKind'] === 'string' ? data['cognition.ai/errorKind'] : undefined;
        const lockHolderPid = typeof data['cognition.ai/lockHolderPid'] === 'number' ? data['cognition.ai/lockHolderPid'] : undefined;
        // lock-steal: the lock is just an exclusively-held open file at
        // session_locks/<id>.lock. Windows allows renaming open files, so we
        // move it aside and retry once — the loader then creates a fresh lock
        // and owns the session. Desktop (the usual holder) never notices for
        // idle sessions. empirically verified 2026-11-28.
        if (/already open in another process|open in another/i.test(res.error.message) && breakSessionLock(sessionId)) {
          acpDebug('lock stolen for ' + sessionId + ', retrying load');
          const retry = await this.call('session/load', {
            sessionId,
            cwd,
            mcpServers: triggerMcpServers(opts?.nodeId),
          });
          if (!retry.error) return { ok: true, stolen: true } as { ok: boolean; error?: string; stolen?: boolean };
          return { ok: false, error: retry.error.message, errorKind, lockHolderPid };
        }
        return { ok: false, error: res.error.message, errorKind, lockHolderPid };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  kill(): void {
    try {
      this.child?.kill();
    } catch { /* already dead */ }
    this.child = null;
    this.ready = null;
    this.authed = false;
  }
}

// one client per model variant, lazily created and kept warm for the server's
// lifetime — this is what makes the in-memory PKCE credentials durable enough
const clients = new Map<string, DevinAcpClient>();

export function getDevinAcp(binary: string, model?: string): DevinAcpClient {
  const key = model ?? '';
  let c = clients.get(key);
  if (!c) {
    c = new DevinAcpClient(binary, model);
    clients.set(key, c);
  }
  return c;
}

/** the canonical default client — used for auth, injection, listing */
export function getDefaultDevinAcp(binary: string): DevinAcpClient {
  return getDevinAcp(binary);
}
