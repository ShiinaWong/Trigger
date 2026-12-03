import { useEffect, useState } from 'react';
import type { SessionInfo, Vendor } from '../types';

// Left sidebar: live sessions discovered on this machine, grouped by vendor.
// Drag any of them onto the canvas to create a bound session node.

const VENDOR_META: Record<Vendor, { icon: string; label: string; hint?: string }> = {
  devin: { icon: '◆', label: 'Devin' },
  codex: { icon: '◈', label: 'Codex' },
  antigravity: { icon: '▲', label: 'Antigravity' },
  dsh: { icon: '●', label: 'DeepSeek (dsh)', hint: '会话在云端，需用 /trigger create 接入' },
};

function timeAgo(mtime: number): string {
  if (!mtime) return '';
  const diff = Date.now() - mtime;
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min}分钟前`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}小时前`;
  return `${Math.floor(h / 24)}天前`;
}

export function SessionsSidebar({ refreshKey }: { refreshKey: number }) {
  const [sessions, setSessions] = useState<Record<string, SessionInfo[]>>({});
  const [collapsed, setCollapsedState] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('trigger-vendor-collapsed') ?? '{}') as Record<string, boolean>; } catch { return {}; }
  });
  const setCollapsed = (up: (prev: Record<string, boolean>) => Record<string, boolean>) => {
    setCollapsedState((prev) => {
      const next = up(prev);
      localStorage.setItem('trigger-vendor-collapsed', JSON.stringify(next));
      return next;
    });
  };

  useEffect(() => {
    let stopped = false;
    const load = () => {
      void fetch('/api/vendor-sessions')
        .then((r) => r.json())
        .then((j) => { if (!stopped) setSessions(j as Record<string, SessionInfo[]>); })
        .catch(() => undefined);
    };
    load();
    // live poll — sessions spawn mid-flow and the user drags them in while
    // the graph runs; a static list forced a panel restart to see newcomers
    const timer = setInterval(load, 12000);
    return () => { stopped = true; clearInterval(timer); };
  }, [refreshKey]);

  return (
    <div className="sessions-sidebar">
      <div className="sessions-title">本机会话 — 拖入画布</div>
      {(Object.keys(VENDOR_META) as Vendor[]).map((vendor) => {
        const list = sessions[vendor] ?? [];
        const meta = VENDOR_META[vendor];
        const isCollapsed = collapsed[vendor];
        return (
          <div key={vendor} className={`vendor-group ${isCollapsed ? 'vg-collapsed' : 'vg-open'}`}>
            <div
              className="vendor-header"
              onClick={() => setCollapsed((c) => ({ ...c, [vendor]: !c[vendor] }))}
            >
              <span className="vendor-icon">{meta.icon}</span>
              <span>{meta.label}</span>
              <span className="vendor-count">{list.length}</span>
              <span className="vendor-caret">{isCollapsed ? '▸' : '▾'}</span>
            </div>
            {!isCollapsed ? (
              <div className="vendor-sessions">
                {list.length === 0 ? (
                  <div className="session-empty">{meta.hint ?? '未发现本地会话'}</div>
                ) : (
                  list.map((s) => (
                    <div
                      key={s.sessionId + (s.path ?? '')}
                      className="session-card"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/trigger-session', JSON.stringify(s));
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      title={s.name}
                    >
                      <div className="session-name">{s.name}</div>
                      <div className="session-meta">{timeAgo(s.mtime)}</div>
                    </div>
                  ))
                )}
              </div>
            ) : null}
          </div>
        );
      })}
      <div className="sessions-footnote">
        拖会话到画布生成节点，节点继承会话名。或在 agent 会话里输入 <code>/trigger create</code> 自行创建节点。
      </div>
    </div>
  );
}
