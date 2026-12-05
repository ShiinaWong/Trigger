import { randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

/** activity signature of a devin session from the central store — advances
 * whenever the holder's process writes anything (mid-turn streaming, turn
 * completion). WAL mode allows concurrent readers without copying the 5GB file. */
function probeDevinSessionActivity(sessionId: string): string | null {
  try {
    const dir = join(process.env.APPDATA ?? '', 'Devin', 'cli');
    const db = new DatabaseSync(join(dir, 'sessions.db'));
    const row = db.prepare('SELECT last_activity_at, main_chain_id FROM sessions WHERE id = ?').get(sessionId) as
      | { last_activity_at: number; main_chain_id: number }
      | undefined;
    db.close();
    if (!row) return null;
    return `${row.last_activity_at}:${row.main_chain_id}`;
  } catch {
    return null;
  }
}
import type {
  AgentNode,
  AdapterKind,
  FlowEdge,
  Graph,
  RunEvent,
  RunState,
} from './types.js';
import { mockAdapter } from './adapters/mock.js';
import { makeCliAdapter, shellAdapter } from './adapters/cli.js';
import { observerAdapter } from './adapters/observer.js';
import { buildTriggerPreamble, parseTriggers } from './triggers.js';
import { appendOutputRecord } from './store.js';
import { InboxBridge } from './inbox.js';
import { injectIntoDevinSession, releaseDevinSession, spawnVendorSession } from './spawn.js';
import { getCodexAppServer, releaseCodexWriters } from './codexAppServer.js';
import { getDshAcp } from './dshAcpClient.js';
import { driveAntigravityTurn, readAgyLatestOutput } from './antigravityDriver.js';
import { dshVendor } from './vendors/dsh.js';

async function resolveDshSessionCwd(sessionId: string): Promise<string | undefined> {
  try {
    const sess = (await dshVendor.listSessions()).find((s) => s.sessionId === sessionId || `session-${s.sessionId}` === sessionId);
    return sess?.cwd;
  } catch {
    return undefined;
  }
}
import { codexVendor } from './vendors/codex.js';
import type { SessionBinding } from './types.js';
import { runVendorHeadless } from './vendors/headless.js';

export const adapters = {
  mock: mockAdapter,
  claude: makeCliAdapter('claude'),
  codex: makeCliAdapter('codex'),
  gemini: makeCliAdapter('gemini'),
  shell: shellAdapter,
  observer: observerAdapter,
} as const;

// ---------------- template interpolation ----------------

export function interpolate(template: string, ctx: {
  input: string;
  nodes: Record<string, { output: string; triggers: string[] }>;
}): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, expr: string) => {
    if (expr === 'input') return ctx.input;
    const m = expr.match(/^nodes\.([\w-]+)\.(output|triggers)$/);
    if (m) {
      const nr = ctx.nodes[m[1]];
      if (!nr) return '';
      return m[2] === 'output' ? nr.output : nr.triggers.join(',');
    }
    return '';
  });
}

// ---------------- condition evaluation ----------------

function evalCondition(expr: string, scope: {
  output: string;
  triggers: string[];
  input: string;
  nodes: Record<string, { output: string; triggers: string[] }>;
}): boolean {
  try {
    // Graph authors write these expressions themselves; evaluated locally.
    const fn = new Function('output', 'triggers', 'input', 'nodes', `"use strict"; return (${expr});`);
    return Boolean(fn(scope.output, scope.triggers, scope.input, scope.nodes));
  } catch {
    return false;
  }
}

// ---------------- engine ----------------

/** is this node part of a directed cycle? (DFS — can we get back to it?) */
function nodeInCycle(graph: Graph, nodeId: string): boolean {
  const adj = new Map<string, string[]>();
  for (const e of graph.edges) {
    if (!adj.has(e.source)) adj.set(e.source, []);
    adj.get(e.source)!.push(e.target);
  }
  const stack = [...(adj.get(nodeId) ?? [])];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur === nodeId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...(adj.get(cur) ?? []));
  }
  return false;
}

interface RunEntry {
  state: RunState;
  abort: AbortController;
  graph: Graph;
  /** in-flight node executions */
  active: Set<Promise<void>>;
  /** join-node arming: targetId -> set of sourceIds that have fired since target last ran */
  armed: Map<string, Set<string>>;
  /** upstream-output consumption: nodeId -> (sourceId -> upstream visit count already injected) */
  consumed: Map<string, Record<string, number>>;
}

export class FlowEngine extends EventEmitter {
  private runs = new Map<string, RunEntry>();
  readonly inbox = new InboxBridge();

  /** user-action audit trail — manual completions and similar panel-side
   * interventions must be visible in the run event log, otherwise the event
   * stream reads as if the node completed itself (postmortem 2026-12-04:
   * "脱钩" confusion was invisible until transcript forensics) */
  audit(nodeId: string, message: string): void {
    for (const r of this.runs.values()) {
      const nr = r.state.nodes[nodeId];
      if (!nr) continue;
      const node = r.graph.nodes.find((n) => n.id === nodeId);
      this.log(r.state, 'node-start', nodeId, undefined, `「${node?.label ?? nodeId}」${message}`);
      this.emitUpdate(r.state);
    }
  }

  /** live tail of a node in any active run — manual-completion backfill source */
  latestTail(nodeId: string): string {
    for (const r of this.runs.values()) {
      const nr = r.state.nodes[nodeId];
      if (nr?.tail) return nr.tail;
    }
    return '';
  }

  getRun(id: string): RunState | undefined {
    return this.runs.get(id)?.state;
  }

  listRuns(): RunState[] {
    return [...this.runs.values()].map((r) => r.state);
  }

  stopRun(id: string): boolean {
    const r = this.runs.get(id);
    if (!r || r.state.status !== 'running') return false;
    r.abort.abort();
    return true;
  }

  async startRun(graph: Graph, input: string): Promise<RunState> {
    const state: RunState = {
      id: randomUUID().slice(0, 8),
      graphId: graph.id,
      graphName: graph.name,
      input,
      status: 'running',
      nodes: {},
      steps: 0,
      startedAt: Date.now(),
      events: [],
    };
    for (const n of graph.nodes) {
      state.nodes[n.id] = {
        nodeId: n.id,
        status: 'idle',
        visits: 0,
        output: '',
        triggers: [],
        tail: '',
      };
    }
    const entry: RunEntry = {
      state,
      abort: new AbortController(),
      graph,
      active: new Set(),
      armed: new Map(),
      consumed: new Map(),
    };
    this.runs.set(state.id, entry);

    this.log(state, 'run-start', undefined, undefined, `运行开始：${graph.name}`);
    this.emitUpdate(state);

    void this.execute(entry).catch((err) => {
      this.log(state, 'run-end', undefined, undefined, `运行异常终止: ${err instanceof Error ? err.message : String(err)}`);
      if (state.status === 'running') {
        state.status = 'failed';
        state.endedAt = Date.now();
      }
      this.emitUpdate(state);
    });

    return state;
  }

  private emitUpdate(state: RunState) {
    this.emit('update', state);
  }

  private log(state: RunState, kind: RunEvent['kind'], nodeId: string | undefined, edgeId: string | undefined, message: string) {
    state.events.push({ ts: Date.now(), kind, nodeId, edgeId, message });
    if (state.events.length > 500) state.events.splice(0, state.events.length - 500);
  }

  private nodeScope(state: RunState) {
    const scope: Record<string, { output: string; triggers: string[] }> = {};
    for (const [id, nr] of Object.entries(state.nodes)) {
      scope[id] = { output: nr.output, triggers: nr.triggers };
    }
    return scope;
  }

  private track(entry: RunEntry, p: Promise<void>) {
    entry.active.add(p);
    p.finally(() => entry.active.delete(p));
  }

  /** Wait until no node execution is in flight anywhere in the graph. */
  private async waitForQuiescence(entry: RunEntry): Promise<void> {
    while (entry.active.size > 0) {
      await Promise.race([...entry.active]).catch(() => undefined);
      // yield so newly scheduled work can register before we re-check
      await new Promise((r) => setTimeout(r, 20));
    }
  }

  private async execute(entry: RunEntry): Promise<void> {
    const { graph, state } = entry;

    const inDegree = new Map<string, number>();
    for (const n of graph.nodes) inDegree.set(n.id, 0);
    for (const e of graph.edges) inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);

    // seed: explicit start nodes, plus in-degree-0 nodes as a convenience
    const seeds = graph.nodes.filter((n) => n.start || (inDegree.get(n.id) ?? 0) === 0);
    if (seeds.length === 0) {
      this.log(state, 'run-end', undefined, undefined, '图中没有起始节点（勾选节点的「起始节点」或留一个无入边节点）');
      state.status = 'failed';
      state.endedAt = Date.now();
      this.emitUpdate(state);
      return;
    }
    for (const n of seeds) {
      this.track(entry, this.runNode(entry, n));
    }

    await this.waitForQuiescence(entry);

    // release dsh writer locks — sessions were kept open across turns to avoid
    // mid-file end-seed events (desktop display corruption); one close per
    // session here writes a single end-seed at file end, the healthy pattern.
    void getDshAcp().closeAll();
    // codex writers release the same way — except the protocol has no release
    // method at all, so connection death is the release (auto-respawn next run).
    // only when no other run is still active — killing the shared singleton
    // mid-flight would murder their turns too
    const anyOtherRunning = [...this.runs.values()].some((x) => x !== entry && x.state.status === 'running');
    if (!anyOtherRunning) releaseCodexWriters();

    if (state.status === 'running') {
      const waitingJoins = [...entry.armed.entries()].filter(([, s]) => s.size > 0);
      for (const [targetId, sources] of waitingJoins) {
        const label = graph.nodes.find((n) => n.id === targetId)?.label ?? targetId;
        this.log(state, 'run-end', targetId, undefined, `join 节点「${label}」仍有 ${sources.size} 个分支到位但未满员，流已静止`);
      }
      state.status = entry.abort.signal.aborted ? 'stopped' : 'done';
      state.endedAt = Date.now();
      this.log(state, 'run-end', undefined, undefined, `运行结束 (${state.status})，共 ${state.steps} 步`);
      this.emitUpdate(state);
    }
  }

  /** Entry point for firing a node, honoring join semantics. */
  private triggerTarget(entry: RunEntry, target: AgentNode, sourceId: string, edgeId: string) {
    const { graph, state } = entry;

    if (target.join !== 'all') {
      this.track(entry, this.runNode(entry, target));
      return;
    }

    // join='all': collect one firing per distinct source until the full set arrives
    let armSet = entry.armed.get(target.id);
    if (!armSet) {
      armSet = new Set();
      entry.armed.set(target.id, armSet);
    }
    armSet.add(sourceId);

    const requiredSources = new Set(graph.edges.filter((e) => e.target === target.id).map((e) => e.source));
    const missing = [...requiredSources].filter((s) => !armSet!.has(s));
    if (missing.length === 0) {
      armSet.clear();
      this.log(state, 'edge-fire', target.id, edgeId, `join 节点「${target.label}」所有 ${requiredSources.size} 个上游分支已到位，触发`);
      this.emitUpdate(state);
      this.track(entry, this.runNode(entry, target));
    } else {
      const missingLabels = missing.map((id) => graph.nodes.find((n) => n.id === id)?.label ?? id).join('、');
      this.log(state, 'edge-arm', target.id, edgeId, `join 节点「${target.label}」已收到「${graph.nodes.find((n) => n.id === sourceId)?.label ?? sourceId}」，等待：${missingLabels}`);
      this.emitUpdate(state);
    }
  }

  private async runNode(entry: RunEntry, node: AgentNode): Promise<void> {
    const { graph, state, abort } = entry;
    const nr = state.nodes[node.id];
    const rawMaxVisits = graph.maxVisitsPerNode ?? 10;
    const rawMaxSteps = graph.maxTotalSteps ?? 100;
    const maxVisits = rawMaxVisits <= 0 ? Number.MAX_SAFE_INTEGER : rawMaxVisits;
    const maxSteps = rawMaxSteps <= 0 ? Number.MAX_SAFE_INTEGER : rawMaxSteps;

    // ---- guards: everything up to the first await is atomic in JS ----
    if (abort.signal.aborted) return;
    if (state.status !== 'running') return;
    if (state.steps >= maxSteps) {
      this.log(state, 'edge-skip', node.id, undefined, `总步数达到上限 ${maxSteps}，跳过「${node.label}」（循环保护）`);
      this.emitUpdate(state);
      return;
    }
    if (nr.visits >= maxVisits) {
      this.log(state, 'edge-skip', node.id, undefined, `「${node.label}」达到单节点次数上限 ${maxVisits}，跳过（循环保护）`);
      this.emitUpdate(state);
      return;
    }
    if (nr.status === 'running') {
      this.log(state, 'edge-skip', node.id, undefined, `「${node.label}」正在运行中，忽略重复触发`);
      this.emitUpdate(state);
      return;
    }

    nr.visits += 1;
    state.steps += 1;
    nr.status = 'running';
    nr.startedAt = Date.now();
    nr.endedAt = undefined;
    nr.error = undefined;
    nr.triggers = [];
    nr.tail = '';
    const visit = nr.visits;
    this.log(state, 'node-start', node.id, undefined, `「${node.label}」开始执行 (第 ${visit} 次)`);
    this.emitUpdate(state);

    // trigger-aware prompt: outgoing trigger edges teach the agent its options
    const outgoingTriggerEdges = graph.edges.filter((e) => e.source === node.id && e.on.startsWith('trigger:'));
    const labelOf = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;
    const preamble = buildTriggerPreamble(
      outgoingTriggerEdges.map((e) => ({
        name: e.on.slice('trigger:'.length),
        targetLabel: labelOf(e.target),
        edgeLabel: e.label,
      })),
    );

    const scope = this.nodeScope(state);
    const bodyPrompt = interpolate(node.promptTemplate, { input: state.input, nodes: scope });

    // 箭头 = 信息流：自动把上游节点的最新产出注入本次任务文本。
    // 只注入“自本节点上次消费以来新产生”的输出（按上游 visit 计数去重），
    // 模板里手动写了 {{nodes.x.output}} 的视为自行掌控，跳过自动注入。
    let upstreamBlock = '';
    if (!/\{\{\s*nodes\./.test(node.promptTemplate)) {
      const incoming = graph.edges.filter((e) => e.target === node.id);
      const seen = entry.consumed.get(node.id) ?? {};
      const parts: string[] = [];
      for (const e of incoming) {
        if (e.source === node.id) continue;
        const up = state.nodes[e.source];
        if (!up || !up.output.trim()) continue;
        if ((seen[e.source] ?? 0) >= up.visits) continue;
        seen[e.source] = up.visits;
        const clipped = up.output.length > 6000 ? `${up.output.slice(0, 6000)}\n…（超出部分已截断）` : up.output;
        parts.push(`━━━ 来自上游节点「${labelOf(e.source)}」（第 ${up.visits} 次执行）━━━\n${clipped}`);
      }
      if (parts.length > 0) {
        entry.consumed.set(node.id, seen);
        upstreamBlock = `\n\n【上游节点通过箭头传递给本节点的产出——这是本次执行最重要的输入/反馈依据，请先认真阅读再行动】\n${parts.join('\n\n')}`;
      }
    }
    // 启动传输模式（relayAtStart）：开始节点的活通常已经在会话里干完了，
    // 用户点运行要的是把既有产出传给下游，不是让 agent 重新做一遍。
    // 把任务正文替换为传输指令——agent 只做一次廉价的整理转发回合。
    // 一次性提示词（oneShotPrompt）：用户的手工修补通道——本轮注入附加指令，
    // 用完即焚（config-patch 事件清回画布）。有它时直抓模式自动升级为传输：
    // 修补需要 agent 智能，verbatim 抓取做不到。
    const cfgObj = (node.config ?? {}) as Record<string, unknown>;
    const oneShot = typeof cfgObj.oneShotPrompt === 'string' && cfgObj.oneShotPrompt.trim() ? cfgObj.oneShotPrompt.trim() : '';
    const relayAtStart = (Boolean(cfgObj.relayAtStart) || Boolean(cfgObj.grabAtStart && oneShot))
      && node.start === true && visit === 1 && !upstreamBlock;
    const baseCuration = '你在本会话之前的回合里已经完成了这项工作。不要重新执行、不要调用工具干新活。直接把已完成的关键产出/结论整理成完整回复输出（这是下游节点的唯一输入，写全，别省略）';
    const curation = oneShot
      ? `${baseCuration}。另外用户有一则一次性修补指令，优先照办：「${oneShot}」——若它要求改动内容，用工具改完再整理输出`
      : baseCuration;
    const relayInstruction = ['', '', `【传输模式——不要执行新任务】${curation}，然后按下方要求输出触发标记。`].join('\n');
    const relayBlock = relayAtStart ? relayInstruction : '';
    const oneShotBlock = !relayAtStart && oneShot
      ? `\n\n【本轮一次性附加指令——最高优先级】${oneShot}`
      : '';
    if (oneShot) {
      this.inbox.emit('node-config-patch', { nodeId: node.id, patch: { oneShotPrompt: null } });
      this.log(state, 'node-start', node.id, undefined, `「${node.label}」消费一次性提示词（已自动清除）：${oneShot.slice(0, 60)}`);
    }
    // 流程结构上下文：agent 只看得见自己的一亩三分地——不知道下游蹲着
    // 审查节点、自己在循环第几圈，就会像 postmortem 里那样首轮即 break
    // （"剩余步骤需用户输入"式误判，循环一次完整迭代都没跑完）。
    // 只给事实不加限制——收敛判断仍是 agent 的，但给它判断所需的全部信息。
    const upLabels = graph.edges.filter((e) => e.target === node.id && e.source !== node.id)
      .map((e) => `「${labelOf(e.source)}」`);
    const downLabels = graph.edges.filter((e) => e.source === node.id && e.target !== node.id)
      .map((e) => `「${labelOf(e.target)}」${e.on.startsWith('trigger:') ? `（经 [[trigger:${e.on.slice('trigger:'.length)}]]）` : ''}`);
    const structureLines = [
      '',
      '【你在流程图中的位置——判断收敛/分支前必读】',
      upLabels.length > 0 ? `- 上游（给你输入）：${[...new Set(upLabels)].join('、')}` : '- 上游：无（你是流程起点）',
      downLabels.length > 0 ? `- 下游（接收你产出的节点）：${[...new Set(downLabels)].join('、')}——他们会基于你的产出继续工作` : '- 下游：无（你是流程终点）',
      `- 本次是你在本次运行中的第 ${visit} 次执行`,
      nodeInCycle(graph, node.id) && visit === 1
        ? '- 注意：你处于循环结构中且这是首次执行——下游节点还没有任何机会评估你的产出，此时几乎不该 break'
        : '',
    ].filter(Boolean).join(String.fromCharCode(10));
    const fullPrompt = relayAtStart
      ? preamble + relayBlock + String.fromCharCode(10) + structureLines
      : preamble + structureLines + String.fromCharCode(10) + bodyPrompt + upstreamBlock + oneShotBlock;

    const adapter = (adapters as Record<string, (typeof adapters)[keyof typeof adapters]>)[node.adapter as AdapterKind] as (typeof adapters)[keyof typeof adapters] | undefined;
    let output = '';
    let failed: Error | null = null;
    const reportTriggers: string[] = [];

    if (node.adapter === 'session') {
      // ---- session-bound node: drive a real agent session ----
      const binding = (node.config ?? {}) as unknown as SessionBinding & { timeoutMs?: number; cwd?: string };
      const bc = binding as unknown as Record<string, unknown>;
      const rawWorkdir = (node.workdir?.trim() || (typeof bc.cwd === 'string' ? bc.cwd.trim() : '')) || process.cwd();
      const effectiveWorkdir = existsSync(rawWorkdir) ? rawWorkdir : homedir();
      // borrow-dont-own: release the session back to the wild shortly after this
      // visit ENDS — success OR failure — so Devin Desktop can open it cleanly.
      const scheduleRelease = () => {
        if (binding.vendor !== 'devin' || !binding.sessionId) return;
        const sid = binding.sessionId;
        const nodeId = node.id;
        const label = node.label;
        // trigger_done fires mid-turn — the agent's turn is usually still
        // running when the node completes, and session/close refuses while
        // the agent works. retry with backoff until the turn truly ends.
        const attempt = (triesLeft: number, delayMs: number) => {
          setTimeout(() => {
            if (this.inbox.hasAwaiter(nodeId)) return;
            if (this.inbox.hasPending(nodeId)) return;
            void releaseDevinSession(sid).then((r) => {
              if (r.ok) {
                this.log(state, 'node-start', nodeId, undefined, `「${label}」会话已归还（可在 Desktop 打开）`);
                this.emitUpdate(state);
              } else if (/working|stop it first/i.test(r.error ?? '') && triesLeft > 0) {
                attempt(triesLeft - 1, 15000);
              } else if (r.error !== 'not-loaded' && r.error !== 'turn-restarted') {
                this.log(state, 'node-start', nodeId, undefined, `「${label}」会话归还失败：${r.error ?? '未知'}——若 Desktop 打不开，重启面板会强制收割`);
                this.emitUpdate(state);
              }
            }).catch(() => undefined);
          }, delayMs);
        };
        attempt(12, 8000);
      };
      const priorOutput = nr.output;
      const repeatMode = typeof bc.repeatMode === 'string' ? bc.repeatMode : 'rerun';
      const replaying = visit >= 2 && repeatMode === 'replay' && priorOutput.trim().length > 0;
      // 直抓模式（grabAtStart）：连整理回合的 token 都不花——面板直接读
      // 会话转录里上一轮的真实产出当本节点输出，agent 完全不被惊动。
      // 触发标记自然解析（上一轮输出里带什么就路由什么）。
      const grabbing = Boolean(bc.grabAtStart) && !oneShot && node.start === true && visit === 1
        && binding.vendor === 'antigravity' && typeof binding.sessionId === 'string' && binding.sessionId;
      const grabbed = grabbing ? readAgyLatestOutput(binding.sessionId as string) : '';
      if (replaying) {
        // 复读模式：重复触发零 token——原样重放上轮输出（含触发标记，自然路由）。
        output = priorOutput;
        this.log(state, 'node-start', node.id, undefined, `「${node.label}」复读模式——重放上轮输出 ${output.length} 字符，零 token 消耗`);
        this.emitUpdate(state);
      } else if (grabbed) {
        output = grabbed;
        this.log(state, 'node-start', node.id, undefined, `「${node.label}」直抓模式——读取会话上轮产出 ${output.length} 字符，零 token，agent 未运行`);
        this.emitUpdate(state);
      } else {
      try {
        if (binding.tier === 'headless') {
          const streamedTail = { value: '' };
          const result = await runVendorHeadless(binding.vendor, {
            sessionId: binding.sessionId,
            prompt: fullPrompt,
            workdir: effectiveWorkdir,
            signal: abort.signal,
            onOutput: (chunk) => {
              streamedTail.value = (streamedTail.value + chunk).slice(-1500);
              nr.tail = streamedTail.value;
              for (const t of parseTriggers(chunk)) {
                if (!nr.triggers.includes(t)) {
                  nr.triggers.push(t);
                  this.log(state, 'trigger', node.id, undefined, `「${node.label}」发出触发信号 [[trigger:${t}]]`);
                }
              }
              this.emitUpdate(state);
            },
          });
          output = result.output;
        } else {
          // mcp / clipboard tier: enqueue the task and wait for the agent's
          // trigger_done (or manual completion from the panel)
          const timeoutMs = typeof binding.timeoutMs === 'number' ? binding.timeoutMs : binding.vendor === 'antigravity' ? 2 * 60 * 60 * 1000 : 30 * 60 * 1000;
          this.log(state, 'node-start', node.id, undefined, `「${node.label}」任务已投递到会话收件箱，等待 agent 执行（tier=${binding.tier}）`);
          this.emitUpdate(state);
          // ACTIVE PUSH — for Devin sessions, ACP injects per-session MCP headers
          // (x-trigger-node-id) so the session is pre-bound without a pairing code
          // or trigger_await long-poll.
          if (binding.vendor === 'devin' && !this.inbox.hasAwaiter(node.id)) {
            this.inbox.bindNode(node.id, 'devin-acp');
            const triggerNames = outgoingTriggerEdges.map((e) => e.on.slice('trigger:'.length));
            const inCycle = nodeInCycle(graph, node.id);
            const breakRule = inCycle
              ? ` 另外：本节点处于循环结构中——若你判断迭代已经收敛、继续循环不会产生更多价值（例如上游没有提出新的修改意见、工作已完成定稿），把 \`trigger\` 填为 \`break\`：本次完成后不再触发下游，整个循环就此终止。不要滥用——只有当确实无事可做时才 break。`
              : '';
            const triggerRule = triggerNames.length > 0
              ? `完成任务后立即调用一次 \`trigger_done\` 工具：\`summary\` 填入给下游节点的完整产出结论，\`trigger\` 从 [${triggerNames.join(', ')}] 中选择——**可以选一个或多个**（多个用英文逗号分隔，如 \`a,b\`）：凡是和你产出相关的下游节点都应触发，由你判断信息该流向哪里。${breakRule}`
              : `完成任务后立即调用一次 \`trigger_done\` 工具，将给下游节点的完整产出结论填入 \`summary\` 参数。${breakRule}`;
            const acpTaskFooter = [
              '---',
              `【Trigger 编排节点「${node.label}」执行要求】`,
              '- 当前会话已通过传输层自动绑定到本节点：**不要**调用 `trigger_join`，**不要**在执行前调用 `trigger_await`，也**不要**搜索或读取 Trigger 面板自身的桥接脚本。',
              `- 请直接在当前工作区（\`${effectiveWorkdir}\`）完成上方任务。${triggerRule}`,
              '- 若 `trigger_done` 返回 `next-task`，继续执行返回的新任务；若返回 `idle`，直接结束本回合即可（无需调用 `trigger_await`）。',
            ].join('\n');

            let streamedAcpText = '';
            let nudgedOnce = false;
            const handleChunk = (delta: string) => {
              streamedAcpText += delta;
              nr.tail = streamedAcpText.slice(-1500);
              for (const t of parseTriggers(streamedAcpText)) {
                if (!nr.triggers.includes(t)) {
                  nr.triggers.push(t);
                  this.log(state, 'trigger', node.id, undefined, `「${node.label}」发出触发信号 [[trigger:${t}]]`);
                }
              }
              this.emitUpdate(state);
            };
            const handleTurnComplete = (info: { stopReason?: string; text: string; error?: string }) => {
              if (info.error) return;
              // Give any in-flight trigger_done RPC 1.5s to resolve inbox.pending naturally
              setTimeout(() => {
                if (!this.inbox.hasPending(node.id) || abort.signal.aborted || state.status !== 'running') return;
                const combinedText = (info.text || streamedAcpText).trim();
                const foundTriggers = parseTriggers(combinedText);
                // Fallback 1: model used plain-text [[trigger:xxx]] protocol
                if (foundTriggers.length > 0) {
                  this.log(state, 'node-start', node.id, undefined, `「${node.label}」回合结束但未调 trigger_done，已从输出自动提取触发信号 [[trigger:${foundTriggers[0]}]] 完成交接`);
                  this.emitUpdate(state);
                  this.inbox.manualComplete(node.id, { trigger: foundTriggers[0], summary: combinedText, output: combinedText });
                  return;
                }
                // Fallback 2: first premature/empty turn end -> send 1 concise follow-up nudge
                if (!nudgedOnce && binding.sessionId) {
                  nudgedOnce = true;
                  const nudge = `你已结束上一回合，但尚未调用 \`trigger_done\` 工具提交任务结果。请不要询问用户，立即调用一次 \`trigger_done\` 提交完整的 \`summary\`${triggerNames.length > 0 ? ` 并填入 \`trigger\`（可选：${triggerNames.join(' / ')}）` : ''}。`;
                  this.log(state, 'node-start', node.id, undefined, `「${node.label}」回合提前结束而未调 trigger_done，正在自动补发一次追问…`);
                  this.emitUpdate(state);
                  void injectIntoDevinSession(binding.sessionId, effectiveWorkdir, nudge, {
                    nodeId: node.id,
                    onChunk: handleChunk,
                    onTurnComplete: handleTurnComplete,
                  });
                  return;
                }
                // Fallback 3: already nudged once — complete from text if no branch decision needed, else fail fast
                if (combinedText && triggerNames.length === 0) {
                  this.log(state, 'node-start', node.id, undefined, `「${node.label}」补发后仍未调 trigger_done，采用会话文本输出兜底完成`);
                  this.emitUpdate(state);
                  this.inbox.manualComplete(node.id, { summary: combinedText, output: combinedText });
                } else {
                  this.inbox.cancelNode(node.id, 'agent 连续两轮结束回合但未调用 trigger_done 提交结果');
                }
              }, 1500);
            };

            const selfHeal = (reason: string) => {
              void spawnVendorSession({
                vendor: 'devin',
                cwd: effectiveWorkdir,
                model: bc.model as string | undefined,
                thoughtLevel: bc.thoughtLevel as string | undefined,
                speed: bc.speed as string | undefined,
                prompt: `${fullPrompt}\n\n${acpTaskFooter}`,
                pairingText: `你是 Trigger 编排面板节点「${node.label}」。`,
                label: node.label,
                nodeId: node.id,
                onChunk: handleChunk,
                onTurnComplete: handleTurnComplete,
              }).then((sr) => {
                if (sr.ok && sr.vendorSessionId) {
                  (node.config as Record<string, unknown>).sessionId = sr.vendorSessionId;
                  binding.sessionId = sr.vendorSessionId;
                  this.inbox.dropOneTask(node.id);
                  this.inbox.emit('session-reassigned', { nodeId: node.id, sessionId: sr.vendorSessionId });
                  this.log(state, 'node-start', node.id, undefined, `「${node.label}」${reason}，自愈重建：${sr.vendorSessionId}`);
                } else {
                  this.log(state, 'node-start', node.id, undefined, `「${node.label}」自愈重建失败：${sr.error ?? '未知'}`);
                }
                this.emitUpdate(state);
              }).catch(() => undefined);
            };
            if (!binding.sessionId) {
              this.log(state, 'node-start', node.id, undefined, `「${node.label}」无绑定会话，直接创建新会话…`);
              this.emitUpdate(state);
              selfHeal('无绑定会话');
            } else {
              const wakeText = `${fullPrompt}\n\n${acpTaskFooter}`;
              this.log(state, 'node-start', node.id, undefined, `「${node.label}」正在通过 ACP 派发任务…`);
              this.emitUpdate(state);
              const boundSid = binding.sessionId;
              const tryWakeInject = (): Promise<{ ok: boolean; error?: string }> => {
                const timeout = new Promise<{ ok: false; error: string }>((r) =>
                  setTimeout(() => r({ ok: false, error: '注入超时（25s 无响应）' }), 25000));
                return Promise.race([
                  injectIntoDevinSession(boundSid, effectiveWorkdir, wakeText, {
                    nodeId: node.id,
                    onChunk: handleChunk,
                    onTurnComplete: handleTurnComplete,
                  }),
                  timeout,
                ]);
              };
              // occupied-wait: the user's vision — never clone an occupied
              // session. Desktop holds locks forever even when idle, so pure
              // waiting deadlocks; instead watch the central store's activity
              // signature and steal the lock only after 150s of write silence
              // (holder's turn genuinely finished — safe point to take over).
              const waitForIdleAndInject = () => {
                this.log(state, 'node-start', node.id, undefined, `「${node.label}」会话在 Desktop/CLI 占用中——等它完工后自动接管（占用永不克隆新会话）`);
                this.emitUpdate(state);
                let lastSig = probeDevinSessionActivity(boundSid);
                let lastChange = Date.now();
                const startedAt = Date.now();
                const poll = async () => {
                  for (;;) {
                    await new Promise((r) => setTimeout(r, 20000));
                    if (abort.signal.aborted || state.status !== 'running') return;
                    if (Date.now() - startedAt > 40 * 60 * 1000) {
                      this.log(state, 'node-start', node.id, undefined, `「${node.label}」等待会话释放超过 40 分钟，放弃接管——任务仍在收件箱，可重新运行`);
                      this.emitUpdate(state);
                      return;
                    }
                    const sig = probeDevinSessionActivity(boundSid);
                    if (sig === null) continue; // probe unreliable — don't count toward quiet
                    if (sig !== lastSig) {
                      lastSig = sig;
                      lastChange = Date.now();
                      continue;
                    }
                    if (Date.now() - lastChange < 150000) continue;
                    const r2 = await tryWakeInject();
                    if (r2.ok) {
                      this.inbox.dropOneTask(node.id);
                      this.log(state, 'node-start', node.id, undefined, `「${node.label}」检测到 Desktop 侧已完工（静默 2.5 分钟），接管成功——任务已注入原会话，完整历史保留`);
                      this.emitUpdate(state);
                      return;
                    }
                    if (/not found|not exist/i.test(r2.error ?? '')) {
                      selfHeal('原会话已丢失');
                      return;
                    }
                    if (/already open in another process|open in another|占用/i.test(r2.error ?? '')) {
                      // the user started a fresh turn in Desktop meanwhile — back to waiting
                      lastChange = Date.now();
                      continue;
                    }
                    this.log(state, 'node-start', node.id, undefined, `「${node.label}」接管注入失败：${r2.error ?? '未知'}——继续等待`);
                    this.emitUpdate(state);
                    lastChange = Date.now();
                  }
                };
                void poll();
              };
              void tryWakeInject()
                .then((r) => {
                  this.log(state, 'node-start', node.id, undefined, r.ok
                    ? `「${node.label}」已通过 ACP 注入任务`
                    : `「${node.label}」唤醒注入失败：${r.error ?? '未知错误'}`);
                  this.emitUpdate(state);
                  if (r.ok) this.inbox.dropOneTask(node.id);
                  if (!r.ok && binding.vendor === 'devin') {
                    if (/not found|not exist/i.test(r.error ?? '')) {
                      selfHeal('原会话已丢失');
                    } else if (/already open in another process|open in another|占用/i.test(r.error ?? '')) {
                      waitForIdleAndInject();
                    }
                  }
                })
                .catch((err) => {
                  this.log(state, 'node-start', node.id, undefined, `「${node.label}」唤醒注入异常：${err instanceof Error ? err.message : String(err)}`);
                  this.emitUpdate(state);
                });
            }
          }
          // codex / dsh pull-model: no control plane exists for these CLIs, so
          // when no agent is long-polling we boot a fresh headless process that
          // carries the pairing code + the task itself. stdout is captured live:
          // deepseek-backend agents strongly prefer plain-text [[trigger:x]]
          // over MCP tools, so the output IS the de-facto protocol channel —
          // triggers parse live, process exit fallback-completes the node.
          // resume-conflict self-heal: a bound session open in the vendor's
          // desktop app fails resume with a single-writer conflict — degrade to
          // a fresh session and retry once rather than completing with garbage.
          if ((binding.vendor === 'codex' || binding.vendor === 'dsh' || binding.vendor === 'antigravity') && !this.inbox.hasAwaiter(node.id)) {
            let cliOutput = '';
            let cliErrput = '';
            const cliTriggers: string[] = [];
            const cliNodeId = node.id;
            const cliLabel = node.label;
            const cliInCycle = nodeInCycle(graph, node.id);
            const cliBreakRule = cliInCycle
              ? ' 另外：本节点处于循环结构中——若你判断迭代已经收敛、继续循环不会产生更多价值，把触发标记写为 [[trigger:break]]：本次完成后不再触发下游，循环就此终止。'
              : '';
            const cliTriggerNames = outgoingTriggerEdges.map((e) => e.on.slice('trigger:'.length));
            const cliTriggerRule = cliTriggerNames.length > 0
              ? `最后一行单独输出触发标记：${cliTriggerNames.map((n) => `[[trigger:${n}]]`).join(' 或 ')}（按你的产出判断该走哪个分支，可多个各占一行）。${cliBreakRule}`
              : `最后一行单独输出 [[trigger:done]] 标记。${cliBreakRule}`;
            const chunkHandler = (delta: string) => {
              cliOutput = (cliOutput + delta).slice(-20000);
              nr.tail = cliOutput.slice(-1500);
              for (const tr of parseTriggers(delta)) {
                if (!cliTriggers.includes(tr)) cliTriggers.push(tr);
                if (!nr.triggers.includes(tr)) {
                  nr.triggers.push(tr);
                  this.log(state, 'trigger', cliNodeId, undefined, `「${cliLabel}」发出触发信号 [[trigger:${tr}]]`);
                }
              }
              this.emitUpdate(state);
            };
            let spawnedOnce = false;
            const spawnCli = (useResume: boolean) => {
              // dsh sessions are workdir-bound: resume must run from the session's
              // original cwd or the CLI refuses ("was recorded in X, not Y").
              // resolve asynchronously then spawn — the closure stays fire-and-forget.
              if (useResume && binding.vendor === 'dsh' && typeof binding.sessionId === 'string') {
                void (async () => {
                  let sessCwd: string | undefined;
                  try {
                    const { dshVendor } = await import('./vendors/dsh.js');
                    const sess = (await dshVendor.listSessions()).find((s) => s.sessionId === binding.sessionId);
                    sessCwd = sess?.cwd;
                  } catch {
                    // fall through — spawn with node workdir, conflict self-heal covers mismatch
                  }
                  spawnWithCwd(useResume, sessCwd ?? effectiveWorkdir);
                })();
                return;
              }
              spawnWithCwd(useResume, effectiveWorkdir);
            };
            const spawnWithCwd = (useResume: boolean, spawnCwd: string) => {
              const code = this.inbox.createPairing(cliNodeId);
              const cliPairing = [
                `你是 Trigger 编排面板节点「${cliLabel}」（工作区：${effectiveWorkdir}）。`,
                `若 trigger_* 系列 MCP 工具可用，先调用 trigger_join（code: "${code}"）完成接入；不可用则忽略，直接执行下方任务即可。`,
              ].join('\n');
              const cliFooter = [
                '---',
                `【Trigger 编排节点「${cliLabel}」执行要求】`,
                '- 直接在当前工作区完成上方任务，不要询问用户。',
                `- 完成后若有 trigger_done 工具：调用一次，summary 填入给下游节点的完整产出结论；随后若返回 idle 必须调用 trigger_await 长轮询等待后续任务。`,
                `- 若没有 trigger_* 工具：${cliTriggerRule}`,
              ].join('\n');
              this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」${useResume && binding.sessionId ? '续接绑定会话' : '启动新会话'}——${binding.vendor} headless 进程投递中（配对码 ${code}）`);
              this.emitUpdate(state);
              void spawnVendorSession({
                vendor: binding.vendor,
                cwd: spawnCwd,
                model: bc.model as string | undefined,
                thoughtLevel: bc.thoughtLevel as string | undefined,
                prompt: `${fullPrompt}

${cliFooter}`,
                pairingText: cliPairing,
                label: cliLabel,
                nodeId: cliNodeId,
                resumeSessionId: useResume && (binding.vendor === 'codex' || binding.vendor === 'dsh') && typeof binding.sessionId === 'string' ? binding.sessionId : undefined,
                onChunk: chunkHandler,
                onStderr: (delta) => {
                  cliErrput = (cliErrput + delta).slice(-8000);
                },
                onExit: (exitCode) => {
                  setTimeout(() => {
                    if (!this.inbox.hasPending(cliNodeId) || abort.signal.aborted || state.status !== 'running') return;
                    // resume-conflict self-heal — one retry as a fresh session
                    const resumeConflict = useResume
                      && !spawnedOnce
                      && /active writer|write handle|does not exist|thread\/resume failed|No such|not found|was recorded in|does not compose|agent preset/i.test(cliOutput + ' ' + cliErrput);
                    if (resumeConflict) {
                      spawnedOnce = true;
                      this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」绑定会话无法续接（桌面版占用或已丢失）——降级全新会话重试，上下文由 prompt 携带`);
                      this.emitUpdate(state);
                      spawnCli(false);
                      return;
                    }
                    if (!this.inbox.hasPending(cliNodeId)) return;
                    const branchTrig = cliTriggers.find((x) => x !== 'done');
                    const summary = (cliOutput.trim() || cliErrput.trim()).slice(-6000) || (exitCode === null ? `（agent 进程被信号终止——多为面板停止或循环保护急停，非 agent 故障）` : `（agent 进程退出码 ${exitCode}，无输出）`);
                    this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」进程退出（码 ${exitCode}）——按输出兜底完成${branchTrig ? `，分支 [[trigger:${branchTrig}]]` : ''}`);
                    this.emitUpdate(state);
                    this.inbox.manualComplete(cliNodeId, { trigger: branchTrig, summary, output: summary });
                  }, 1200);
                },
              }).then((sr) => {
                this.log(state, 'node-start', cliNodeId, undefined, sr.ok
                  ? `「${cliLabel}」${binding.vendor} 进程已启动（日志：${sr.logFile ?? '无'}）`
                  : `「${cliLabel}」${binding.vendor} 进程启动失败：${sr.error ?? '未知'}`);
                this.emitUpdate(state);
              }).catch(() => undefined);
            };
            // codex protocol path (preferred over process spawn): the app-server
            // control plane drives threads through the canonical channel — turns
            // land in the thread the user actually sees in the codex desktop app,
            // writer-locking is managed server-side, and streaming events give
            // precise completion instead of process-exit guesswork. falls back
            // to process spawn when the protocol is unavailable or the thread
            // can't resume (e.g. binding points at an exec-spawned second-class
            // thread the canonical list doesn't know).
            // dsh ACP path (preferred over process spawn): `dsh --profile acp` is a
            // full-composition automation server — session/resume adopts ANY session
            // including desktop-contaminated standard-preset ones (the one-shot
            // runner's adoption guard does not exist here). prompt response IS the
            // completion signal (stopReason); streaming rides session/update.
            const tryDriveDshAcp = async (): Promise<boolean> => {
              if (binding.vendor !== 'dsh') return false;
              try {
                const client = getDshAcp();
                if (!(await client.ensureStarted())) return false;
                const cliTriggerNames3 = outgoingTriggerEdges.map((e) => e.on.slice('trigger:'.length));
                const breakRule3 = nodeInCycle(graph, node.id)
                  ? ' 另外：本节点处于循环结构中——若你判断迭代已经收敛（上游没有新的修改意见、工作已定稿、继续循环不会产生更多价值），改为在最后一行单独输出 [[trigger:break]]：本次完成后不再触发任何下游，循环就此终止。不要滥用——确实无事可做时才 break。'
                  : '';
                const footer3 = [
                  '---',
                  `【Trigger 编排节点「${cliLabel}」执行要求】`,
                  '- 直接在当前工作区完成上方任务，不要询问用户。',
                  '- 严禁调用任何 trigger_ 开头的 MCP 工具——本轮由面板直接驱动，调用会导致回合卡死。',
                  cliTriggerNames3.length > 0
                    ? `完成后在最后一行单独输出触发标记：${cliTriggerNames3.map((n2) => `[[trigger:${n2}]]`).join(' 或 ')}（可多个各占一行）。${breakRule3}`
                    : `完成后在最后一行单独输出 [[trigger:done]] 标记。${breakRule3}`,
                ].join(String.fromCharCode(10));
                let agentText = '';
                let sid = typeof binding.sessionId === 'string' ? binding.sessionId : '';
                // NEVER mutate the session id — canonical form is type-dependent:
                // ACP-born sessions are bare uuids, desktop/headless-era sessions
                // carry the session- prefix. adding the prefix to a bare uuid
                // makes it a DIFFERENT session server-side (resume fails
                // "not resumable") — probe-verified 2026-12-03.
                const onNotif = (ev: { method: string; params: Record<string, unknown> }) => {
                  const pp = ev.params as { sessionId?: string; update?: { sessionUpdate?: string; content?: unknown; text?: unknown } };
                  if (sid && pp.sessionId && pp.sessionId !== sid) return;
                  if (ev.method !== 'session/update') return;
                  const u = pp.update ?? {};
                  if (u.sessionUpdate !== 'agent_message_chunk') return;
                  const c = u.content;
                  const delta = typeof u.text === 'string' ? u.text
                    : c && typeof c === 'object' && 'text' in c ? String((c as { text: unknown }).text)
                    : '';
                  if (!delta) return;
                  agentText += delta;
                  nr.tail = agentText.slice(-1500);
                  for (const tr of parseTriggers(agentText)) {
                    if (!nr.triggers.includes(tr)) {
                      nr.triggers.push(tr);
                      this.log(state, 'trigger', cliNodeId, undefined, `「${cliLabel}」发出触发信号 [[trigger:${tr}]]`);
                    }
                  }
                  this.emitUpdate(state);
                };
                client.on('notification', onNotif);
                const cleanup = () => client.removeListener('notification', onNotif);
                try {
                  if (sid) {
                    const sessCwd = await resolveDshSessionCwd(sid);
                    const r = await client.sessionResume(sid, sessCwd ?? effectiveWorkdir);
                    if (!r.ok) {
                      this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」ACP续接失败：${r.error ?? '未知'}——回退进程模式`);
                      this.emitUpdate(state);
                      return false;
                    }
                  } else {
                    const r = await client.sessionNew(effectiveWorkdir);
                    if (!r.ok || !r.sessionId) {
                      this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」ACP建会话失败：${r.error ?? '未知'}——回退进程模式`);
                      this.emitUpdate(state);
                      return false;
                    }
                    sid = r.sessionId;
                    (node.config as Record<string, unknown>).sessionId = sid;
                    binding.sessionId = sid;
                    this.inbox.emit('session-reassigned', { nodeId: node.id, sessionId: sid });
                  }
                  this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」通过 ACP 协议驱动会话（桌面版可见，回合完成即释放）`);
                  this.emitUpdate(state);
                  const pr = await client.sessionPrompt(sid, `${fullPrompt}${String.fromCharCode(10)}${String.fromCharCode(10)}${footer3}`);
                  if (!pr.ok) {
                    this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」ACP回合失败：${pr.error ?? '未知'}`);
                    this.emitUpdate(state);
                    // fall through to completion fallback below — output carries the error
                  }
                  // NOTE: no per-turn close here — every session/close writes a
                  // session/end-seed event into the rollout, and mid-file end-seeds
                  // correlate with the desktop refusing to display later content
                  // (healthy sessions have at most one end-seed, at the very end).
                  // the session stays open across loop iterations (also faster) and
                  // everything closes at run end via closeAll.
                  if (!this.inbox.hasPending(cliNodeId) || abort.signal.aborted || state.status !== 'running') return true;
                  const branchTrig = parseTriggers(agentText).find((x) => x !== 'done');
                  const summary = agentText.trim().slice(-6000) || `（ACP回合结束但无文本输出${pr.error ? '：' + pr.error : ''}）`;
                  this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」回合完成（ACP正道）${branchTrig ? `，分支 [[trigger:${branchTrig}]]` : ''}`);
                  this.emitUpdate(state);
                  this.inbox.manualComplete(cliNodeId, { trigger: branchTrig, summary, output: summary });
                  return true;
                } finally {
                  cleanup();
                }
              } catch {
                return false;
              }
            };
            // returns true=driving, false=protocol-unavailable (spawn fallback ok),
            // string=fatal logical refusal (fail fast — spawning would hit the same wall
            // and silently self-heal into a wrong fresh session in a temp dir)
            const tryDriveCodexProtocol = async (): Promise<boolean | string> => {
              if (binding.vendor !== 'codex') return false;
              try {
                const binary = (await codexVendor.headless?.resolveBinary()) ?? null;
                if (!binary) return false;
                const client = getCodexAppServer(binary);
                if (!(await client.ensureStarted())) return false;
                let threadId = typeof binding.sessionId === 'string' ? binding.sessionId : '';
                const cliTriggerNames2 = outgoingTriggerEdges.map((e) => e.on.slice('trigger:'.length));
                const breakRule2 = nodeInCycle(graph, node.id)
                  ? ' 另外：本节点处于循环结构中——若你判断迭代已经收敛（上游没有新的修改意见、工作已定稿、继续循环不会产生更多价值），改为在最后一行单独输出 [[trigger:break]]：本次完成后不再触发任何下游，循环就此终止。不要滥用——确实无事可做时才 break。'
                  : '';
                const footer2 = [
                  '---',
                  `【Trigger 编排节点「${cliLabel}」执行要求】`,
                  '- 直接在当前工作区完成上方任务，不要询问用户。',
                  '- 严禁调用任何 trigger_ 开头的 MCP 工具——本轮由面板直接驱动，调用会导致回合卡死。',
                  cliTriggerNames2.length > 0
                    ? `完成后在最后一行单独输出触发标记：${cliTriggerNames2.map((n2) => `[[trigger:${n2}]]`).join(' 或 ')}（可多个各占一行）。${breakRule2}`
                    : `完成后在最后一行单独输出 [[trigger:done]] 标记。${breakRule2}`,
                ].join('\n');
                let agentText = '';
                let finished = false;
                const onNotif = (ev: { method: string; params: Record<string, unknown> }) => {
                  const p = ev.params as { threadId?: string; item?: { type?: string; content?: unknown }; delta?: unknown; text?: unknown };
                  if (threadId && p.threadId && p.threadId !== threadId) return;
                  // streaming agent text: item/agentMessage/textDelta carries {delta}
                  if (ev.method === 'item/agentMessage/delta') {
                    const d = typeof p.delta === 'string' ? p.delta : typeof p.text === 'string' ? p.text : '';
                    if (d) {
                      agentText += d;
                      nr.tail = agentText.slice(-1500);
                      for (const tr of parseTriggers(agentText)) {
                        if (!nr.triggers.includes(tr)) {
                          nr.triggers.push(tr);
                          this.log(state, 'trigger', cliNodeId, undefined, `「${cliLabel}」发出触发信号 [[trigger:${tr}]]`);
                        }
                      }
                      this.emitUpdate(state);
                    }
                  }
                  // reasoning transparency: deepseek at max effort can think for
                  // minutes — without surfacing it the node looks dead. stream the
                  // reasoning into tail so the user SEES the thinking happen.
                  if (ev.method === 'item/reasoning/textDelta') {
                    const rd = typeof p.delta === 'string' ? p.delta : typeof p.text === 'string' ? p.text : '';
                    if (rd) {
                      const accKey = nr as unknown as { reasoningAcc?: string };
                      const acc = (accKey.reasoningAcc ?? '') + rd;
                      accKey.reasoningAcc = acc.slice(-1200);
                      nr.tail = (`[思考中] ${accKey.reasoningAcc}`).slice(-1500);
                      this.emitUpdate(state);
                    }
                  }
                  // item completed with full content — capture agent messages
                  if (ev.method === 'item/completed' && p.item?.type === 'agentMessage') {
                    const c = p.item.content;
                    const txt = Array.isArray(c)
                      ? c.map((x) => (x && typeof x === 'object' && 'text' in x ? String((x as { text: unknown }).text) : '')).join('')
                      : typeof c === 'string'
                        ? c
                        : '';
                    if (txt && !agentText.includes(txt.slice(0, 80))) agentText += (agentText ? '\n' : '') + txt;
                  }
                  if (ev.method === 'turn/completed' && !finished) {
                    finished = true;
                    setTimeout(() => {
                      if (!this.inbox.hasPending(cliNodeId) || abort.signal.aborted || state.status !== 'running') return;
                      const branchTrig = parseTriggers(agentText).find((x) => x !== 'done');
                      const summary = agentText.trim().slice(-6000) || '（回合完成但无文本输出）';
                      this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」回合完成（协议正道）${branchTrig ? `，分支 [[trigger:${branchTrig}]]` : ''}`);
                      this.emitUpdate(state);
                      this.inbox.manualComplete(cliNodeId, { trigger: branchTrig, summary, output: summary });
                    }, 800);
                  }
                };
                client.on('notification', onNotif);
                const cleanup = () => client.removeListener('notification', onNotif);
                try {
                  if (threadId) {
                    const r = await client.threadResume(threadId);
                    if (!r.ok) {
                      const errText = r.error ?? '未知';
                      if (/active writer/i.test(errText)) {
                        return `会话正被 codex 桌面版占用（单写者锁）——请在桌面版关闭该会话标签后重跑；或改用 trigger 自建会话（新建节点首次运行自动创建，正经出现在桌面版列表）`;
                      }
                      if (/not found|does not exist|no rollout/i.test(errText)) {
                        return `绑定的会话在 codex 存储里找不到（可能已删除）——请重新拖入会话`;
                      }
                      this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」协议续接失败：${errText}——回退进程模式`);
                      this.emitUpdate(state);
                      return false;
                    }
                    this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」通过 app-server 协议注入回合（桌面版实时可见）`);
                  } else {
                    // new session via thread/start — probe-verified: the thread runs
                    // turns fine within this connection (turn/start explicit — thread/start
                    // itself has no input field). desktop-list persistence is unproven but
                    // process-spawn sessions are equally invisible, so no regression —
                    // while loop iterations ride one warm server connection (no cold boot,
                    // warm cache) which is the minutes-vs-seconds difference.
                    const r = await client.threadStart(effectiveWorkdir);
                    if (!r.ok || !r.threadId) {
                      this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」协议建会话失败：${r.error ?? '未知'}——回退进程模式`);
                      this.emitUpdate(state);
                      return false;
                    }
                    threadId = r.threadId;
                    (node.config as Record<string, unknown>).sessionId = r.threadId;
                    binding.sessionId = r.threadId;
                    this.inbox.emit('session-reassigned', { nodeId: node.id, sessionId: r.threadId });
                    this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」协议创建会话 ${r.threadId.slice(0, 8)} 并注入回合`);
                  }
                  this.emitUpdate(state);
                  // effort default: medium. the user's global codex config runs
                  // reasoningEffort=max — fine interactively (you watch the stream),
                  // but orchestration loops amplify minutes-per-turn into forever.
                  // per-turn override doesn't affect the thread in the desktop app;
                  // nodes can opt back up via config.effort (low/medium/high/xhigh/ultra/max).
                  const effort = (typeof bc.effort === 'string' && bc.effort.trim()) || 'medium';
                  const ts = await client.turnStart(threadId, `${fullPrompt}

${footer2}`, effort);
                  if (!ts.ok) {
                    this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」协议注回合失败：${ts.error ?? '未知'}——回退进程模式`);
                    this.emitUpdate(state);
                    return false;
                  }
                  return true;
                } finally {
                  // listener stays until turn/completed fires; safety-release after 35min
                  setTimeout(cleanup, 35 * 60 * 1000);
                  if (finished) cleanup();
                }
              } catch {
                return false;
              }
            };
            // antigravity bridge path: the sidecar inside antigravity's trust
            // boundary owns creation+injection; completion is observed by
            // polling the brain transcript (no event stream exists). there is
            // no process-spawn fallback for this vendor — a dead bridge is a
            // fatal logical refusal with an actionable message.
            const tryDriveAntigravity = async (): Promise<boolean | string> => {
              if (binding.vendor !== 'antigravity') return false;
              const cliTriggerNames4 = outgoingTriggerEdges.map((e) => e.on.slice('trigger:'.length));
              const breakRule4 = nodeInCycle(graph, node.id)
                ? ' 另外：本节点处于循环结构中——若你判断迭代已经收敛（上游没有新的修改意见、工作已定稿、继续循环不会产生更多价值），改为在最后一行单独输出 [[trigger:break]]：本次完成后不再触发任何下游，循环就此终止。不要滥用——确实无事可做时才 break。'
                : '';
              const footer4 = [
                '---',
                `【Trigger 编排节点「${cliLabel}」执行要求】`,
                '- 直接在当前工作区完成上方任务，不要询问用户。',
                '- 严禁调用任何 trigger_ 开头的 MCP 工具——本轮由面板直接驱动，调用会导致回合卡死。',
                cliTriggerNames4.length > 0
                  ? `完成后在最后一行单独输出触发标记：${cliTriggerNames4.map((n2) => `[[trigger:${n2}]]`).join(' 或 ')}（可多个各占一行）。${breakRule4}`
                  : `完成后在最后一行单独输出 [[trigger:done]] 标记。${breakRule4}`,
              ].join(String.fromCharCode(10));
              let sid = typeof binding.sessionId === 'string' ? binding.sessionId : '';
              const r = await driveAntigravityTurn({
                sessionId: sid || undefined,
                model: typeof (node.config as Record<string, unknown>).model === 'string' ? (node.config as Record<string, unknown>).model as string : undefined,
                workdir: effectiveWorkdir,
                timeoutMs,
                prompt: `${fullPrompt}${String.fromCharCode(10)}${String.fromCharCode(10)}${footer4}`,
                onTail: (tail) => {
                  nr.tail = tail.slice(-1500);
                  for (const tr of parseTriggers(tail)) {
                    if (!nr.triggers.includes(tr)) {
                      nr.triggers.push(tr);
                      this.log(state, 'trigger', cliNodeId, undefined, `「${cliLabel}」发出触发信号 [[trigger:${tr}]]`);
                    }
                  }
                  this.emitUpdate(state);
                },
                shouldAbort: () => abort.signal.aborted || state.status !== 'running',
                obsoleteAfterInject: () => !this.inbox.hasPending(node.id),
              });
              if (!r.ok && !r.sessionId) {
                return `antigravity 驱动失败：${r.error ?? '未知'}`;
              }
              if (r.sessionId && !sid) {
                sid = r.sessionId;
                (node.config as Record<string, unknown>).sessionId = sid;
                binding.sessionId = sid;
                this.inbox.emit('session-reassigned', { nodeId: node.id, sessionId: sid });
                this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」建立 antigravity 会话 ${sid.slice(0, 8)}（桥接正道，桌面版可见）`);
                this.emitUpdate(state);
              }
              if (!this.inbox.hasPending(cliNodeId)) return true;
              const branchTrig = parseTriggers(r.text).find((x) => x !== 'done');
              const summary = r.text.trim().slice(-6000) || `（回合结束但无文本输出${r.error ? '：' + r.error : ''}）`;
              this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」回合完成（antigravity桥接）${branchTrig ? `，分支 [[trigger:${branchTrig}]]` : ''}${r.ok ? '' : '——' + (r.error ?? '')}`);
              this.emitUpdate(state);
              this.inbox.manualComplete(cliNodeId, { trigger: branchTrig, summary, output: summary });
              return true;
            };
            if (binding.vendor === 'antigravity') {
              this.inbox.markProtocolDriven(node.id);
              void tryDriveAntigravity().then((drove) => {
                if (drove === true) return;
                const msg = typeof drove === 'string' ? drove : 'antigravity bridge 不可用';
                this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」无法驱动：${msg}`);
                this.emitUpdate(state);
                this.inbox.manualComplete(cliNodeId, { summary: `（节点未执行：${msg}）`, output: `（节点未执行：${msg}）` });
              });
            } else if (binding.vendor === 'dsh') {
              void tryDriveDshAcp().then((drove) => {
                if (!drove) spawnCli(true);
              });
            } else {
              void tryDriveCodexProtocol().then((drove) => {
                if (drove === true) return;
                if (typeof drove === 'string') {
                  // fatal logical refusal — surface the actionable error as the
                  // node's output, fire no triggers, let the run quiesce. spawning
                  // a fallback here produced zombie exec processes in temp dirs.
                  this.log(state, 'node-start', cliNodeId, undefined, `「${cliLabel}」无法驱动：${drove}`);
                  this.emitUpdate(state);
                  this.inbox.manualComplete(cliNodeId, { summary: `（节点未执行：${drove}）`, output: `（节点未执行：${drove}）` });
                  return;
                }
                spawnCli(true);
              });
            }

          }

          let report: Awaited<ReturnType<typeof this.inbox.dispatch>>;
          try {
            report = await this.inbox.dispatch(node.id, state.id, fullPrompt, timeoutMs);
          } finally {
            this.inbox.unmarkProtocolDriven(node.id);
          }
          scheduleRelease();
          output = report.output ?? report.summary ?? '';
          // multi-trigger fan-out: agent may name several edges comma-separated
          // (AI-chosen conditional branching — fire every matching arrow)
          for (const t of String(report.trigger ?? '').split(',').map((x) => x.trim()).filter(Boolean)) {
            if (!reportTriggers.includes(t)) reportTriggers.push(t);
          }
          nr.tail = output.slice(-1500);
        }
      } catch (err) {
        scheduleRelease();
        failed = err instanceof Error ? err : new Error(String(err));
      }
      }
    } else if (!adapter) {
      failed = new Error(`未知 adapter: ${node.adapter}`);
    } else {
      try {
        const result = await adapter.run({
          prompt: fullPrompt,
          workdir: node.workdir || process.cwd(),
          config: node.config ?? {},
          visit,
          input: state.input,
          signal: abort.signal,
          onOutput: (chunk: string) => {
            if (chunk.startsWith('')) {
              // full-refresh marker used by observer (transcript re-reads)
              nr.tail = chunk.slice(1).slice(-1500);
            } else {
              nr.tail = (nr.tail + chunk).slice(-1500);
              output += chunk;
            }
            for (const t of parseTriggers(chunk)) {
              if (!nr.triggers.includes(t)) {
                nr.triggers.push(t);
                this.log(state, 'trigger', node.id, undefined, `「${node.label}」发出触发信号 [[trigger:${t}]]`);
              }
            }
            this.emitUpdate(state);
          },
        });
        output = result.output || output;
      } catch (err) {
        failed = err instanceof Error ? err : new Error(String(err));
      }
    }

    // authoritative trigger determination: ONLY markers end-anchored in the
    // final output (last non-empty lines) count for routing — the protocol is
    // "最后一行单独输出". stream-latched triggers were display-only: agents
    // mid-turn write things like "要不要 break 呢 [[trigger:break]]" or quote
    // the instruction itself, and naive latching converts those walk-backs
    // into phantom routing decisions (postmortem 2026-12-05: reviewer node's
    // final output said only done, yet a mid-turn break mention killed the
    // loop on iteration ONE). MCP-report triggers (intentional tool param)
    // survive; everything else derives strictly from the final text.
    const endLines = output.split(String.fromCharCode(10)).map((l) => l.trim()).filter(Boolean).slice(-3).join(String.fromCharCode(10));
    nr.triggers = [...new Set([...reportTriggers, ...parseTriggers(endLines)])];

    nr.endedAt = Date.now();

    if (failed) {
      nr.status = 'failed';
      nr.error = failed.message;
      nr.output = output;
      appendOutputRecord(node.id, {
        ts: Date.now(), runId: state.id, visit, status: 'failed',
        output: output.slice(0, 20000), triggers: [...nr.triggers], error: failed.message,
      });
      this.log(state, 'node-fail', node.id, undefined, `「${node.label}」失败: ${failed.message}`);
      this.emitUpdate(state);
      this.fireEdges(entry, node, (e) => e.on === 'fail');
      return;
    }

    nr.status = 'done';
    nr.output = output;
    appendOutputRecord(node.id, {
      ts: Date.now(), runId: state.id, visit, status: 'done',
      output: output.slice(0, 20000), triggers: [...nr.triggers],
    });
    this.log(state, 'node-done', node.id, undefined, `「${node.label}」完成，输出 ${output.length} 字符${nr.triggers.length ? `，triggers: ${nr.triggers.join(', ')}` : ''}`);
    this.emitUpdate(state);

    // break: agent 判定循环已收敛——本次完成不触发任何出边，链式反应就此终止
    if (nr.triggers.includes('break')) {
      this.log(state, 'node-done', node.id, undefined, `「${node.label}」发出 break——循环终止，不再触发下游`);
      this.emitUpdate(state);
      return;
    }

    this.fireEdges(entry, node, (e) => {
      if (e.on === 'complete') return true;
      if (e.on.startsWith('trigger:')) return nr.triggers.includes(e.on.slice('trigger:'.length));
      return false;
    });
  }

  private fireEdges(
    entry: RunEntry,
    sourceNode: AgentNode,
    matchesType: (e: FlowEdge) => boolean,
  ): void {
    const { graph, state } = entry;
    const nr = state.nodes[sourceNode.id];
    const outEdges = graph.edges.filter((e) => e.source === sourceNode.id);

    for (const edge of outEdges) {
      const target = graph.nodes.find((n) => n.id === edge.target);
      if (!target) continue;

      if (!matchesType(edge)) {
        if (edge.on.startsWith('trigger:') && nr.status === 'done') {
          this.log(
            state,
            'edge-skip',
            sourceNode.id,
            edge.id,
            `边「${sourceNode.label} → ${target.label}」等待 [[trigger:${edge.on.slice('trigger:'.length)}]]，未触发`,
          );
        }
        continue;
      }

      if (edge.condition) {
        const ok = evalCondition(edge.condition, {
          output: nr.output,
          triggers: nr.triggers,
          input: state.input,
          nodes: this.nodeScope(state),
        });
        if (!ok) {
          this.log(state, 'edge-skip', sourceNode.id, edge.id, `边「${sourceNode.label} → ${target.label}」条件不满足: ${edge.condition}`);
          this.emitUpdate(state);
          continue;
        }
      }

      this.log(state, 'edge-fire', sourceNode.id, edge.id, `箭头触发：「${sourceNode.label}」→「${target.label}」(${edge.on})`);
      this.emitUpdate(state);
      this.triggerTarget(entry, target, sourceNode.id, edge.id);
    }
    this.emitUpdate(state);
  }
}
