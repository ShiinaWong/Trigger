import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';

// The inbox bridge sits between the flow engine and the MCP endpoint.
//
// Engine side: when an edge fires into a session node, a task is enqueued and
// the engine awaits completion. MCP side: the agent inside the session picks
// tasks up and reports completion — crucially, trigger_done's *response*
// carries the next queued task, so a session chains through the whole flow
// with zero polling and zero extra turns.

export interface InboxTask {
  id: string;
  nodeId: string;
  runId: string;
  text: string;
  enqueuedAt: number;
}

export interface DoneReport {
  trigger?: string;
  summary?: string;
  output?: string;
}

interface PendingExecution {
  nodeId: string;
  runId: string;
  resolve: (report: DoneReport) => void;
  reject: (err: Error) => void;
  timeout: NodeJS.Timeout;
}

// pairing: short code -> nodeId, for binding an MCP caller to a specific node
interface Pairing {
  code: string;
  nodeId: string;
  createdAt: number;
}

export class InboxBridge extends EventEmitter {
  /** nodeId -> queued tasks waiting for the agent */
  private queues = new Map<string, InboxTask[]>();
  /** nodeId -> the execution currently waiting for the agent's done-report */
  private pending = new Map<string, PendingExecution>();
  /** pairingCode -> nodeId */
  private pairings = new Map<string, Pairing>();
  /** nodeId -> mcp caller identity that has bound to it */
  private bindings = new Map<string, { clientLabel: string; boundAt: number }>();
  /** nodeId -> number of agents currently long-polling in awaitTask */
  private awaiterCount = new Map<string, number>();

  hasAwaiter(nodeId: string): boolean {
    return (this.awaiterCount.get(nodeId) ?? 0) > 0;
  }

  // ---------- pairing & binding (MCP side) ----------

  createPairing(nodeId: string): string {
    // drop stale pairings for this node
    for (const [code, p] of this.pairings) {
      if (p.nodeId === nodeId) this.pairings.delete(code);
    }
    const code = randomUUID().slice(0, 4).toUpperCase();
    this.pairings.set(code, { code, nodeId, createdAt: Date.now() });
    return code;
  }

  /** bind an MCP caller to a node. Without a code, creates a floating node — the panel picks it up. */
  join(opts: { code?: string; label?: string }): { nodeId?: string; created?: boolean; error?: string } {
    if (opts.code) {
      const pairing = this.pairings.get(opts.code.toUpperCase());
      if (!pairing) return { error: `配对码 ${opts.code} 不存在或已过期（在面板上右键节点重新生成）` };
      this.bindings.set(pairing.nodeId, { clientLabel: opts.label ?? 'agent', boundAt: Date.now() });
      this.emit('bound', { nodeId: pairing.nodeId, label: opts.label });
      return { nodeId: pairing.nodeId };
    }
    // self-registration: `/trigger create` — a new unbound node appears in the panel
    const nodeId = `mcp-${randomUUID().slice(0, 8)}`;
    this.bindings.set(nodeId, { clientLabel: opts.label ?? 'agent', boundAt: Date.now() });
    this.emit('self-created', { nodeId, label: opts.label ?? 'MCP agent' });
    return { nodeId, created: true };
  }

  isBound(nodeId: string): boolean {
    return this.bindings.has(nodeId);
  }

  /** pre-bind a node when session identity is carried natively by transport headers */
  bindNode(nodeId: string, clientLabel = 'acp-auto'): void {
    if (!this.bindings.has(nodeId)) {
      this.bindings.set(nodeId, { clientLabel, boundAt: Date.now() });
      this.emit('bound', { nodeId, label: clientLabel });
    }
  }

  bindingInfo(nodeId: string) {
    return this.bindings.get(nodeId);
  }

  // ---------- engine side ----------

  /** enqueue a task and wait for the agent to report completion */
  dispatch(nodeId: string, runId: string, text: string, timeoutMs: number): Promise<DoneReport> {
    const task: InboxTask = { id: randomUUID().slice(0, 8), nodeId, runId, text, enqueuedAt: Date.now() };
    const queue = this.queues.get(nodeId) ?? [];
    queue.push(task);
    this.queues.set(nodeId, queue);
    this.emit('task-enqueued', { nodeId, task });

    return new Promise<DoneReport>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pending.delete(nodeId);
        reject(new Error(`会话节点等待超时（${Math.round(timeoutMs / 60000)} 分钟无响应）`));
      }, timeoutMs);
      this.pending.set(nodeId, { nodeId, runId, resolve, reject, timeout });
    });
  }

  cancelNode(nodeId: string, reason: string) {
    const p = this.pending.get(nodeId);
    if (p) {
      clearTimeout(p.timeout);
      this.pending.delete(nodeId);
      p.reject(new Error(reason));
    }
  }

  peekQueue(nodeId: string): InboxTask[] {
    return [...(this.queues.get(nodeId) ?? [])];
  }

  /** take the oldest queued task without removing the rest */
  private shiftTask(nodeId: string): InboxTask | undefined {
    const queue = this.queues.get(nodeId);
    if (!queue || queue.length === 0) return undefined;
    const task = queue.shift();
    if (queue.length === 0) this.queues.delete(nodeId);
    return task;
  }

  // ---------- MCP side ----------

  /** agent finished its current task; resolve the engine, then hand back the next task if any.
   * CRITICAL race fix: the downstream edge only fires AFTER the engine processes
   * the resolve() above — milliseconds to seconds later. a synchronous queue check
   * here would virtually always see an empty queue and return idle, breaking the
   * chain: the agent is then relied upon to re-await voluntarily, which it does
   * unreliably (observed: empty turn-end, task rotting in the queue). instead we
   * hold the response open for a few seconds — the chained task almost always
   * arrives within that window, so the done-response itself carries the next
   * task and the session chains through the flow with zero agent initiative. */
  // protocol-driven nodes (antigravity bridge / codex protocol / dsh acp) are
  // completed exclusively by the engine's own driver — an MCP trigger_done
  // report mid-turn is ALWAYS a jump-the-gun misfire (probe-verified: agents
  // with legacy MCP context call trigger_done right after starting, resolving
  // the node EMPTY while the real turn is still running). reject with an
  // instructive error so the agent learns to stop calling.
  private protocolDrivenNodes = new Set<string>();
  markProtocolDriven(nodeId: string): void { this.protocolDrivenNodes.add(nodeId); }
  unmarkProtocolDriven(nodeId: string): void { this.protocolDrivenNodes.delete(nodeId); }

  async done(nodeId: string, report: DoneReport, graceMs = 8000): Promise<{ status: 'next-task'; task: InboxTask } | { status: 'idle' }> {
    if (this.protocolDrivenNodes.has(nodeId)) {
      throw new Error('本轮由面板协议直接驱动，严禁调用 trigger_done——继续完成你的任务，面板会自动检测回合结束。(trigger_done rejected: protocol-driven turn)');
    }
    const p = this.pending.get(nodeId);
    if (p) {
      clearTimeout(p.timeout);
      this.pending.delete(nodeId);
      p.resolve(report);
    }
    const immediate = this.shiftTask(nodeId);
    if (immediate) return { status: 'next-task', task: immediate };
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.removeListener('task-enqueued', onEnqueued);
        resolve({ status: 'idle' });
      }, graceMs);
      const onEnqueued = (ev: { nodeId: string; task: InboxTask }) => {
        if (ev.nodeId !== nodeId) return;
        const task = this.shiftTask(nodeId);
        if (!task) return;
        clearTimeout(timer);
        this.removeListener('task-enqueued', onEnqueued);
        resolve({ status: 'next-task', task });
      };
      this.on('task-enqueued', onEnqueued);
    });
  }

  /** drop one queued task (FIFO) — used after a successful wake injection that
   * already carried the task text, so the queued copy never double-delivers. */
  dropOneTask(nodeId: string): void {
    this.shiftTask(nodeId);
  }

  /** non-blocking inbox check (recovery when the chain broke and the session went idle) */
  check(nodeId: string): { status: 'next-task'; task: InboxTask } | { status: 'idle' } {
    const next = this.shiftTask(nodeId);
    if (next) return { status: 'next-task', task: next };
    return { status: 'idle' };
  }

  /**
   * server-held long-poll: resolves as soon as a task is enqueued for the
   * node, or after holdMs with 'again'. Agents that tolerate long tool calls
   * can loop on this for fully autonomous operation.
   */
  awaitTask(nodeId: string, holdMs: number): Promise<{ status: 'next-task'; task: InboxTask } | { status: 'again' }> {
    const immediate = this.shiftTask(nodeId);
    if (immediate) return Promise.resolve({ status: 'next-task', task: immediate });

    this.awaiterCount.set(nodeId, (this.awaiterCount.get(nodeId) ?? 0) + 1);
    const release = () => {
      this.awaiterCount.set(nodeId, Math.max(0, (this.awaiterCount.get(nodeId) ?? 1) - 1));
    };
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.removeListener('task-enqueued', onEnqueued);
        release();
        resolve({ status: 'again' });
      }, holdMs);
      const onEnqueued = (ev: { nodeId: string; task: InboxTask }) => {
        if (ev.nodeId !== nodeId) return;
        // claim it — but only if it's still queued (another waiter may have taken it)
        const task = this.shiftTask(nodeId);
        if (!task) return;
        clearTimeout(timer);
        this.removeListener('task-enqueued', onEnqueued);
        release();
        resolve({ status: 'next-task', task });
      };
      this.on('task-enqueued', onEnqueued);
    });
  }

  /** manual completion from the panel UI — the universal fallback */
  manualComplete(nodeId: string, report: DoneReport): boolean {
    const p = this.pending.get(nodeId);
    if (!p) return false;
    clearTimeout(p.timeout);
    this.pending.delete(nodeId);
    p.resolve(report);
    return true;
  }

  hasPending(nodeId: string): boolean {
    return this.pending.has(nodeId);
  }
}
