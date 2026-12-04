import { useEffect, useRef, useState } from 'react';
import type { Vendor } from '../types';

// Panel-spawned session dialog: pick vendor / workspace / model, write the
// prompt — the panel creates a real session in that agent with the trigger
// protocol baked in. No need to open the vendor's desktop app at all.

interface Capability {
  vendor: Vendor;
  spawnable: boolean;
  reason?: string;
  models: { value: string; name: string }[];
}

export interface SpawnSpec {
  vendor: Vendor;
  cwd: string;
  model?: string;
  thoughtLevel?: string;
  speed?: string;
  prompt: string;
  label: string;
}

interface CatalogEntry {
  id: string;
  name: string;
  currentValue: string;
  options: { value: string; name: string }[];
}

const VENDOR_LABEL: Record<string, string> = {
  devin: 'Devin',
  codex: 'Codex',
  antigravity: 'Antigravity',
  dsh: 'dsh',
};

// antigravity models are two-dimensional: family × strength, composed into
// `<family>-<strength>` for the agentapi control plane. tier availability is
// probe-verified per family (0.2.1); flash_lite is a flat alias with no tiers.
const AGY_MATRIX: Record<string, string[]> = {
  'gemini-4-hydrogen': ['low', 'medium', 'high'],
  'gemini-4-neon': ['low', 'medium', 'high', 'xhigh'],
  'gemini-4-carbon': ['low', 'medium', 'high'],
  'claude-opus-5-5': ['low', 'medium', 'high', 'max'],
  'claude-sonnet-5-5': ['low', 'medium', 'high'],
  'flash_lite': [],
};

export function CreateSpawnDialog(props: {
  onClose: () => void;
  onSpawn: (spec: SpawnSpec) => void;
}) {
  const [caps, setCaps] = useState<Capability[]>([]);
  const [vendor, setVendor] = useState<Vendor>('devin');
  const [cwd, setCwd] = useState('');
  const [model, setModel] = useState('');
  const [models, setModels] = useState<{ value: string; name: string }[]>([]);
  const [prompt, setPrompt] = useState('');
  const [label, setLabel] = useState('');
  const [workspaces, setWorkspaces] = useState<string[]>([]);
  const lastAutoCwd = useRef('');
  const [authLaunched, setAuthLaunched] = useState(false);
  const [thoughtLevel, setThoughtLevel] = useState('');
  const [speed, setSpeed] = useState('');
  const [agyFamily, setAgyFamily] = useState('');
  const [agyStrength, setAgyStrength] = useState('');
  const [catalog, setCatalog] = useState<CatalogEntry[]>([]);
  const [apiKey, setApiKey] = useState('');
  const [keySaved, setKeySaved] = useState(false);
  const refetchModels = () => {
    void fetch(`/api/spawn/models?vendor=${vendor}`).then((r) => r.json()).then((j: { models: { value: string; name: string }[] }) => {
      setModels(j.models);
    });
    if (vendor === 'devin') {
      void fetch('/api/spawn/config-catalog').then((r) => r.json()).then((j: { catalog: CatalogEntry[]; hasStoredKey: boolean }) => {
        setCatalog(j.catalog ?? []);
        setKeySaved(!!j.hasStoredKey);
      });
    }
  };
  const refetchCaps = async () => {
    const c = await (await fetch('/api/spawn/capabilities')).json() as Capability[];
    setCaps(c);
    setAuthLaunched(false);
    refetchModels();
  };
  // after launching the browser auth flow, poll until it completes — the model
  // list then refreshes in place, no second click, no reopening the dialog
  const pollAuth = () => {
    let tries = 0;
    const tick = setInterval(() => {
      tries += 1;
      void fetch('/api/spawn/capabilities').then((r) => r.json()).then((c: Capability[]) => {
        const now = c.find((x) => x.vendor === vendor);
        if (now?.spawnable || tries > 14) {
          clearInterval(tick);
          setCaps(c);
          setAuthLaunched(false);
          refetchModels();
        }
      });
    }, 3000);
  };

  useEffect(() => {
    void fetch('/api/spawn/capabilities').then((r) => r.json()).then((c: Capability[]) => {
      setCaps(c);
      const first = c.find((x) => x.spawnable);
      if (first) setVendor(first.vendor);
    });
  }, []);

  useEffect(() => {
    setModel('');
    void fetch(`/api/spawn/models?vendor=${vendor}`).then((r) => r.json()).then((j: { models: { value: string; name: string }[] }) => {
      setModels(j.models);
    });
    if (vendor === 'devin') {
      void fetch('/api/spawn/config-catalog').then((r) => r.json()).then((j: { catalog: CatalogEntry[]; hasStoredKey: boolean }) => {
        setCatalog(j.catalog ?? []);
        setKeySaved(!!j.hasStoredKey);
      });
    }
    // per-vendor default workspace: each agent has its own habitual cwd, harvested
    // from its recent sessions. auto-switch on vendor change — but never stomp a
    // path the user typed/picked manually (detected by diverging from the last
    // auto-applied value).
    void fetch(`/api/spawn/workspaces?vendor=${vendor}`).then((r) => r.json()).then((w: string[]) => {
      setWorkspaces(w);
      setCwd((cur) => {
        if (!cur || cur === lastAutoCwd.current) {
          lastAutoCwd.current = w[0] ?? '';
          return w[0] ?? cur;
        }
        return cur;
      });
    });
  }, [vendor]);

  const catalogOf = (id: string) => catalog.find((c) => c.id === id);
  const thoughtOptions = catalogOf('thought_level')?.options ?? [
    { value: 'medium', name: 'Medium' },
    { value: 'high', name: 'High' },
    { value: 'max', name: 'Max' },
  ];
  const speedOptions = catalogOf('speed')?.options ?? [
    { value: 'standard', name: 'Standard' },
    { value: 'ultrafast', name: 'Ultrafast' },
  ];

  const cap = caps.find((c) => c.vendor === vendor);
  const valid = cwd.trim() && prompt.trim() && cap?.spawnable;

  return (
    <div className="modal-backdrop" onClick={props.onClose}>
      <div className="modal spawn-modal" onClick={(e) => e.stopPropagation()}>
        <h2>创建 Agent 会话</h2>
        <div className="modal-intro">面板直接在该 agent 里创建一个真实会话，自带 trigger 接入——不用打开它的桌面端。</div>

        <div className="spawn-vendors">
          {(['devin', 'codex', 'antigravity', 'dsh'] as Vendor[]).map((v) => {
            const c = caps.find((x) => x.vendor === v);
            return (
              <button
                key={v}
                className={`spawn-vendor-chip ${vendor === v ? 'active' : ''} ${c && !c.spawnable ? 'disabled' : ''}`}
                title={c?.spawnable ? '' : c?.reason ?? ''}
                onClick={() => { setVendor(v); setAuthLaunched(false); }}
              >
                {VENDOR_LABEL[v]}
                {c && !c.spawnable && <span className="spawn-lock">需登录CLI</span>}
              </button>
            );
          })}
        </div>
        {cap && !cap.spawnable ? (
          <div
            className="spawn-warn actionable"
            title="一键登录"
            onClick={() => {
              if (authLaunched) { void refetchCaps(); return; }
              pollAuth();
              void fetch('/api/spawn/auth', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ vendor }),
              }).then(() => setAuthLaunched(true));
            }}
          >
            {authLaunched
              ? vendor === 'devin'
                ? '浏览器授权页已打开——完成授权后点这里刷新状态。'
                : '终端窗口已弹出——按回车选浏览器登录，授权完成后点这里刷新状态。'
              : (cap.reason ?? '') + (vendor === 'devin' ? '——点这里一键登录，浏览器直接授权。' : '——点这里一键登录。')}
          </div>
        ) : null}
        {vendor === 'devin' && cap && !cap.spawnable ? (
          <div className="apikey-row">
            <input
              className="spawn-input mono"
              type="password"
              placeholder="或粘贴 API key——一次配置，永久免浏览器（存本地）"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <button
              type="button"
              disabled={!apiKey.trim()}
              onClick={() => {
                void fetch('/api/spawn/auth', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ vendor: 'devin', apiKey: apiKey.trim() }),
                }).then((r) => r.json()).then((j: { ok?: boolean; error?: string }) => {
                  if (j.ok) { void refetchCaps(); } else { setAuthLaunched(false); alert('key 认证失败：' + (j.error ?? '未知')); }
                });
              }}
            >
              用 key 登录
            </button>
          </div>
        ) : null}
        {vendor === 'devin' && keySaved && cap?.spawnable ? (
          <div className="kick-hint">✓ 已存 API key——以后启动自动登录，不再需要浏览器。</div>
        ) : null}

        <label className="spawn-label">节点名称</label>
        <input
          className="spawn-input"
          placeholder={prompt ? prompt.slice(0, 20) : '起个名字，如：前端写手'}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />

        <label className="spawn-label">工作区目录</label>
        <input
          className="spawn-input mono"
          placeholder="C:\path\to\project"
          value={cwd}
          onChange={(e) => setCwd(e.target.value)}
          list="ws-suggestions"
        />
        {typeof (window as unknown as { triggerDesktop?: { pickDirectory?: () => Promise<string | null> } }).triggerDesktop?.pickDirectory === 'function' ? (
          <button
            type="button"
            className="pick-dir-btn"
            title="用文件管理器选择目录"
            onClick={() => {
              void (window as unknown as { triggerDesktop: { pickDirectory: () => Promise<string | null> } }).triggerDesktop.pickDirectory().then((dir) => { if (dir) setCwd(dir); });
            }}
          >
            📁 浏览…
          </button>
        ) : null}
        <datalist id="ws-suggestions">
          {workspaces.map((w) => <option key={w} value={w} />)}
        </datalist>

        <label className="spawn-label">模型{models.length === 0 ? '（可留空用默认）' : ''}</label>
        {vendor === 'devin' && models.length > 0 ? (
          <select className="spawn-input" value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="">默认（SWE-2）</option>
            {models.map((m) => (
              <option key={m.value} value={m.value}>
                {m.name}
              </option>
            ))}
          </select>
        ) : vendor === 'antigravity' ? (
          <div className="spawn-config-row">
            <div className="spawn-config-cell">
              <select className="spawn-input" value={agyFamily} onChange={(e) => { setAgyFamily(e.target.value); setAgyStrength(''); }}>
                <option value="">默认模型族</option>
                {Object.keys(AGY_MATRIX).map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div className="spawn-config-cell">
              <select className="spawn-input" value={agyStrength} onChange={(e) => setAgyStrength(e.target.value)} disabled={!agyFamily || (AGY_MATRIX[agyFamily] ?? []).length === 0}>
                <option value="">{agyFamily && (AGY_MATRIX[agyFamily] ?? []).length === 0 ? '无强度档位' : '默认强度'}</option>
                {(AGY_MATRIX[agyFamily] ?? []).map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
        ) : models.length > 0 ? (
          <select className="spawn-input" value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="">默认</option>
            {models.map((m) => (
              <option key={m.value} value={m.value}>{m.name}</option>
            ))}
          </select>
        ) : (
          <input
            className="spawn-input mono"
            placeholder="默认"
            value={model}
            onChange={(e) => setModel(e.target.value)}
          />
        )}

        {vendor === 'devin' ? (
          <div className="spawn-config-row">
            <div className="spawn-config-cell">
              <label className="spawn-label">思考强度</label>
              <select className="spawn-input" value={thoughtLevel} onChange={(e) => setThoughtLevel(e.target.value)}>
                <option value="">默认（High）</option>
                {thoughtOptions.map((o) => (
                  <option key={o.value} value={o.value}>{o.name}</option>
                ))}
              </select>
            </div>
            <div className="spawn-config-cell">
              <label className="spawn-label">速度</label>
              <select className="spawn-input" value={speed} onChange={(e) => setSpeed(e.target.value)}>
                <option value="">默认（Standard）</option>
                {speedOptions.map((o) => (
                  <option key={o.value} value={o.value}>{o.name}</option>
                ))}
              </select>
            </div>
          </div>
        ) : null}

        <label className="spawn-label">初始任务提示词</label>
        <textarea
          className="spawn-prompt"
          rows={5}
          placeholder={'这个 agent 要干什么。流程跑起来后，箭头会接着给它派活。'}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />

        <div className="modal-actions">
          <button onClick={props.onClose}>取消</button>
          <button
            className="primary"
            disabled={!valid}
            onClick={() => {
              props.onSpawn({
                vendor,
                cwd: cwd.trim(),
                model: vendor === 'antigravity'
                  ? (agyFamily ? (agyStrength ? `${agyFamily}-${agyStrength}` : agyFamily) : undefined)
                  : model.trim() || undefined,
                thoughtLevel: thoughtLevel || undefined,
                speed: speed || undefined,
                prompt: prompt.trim(),
                label: label.trim() || prompt.trim().slice(0, 24) || VENDOR_LABEL[vendor],
              });
              props.onClose();
            }}
          >
            创建会话
          </button>
        </div>
      </div>
    </div>
  );
}
