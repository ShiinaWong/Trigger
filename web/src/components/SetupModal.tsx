import { useEffect, useState } from 'react';
import type { InstallStatus, Vendor } from '../types';

// First-run setup: one-click install of the trigger skill + MCP registration
// into each agent on this machine.

const VENDOR_LABEL: Record<Vendor, string> = {
  devin: 'Devin',
  codex: 'Codex',
  antigravity: 'Antigravity',
  dsh: 'DeepSeek (dsh)',
};

interface InstallResult {
  vendor: Vendor;
  ok: boolean;
  written: string[];
  notes: string[];
  error?: string;
}

export function SetupModal({ onClose }: { onClose: () => void }) {
  const [status, setStatus] = useState<InstallStatus[]>([]);
  const [results, setResults] = useState<Record<string, InstallResult>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = () => {
    void fetch('/api/install/status')
      .then((r) => r.json())
      .then((j) => setStatus(j as InstallStatus[]));
  };

  useEffect(refresh, []);

  const install = async (vendor?: Vendor) => {
    setBusy(vendor ?? 'all');
    const r = await fetch('/api/install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(vendor ? { vendor } : {}),
    });
    const j = (await r.json()) as InstallResult | InstallResult[];
    if (Array.isArray(j)) {
      const map: Record<string, InstallResult> = {};
      for (const item of j) map[item.vendor] = item;
      setResults((prev) => ({ ...prev, ...map }));
    } else {
      setResults((prev) => ({ ...prev, [j.vendor]: j }));
    }
    setBusy(null);
    refresh();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>一键安装 Trigger Skill</h2>
        <p className="modal-intro">
          把 trigger 协议（SKILL.md）和 MCP 控制面注册进各 agent。装完后，在任意会话里输入{' '}
          <code>/trigger create</code> 即可创建面板节点，或用配对码接入已有节点。
        </p>
        {status.map((s) => {
          const r = results[s.vendor];
          const installed = s.skillInstalled && s.mcpInstalled;
          return (
            <div key={s.vendor} className="install-row">
              <div className="install-vendor">{VENDOR_LABEL[s.vendor]}</div>
              <div className="install-state">
                {s.manualOnly ? (
                  <span className="install-chip manual">剪贴板模式（免安装）</span>
                ) : installed ? (
                  <span className="install-chip ok">✓ 已安装</span>
                ) : (
                  <span className="install-chip missing">
                    {s.skillInstalled ? '' : 'skill 缺失 '}
                    {s.mcpInstalled ? '' : 'mcp 缺失'}
                  </span>
                )}
                {r?.notes.map((n, i) => (
                  <div key={i} className="install-note">
                    {n}
                  </div>
                ))}
                {r?.error ? <div className="install-error">{r.error}</div> : null}
              </div>
              {!s.manualOnly ? (
                <button disabled={busy !== null} onClick={() => void install(s.vendor)}>
                  {installed ? '重新安装' : '安装'}
                </button>
              ) : null}
            </div>
          );
        })}
        <div className="modal-actions">
          <button className="primary" disabled={busy !== null} onClick={() => void install()}>
            全部安装
          </button>
          <button onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  );
}
