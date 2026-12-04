import { useEffect, useState } from 'react';
import type { AgentNode, FlowEdge, NodeRun, Vendor, ControlTier } from '../types';
import { SessionControls } from './SessionControls';
import { AGY_MATRIX, parseAgyModel } from '../agyModels';

interface CatalogEntry {
  id: string;
  name: string;
  currentValue: string;
  options: { value: string; name: string }[];
}

// devin session nodes expose the same per-session config the spawn dialog has:
// model / thought level / speed. edits write to node config AND apply live to
// the running session through the ACP control plane when one is linked.
// codex/dsh/antigravity model picker for session nodes. antigravity composes
// family×strength (creation-time only — agentapi cannot re-model a live
// conversation); codex/dsh are flat single selects. writes cfg.model.
function CliModelConfig(props: { vendor: string; cfg: Record<string, unknown>; setCfg: (p: Record<string, unknown>) => void }) {
  const { vendor, cfg, setCfg } = props;
  const [flatModels, setFlatModels] = useState<{ value: string; name: string }[]>([]);
  useEffect(() => {
    if (vendor === 'antigravity') return;
    void fetch(`/api/spawn/models?vendor=${vendor}`).then((r) => r.json()).then((j: { models: { value: string; name: string }[] }) => setFlatModels(j.models ?? [])).catch(() => undefined);
  }, [vendor]);
  const model = String(cfg.model ?? '');
  const bound = Boolean(cfg.sessionId);

  if (vendor === 'antigravity') {
    const { family, strength } = parseAgyModel(model);
    const tiers = AGY_MATRIX[family] ?? [];
    const compose = (f: string, s: string) => (f ? (s ? `${f}-${s}` : f) : undefined);
    return (
      <>
        <label>
          模型族{bound ? '（仅新建会话时生效）' : ''}
          <select value={family} onChange={(e) => setCfg({ model: compose(e.target.value, '') })}>
            <option value="">默认</option>
            {Object.keys(AGY_MATRIX).map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </label>
        <label>
          强度
          <select
            value={strength}
            disabled={!family || tiers.length === 0}
            onChange={(e) => setCfg({ model: compose(family, e.target.value) })}
          >
            <option value="">{family && tiers.length === 0 ? '无档位' : '族默认'}</option>
            {tiers.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      </>
    );
  }
  if (flatModels.length === 0) return null;
  return (
    <label>
      模型
      <select value={model} onChange={(e) => setCfg({ model: e.target.value || undefined })}>
        <option value="">默认</option>
        {flatModels.map((m) => <option key={m.value} value={m.value}>{m.name}</option>)}
      </select>
    </label>
  );
}

function DevinSessionConfig(props: { cfg: Record<string, unknown>; setCfg: (p: Record<string, unknown>) => void }) {
  const { cfg, setCfg } = props;
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [applied, setApplied] = useState('');
  const [effectiveModel, setEffectiveModel] = useState('');
  useEffect(() => {
    void fetch('/api/spawn/config-catalog').then((r) => r.json()).then((j: { catalog: CatalogEntry[] }) => setCatalog(j.catalog ?? []));
  }, []);
  const sessionId = cfg.sessionId as string | undefined;
  // the bound session's ACTUAL effective model — the catalog probe only knows
  // fresh-session defaults, which lies about sessions already running e.g. max
  useEffect(() => {
    if (!sessionId) { setEffectiveModel(''); return; }
    void fetch(`/api/session/effective-config?sessionId=${encodeURIComponent(sessionId)}`)
      .then((r) => r.json())
      .then((j: { found?: boolean; model?: string }) => {
        const m = j.found && j.model ? j.model : '';
        setEffectiveModel(m);
        // backfill legacy nodes (drag-in created them without a model) so the
        // graph tells the truth and self-heal recreation keeps the right model
        if (m && !cfg.model) setCfg({ model: m });
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  const change = (configId: string, value: string) => {
    setCfg({ [configId === 'thought_level' ? 'thoughtLevel' : configId]: value || undefined });
    if (sessionId && value) {
      void fetch('/api/session/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vendor: 'devin', sessionId, configId, value }),
      }).then((r) => r.json()).then((j: { ok?: boolean }) => {
        if (j.ok) {
          setApplied(configId);
          setTimeout(() => setApplied(''), 1800);
        }
      });
    }
  };

  const sel = (configId: string, label: string, fallback: { value: string; name: string }[]) => {
    const entry = catalog.find((c) => c.id === configId);
    const options = entry?.options?.length ? entry.options : fallback;
    const key = configId === 'thought_level' ? 'thoughtLevel' : configId;
    const cur = String(cfg[key] ?? '');
    // empty-option label: with a bound session the honest reading is "follow
    // the session's own current value" — the probe default only describes
    // fresh sessions and actively misleads otherwise
    const nameOf = (v: string) => options.find((o) => o.value === v)?.name ?? v;
    let emptyLabel: string;
    if (sessionId) {
      const eff = configId === 'model' ? effectiveModel : '';
      emptyLabel = eff ? `跟随会话（当前：${nameOf(eff)}）` : '跟随会话当前配置';
    } else {
      emptyLabel = `默认${entry?.currentValue ? `（${nameOf(entry.currentValue)}）` : ''}`;
    }
    return (
      <label>
        {label}
        {applied === configId ? <span className="install-chip ok"> ✓ 已应用到运行会话</span> : null}
        <select value={cur} onChange={(e) => change(configId, e.target.value)}>
          <option value="">{emptyLabel}</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.name}</option>
          ))}
        </select>
      </label>
    );
  };

  if (!catalog.length) return null;
  return (
    <div className="devin-session-config">
      {sel('model', '模型', [])}
      {sel('thought_level', '思考强度', [
        { value: 'medium', name: 'Medium' },
        { value: 'high', name: 'High' },
        { value: 'max', name: 'Max' },
      ])}
      {sel('speed', '速度', [
        { value: 'standard', name: 'Standard' },
        { value: 'ultrafast', name: 'Ultrafast' },
      ])}
      {sessionId ? null : <div className="kick-hint">未关联运行会话——配置会在创建/接入时生效。</div>}
    </div>
  );
}

// Right-hand inspector: edits whichever node or edge is selected,
// and shows live output during a run.

const ADAPTERS = [
  { value: 'session', label: 'session — 真实 agent 会话（devin/codex/dsh）' },
  { value: 'mock', label: 'mock — 离线模拟（演示/测试）' },
  { value: 'claude', label: 'claude — Claude Code CLI' },
  { value: 'codex', label: 'codex — Codex CLI' },
  { value: 'gemini', label: 'gemini — Gemini CLI' },
  { value: 'shell', label: 'shell — 任意命令' },
  { value: 'observer', label: 'observer — 观察现有会话文件' },
];

export function NodeInspector(props: {
  node: AgentNode;
  run?: NodeRun;
  adapterInfo: { kind: string; unavailableReason: string | null }[];
  outgoingTriggers?: { name: string; targetLabel: string; edgeLabel?: string }[];
  onChange: (n: AgentNode) => void;
  onDelete: () => void;
}) {
  const { node, run, adapterInfo } = props;
  const set = (patch: Partial<AgentNode>) => props.onChange({ ...node, ...patch });
  const cfg = (node.config ?? {}) as Record<string, unknown>;
  const setCfg = (patch: Record<string, unknown>) => set({ config: { ...cfg, ...patch } });
  const unavailable = adapterInfo.find((a) => a.kind === node.adapter)?.unavailableReason;

  return (
    <div className="inspector">
      <h3>节点</h3>
      <label>
        名称
        <input value={node.label} onChange={(e) => set({ label: e.target.value })} />
      </label>
      <label>
        Adapter
        <select value={node.adapter} onChange={(e) => set({ adapter: e.target.value as AgentNode['adapter'] })}>
          {ADAPTERS.map((a) => (
            <option key={a.value} value={a.value}>
              {a.label}
            </option>
          ))}
        </select>
      </label>
      {unavailable ? <div className="warn">{unavailable}</div> : null}
      <label className="row">
        <input type="checkbox" checked={node.start ?? false} onChange={(e) => set({ start: e.target.checked })} />
        起始节点（运行开始时自动触发）
      </label>
      <label>
        汇合模式
        <select value={node.join ?? 'any'} onChange={(e) => set({ join: e.target.value as 'any' | 'all' })}>
          <option value="any">any — 任一箭头触发即运行</option>
          <option value="all">all — 等所有上游分支都到位（并行汇合）</option>
        </select>
      </label>
      <label>
        Prompt 模板（支持 {'{{input}}'}、{'{{nodes.节点id.output}}'}）
        <textarea
          rows={8}
          value={node.promptTemplate}
          onChange={(e) => set({ promptTemplate: e.target.value })}
        />
      </label>
      <label>
        工作目录（可选）
        <input value={node.workdir ?? ''} onChange={(e) => set({ workdir: e.target.value })} placeholder="留空用服务器目录" />
      </label>

      {node.adapter === 'mock' ? (
        <>
          <label>
            mock 延迟 ms
            <input
              type="number"
              value={typeof cfg.delayMs === 'number' ? cfg.delayMs : 1200}
              onChange={(e) => setCfg({ delayMs: Number(e.target.value) })}
            />
          </label>
          <label>
            mock 输出（每行一轮 = sequence；可用 [[trigger:xxx]]）
            <textarea
              rows={5}
              value={Array.isArray(cfg.sequence) ? (cfg.sequence as string[]).join('\n----\n') : String(cfg.response ?? '')}
              onChange={(e) => {
                const parts = e.target.value.split('\n----\n');
                if (parts.length > 1) setCfg({ sequence: parts, response: undefined });
                else setCfg({ response: e.target.value, sequence: undefined });
              }}
            />
          </label>
        </>
      ) : null}

      {node.adapter === 'shell' ? (
        <label>
          shell 命令（{'{{prompt}}'} 会被替换）
          <textarea rows={2} value={String(cfg.command ?? '')} onChange={(e) => setCfg({ command: e.target.value })} />
        </label>
      ) : null}

      {node.adapter === 'session' ? (
        <>
          <label>
            厂商
            <select
              value={String(cfg.vendor ?? 'codex')}
              onChange={(e) => setCfg({ vendor: e.target.value as Vendor })}
            >
              <option value="codex">codex</option>
              <option value="devin">devin</option>
              <option value="antigravity">antigravity</option>
              <option value="dsh">dsh</option>
            </select>
          </label>
          {String(cfg.vendor ?? '') !== 'antigravity' ? (
            <label>
              控制层
              <select value={String(cfg.tier ?? 'mcp')} onChange={(e) => setCfg({ tier: e.target.value as ControlTier })}>
                <option value="mcp">mcp — 会话通过 trigger 工具自驱动（推荐）</option>
                <option value="headless">headless — 面板直接 spawn CLI（仅 codex/devin，全自动）</option>
                <option value="clipboard">clipboard — 复制粘贴半自动 + 手动完成</option>
              </select>
            </label>
          ) : null}
          {cfg.sessionId ? (
            <div className="session-binding-info">
              绑定会话：<code>{String(cfg.sessionId).slice(0, 18)}</code>
              {cfg.sessionName ? <span>（{String(cfg.sessionName)}）</span> : null}
            </div>
          ) : (
            <div className="warn">未绑定具体会话 — agent 用配对码接入后自动绑定</div>
          )}
          {String(cfg.vendor ?? '') === 'devin' ? <DevinSessionConfig cfg={cfg} setCfg={setCfg} /> : null}
          {['codex', 'dsh', 'antigravity'].includes(String(cfg.vendor ?? '')) ? (
            <CliModelConfig vendor={String(cfg.vendor ?? '')} cfg={cfg} setCfg={setCfg} />
          ) : null}
          <label>
            重复触发时
            <select value={String(cfg.repeatMode ?? 'rerun')} onChange={(e) => setCfg({ repeatMode: e.target.value === 'rerun' ? undefined : e.target.value })}>
              <option value="rerun">重新运行 agent（默认）</option>
              <option value="replay">复读上轮输出 — 零 token，原样重放（含触发标记）</option>
            </select>
          </label>
          <label>
            一次性提示词（下次执行注入后自动清除）
            <textarea
              rows={2}
              value={String(cfg.oneShotPrompt ?? '')}
              onChange={(e) => setCfg({ oneShotPrompt: e.target.value || undefined })}
              placeholder="修修补补专用——例：整理时把 QA 数据也带上。有它时直抓自动升级为传输"
            />
          </label>
          {node.start ? (
            <label>
              启动时
              <select
                value={cfg.grabAtStart ? 'grab' : cfg.relayAtStart ? 'relay' : 'work'}
                onChange={(e) => setCfg({
                  relayAtStart: e.target.value === 'relay' ? true : undefined,
                  grabAtStart: e.target.value === 'grab' ? true : undefined,
                })}
              >
                <option value="work">正常执行任务（默认）</option>
                <option value="relay">传输已有产出 — agent 花少量 token 整理上文成果</option>
                <option value="grab">直抓上轮产出 — 零 token，不惊动 agent，面板直接读转录</option>
              </select>
            </label>
          ) : null}
          <SessionControls node={node} run={run} outgoingTriggers={props.outgoingTriggers ?? []} />
        </>
      ) : null}

      {node.adapter === 'observer' ? (
        <>
          <label>
            会话文件路径
            <input value={String(cfg.path ?? '')} onChange={(e) => setCfg({ path: e.target.value })} placeholder="C:\Users\...\.claude\projects\...\xxx.jsonl" />
          </label>
          <label>
            厂商
            <select value={String(cfg.vendor ?? 'claude')} onChange={(e) => setCfg({ vendor: e.target.value })}>
              <option value="claude">claude</option>
              <option value="codex">codex</option>
              <option value="gemini">gemini</option>
            </select>
          </label>
        </>
      ) : null}

      {run ? (
        <div className="run-output">
          <h4>
            运行输出 {run.status === 'running' ? '(进行中…)' : ''} {run.visits ? `· 第 ${run.visits} 次` : ''}
          </h4>
          {run.error ? <div className="error">{run.error}</div> : null}
          <pre>{run.output || run.tail || '（暂无输出）'}</pre>
        </div>
      ) : null}

      <OutputHistory nodeId={node.id} live={run} />

      <button className="danger" onClick={props.onDelete}>
        删除节点
      </button>
    </div>
  );
}

interface OutputRec {
  ts: number;
  runId: string;
  visit: number;
  status: 'done' | 'failed';
  output: string;
  triggers: string[];
  error?: string;
}

/** persistent per-node output archive — survives panel restarts, unlike run
 * state which is in-memory. answers "这个节点以前到底干了啥" after reopening. */
function OutputHistory(props: { nodeId: string; live?: NodeRun }) {
  const [records, setRecords] = useState<OutputRec[]>([]);
  const [open, setOpen] = useState(false);
  const liveKey = `${props.live?.visits ?? 0}:${props.live?.status ?? ''}`;
  useEffect(() => {
    if (!open) return;
    void fetch(`/api/outputs/${encodeURIComponent(props.nodeId)}`)
      .then((r) => r.json())
      .then((j: OutputRec[]) => setRecords(Array.isArray(j) ? j : []))
      .catch(() => undefined);
  }, [props.nodeId, open, liveKey]);
  return (
    <div className="run-output">
      <h4 style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => setOpen(!open)}>
        {open ? '▾' : '▸'} 输出档案（重启不丢{records.length ? ` · ${records.length} 条` : ''}）
      </h4>
      {open ? (
        records.length === 0 ? (
          <pre>（还没有归档输出——运行一次后这里会逐次记录）</pre>
        ) : (
          records.map((r, i) => (
            <details key={`${r.runId}-${r.visit}-${i}`} style={{ marginBottom: 6 }}>
              <summary style={{ cursor: 'pointer', fontSize: 12 }}>
                {new Date(r.ts).toLocaleString()} · 第 {r.visit} 次 ·{' '}
                {r.status === 'failed' ? '❌ 失败' : '✅ 完成'}
                {r.triggers.length ? ` · [${r.triggers.join(', ')}]` : ''} · {r.output.length} 字符
              </summary>
              {r.error ? <div className="error">{r.error}</div> : null}
              <pre style={{ whiteSpace: 'pre-wrap', maxHeight: 300, overflow: 'auto' }}>
                {r.output || '（空输出）'}
              </pre>
            </details>
          ))
        )
      ) : null}
    </div>
  );
}

export function EdgeInspector(props: {
  edge: FlowEdge;
  onChange: (e: FlowEdge) => void;
  onDelete: () => void;
}) {
  const { edge } = props;
  const set = (patch: Partial<FlowEdge>) => props.onChange({ ...edge, ...patch });
  const isTrigger = edge.on.startsWith('trigger:');
  const triggerName = isTrigger ? edge.on.slice('trigger:'.length) : '';

  return (
    <div className="inspector">
      <h3>箭头（触发器）</h3>
      <label>
        触发方式
        <select
          value={isTrigger ? 'trigger' : edge.on}
          onChange={(e) => {
            const v = e.target.value;
            if (v === 'trigger') set({ on: 'trigger:done' });
            else set({ on: v });
          }}
        >
          <option value="complete">complete — 上游完成即触发</option>
          <option value="trigger">trigger — 上游在会话内发出 [[trigger:名称]] 才触发</option>
          <option value="fail">fail — 上游失败时触发</option>
        </select>
      </label>
      {isTrigger ? (
        <label>
          trigger 名称（agent 输出 [[trigger:{triggerName || 'xxx'}]] 时走这条箭头）
          <input value={triggerName} onChange={(e) => set({ on: `trigger:${e.target.value}` })} />
        </label>
      ) : null}
      <label>
        附加条件（可选 JS 表达式，如 output.includes(&quot;错误&quot;)、triggers.includes(&quot;ok&quot;)）
        <input value={edge.condition ?? ''} onChange={(e) => set({ condition: e.target.value || undefined })} />
      </label>
      <label>
        标签
        <input value={edge.label ?? ''} onChange={(e) => set({ label: e.target.value })} />
      </label>
      <button className="danger" onClick={props.onDelete}>
        删除箭头
      </button>
    </div>
  );
}
