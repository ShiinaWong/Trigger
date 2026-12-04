import React from 'react';
import { useCurrentFrame } from 'remotion';
import { C, FONT } from '../tokens';
import { SESSIONS, EvRow, EVENT_KIND_COLOR } from '../data';

const island: React.CSSProperties = {
  background: 'rgba(250,247,241,0.88)',
  backdropFilter: 'blur(16px)',
  border: `1px solid ${C.hairline}`,
  borderRadius: 2,
  boxShadow: '0 8px 30px rgba(42,31,18,0.06)',
};

// ---------------- Toolbar ----------------
export const Toolbar: React.FC<{
  runStatus?: 'idle' | 'running' | 'done'; graphName?: string; pressRun?: boolean;
}> = ({ runStatus, graphName = '未命名流程', pressRun = false }) => {
  const btn: React.CSSProperties = {
    color: C.stone, fontSize: 12.5, padding: '6px 10px', borderRadius: 2, whiteSpace: 'nowrap',
    fontFamily: FONT.sans, display: 'inline-block',
  };
  return (
    <div style={{
      ...island, position: 'absolute', top: 12, left: 12, right: 12, height: 46,
      display: 'flex', alignItems: 'center', gap: 6, padding: '0 12px', zIndex: 20,
    }}>
      <span style={{ fontFamily: FONT.serif, fontWeight: 700, fontSize: 16, letterSpacing: '0.06em', color: C.ink }}>Trigger</span>
      <span style={{
        fontFamily: FONT.serif, fontSize: 13.5, fontWeight: 500, color: C.ink,
        padding: '3px 4px', marginLeft: 4, width: 132,
      }}>{graphName}</span>
      <span style={{ flex: 1 }} />
      <span style={btn}>载入示例…</span>
      <span style={btn}>已保存…</span>
      <span style={{ ...btn, color: C.maple, fontWeight: 600 }}>＋创建会话</span>
      <span style={btn}>＋节点</span>
      <span style={btn}>⊞ 棱镜光带</span>
      <span style={btn}>⊝ 安装 skill</span>
      <span style={btn}>⟳ 刷新会话记忆</span>
      <span style={btn}>保存</span>
      <span style={{
        ...btn, background: C.ink, color: C.ivory, fontWeight: 600, padding: '7px 16px',
        border: `1px solid ${C.ink}`,
        transform: pressRun ? 'scale(0.985)' : 'none',
        boxShadow: pressRun ? '0 6px 18px rgba(28,25,23,0.18)' : 'none',
      }}>▶ 运行</span>
      {runStatus && runStatus !== 'idle' && (
        <span style={{
          fontFamily: FONT.mono, fontSize: 10, letterSpacing: '0.06em', textTransform: 'uppercase',
          color: runStatus === 'running' ? C.amber : runStatus === 'done' ? C.celadon : C.ash,
          fontVariantNumeric: 'tabular-nums',
        }}>{runStatus === 'running' ? 'RUNNING' : 'DONE'}</span>
      )}
    </div>
  );
};

// ---------------- InputBar ----------------
export const InputBar: React.FC<{ text?: string; focused?: boolean; cursor?: boolean; placeholder?: string }> = ({
  text = '', focused = false, cursor = false, placeholder = '本次运行的总目标，模板中用 {{input}} 引用',
}) => {
  const f = useCurrentFrame();
  const blink = Math.floor(f / 15) % 2 === 0;
  return (
    <div style={{
      ...island, position: 'absolute', top: 70, left: '50%', transform: 'translateX(-50%)',
      width: 620, height: 38, display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px',
      background: focused ? C.card : 'rgba(245,240,230,0.9)',
      borderColor: focused ? 'rgba(196,92,28,0.55)' : C.hairline,
      zIndex: 20,
    }}>
      <span style={{
        fontFamily: FONT.mono, fontSize: 10, fontWeight: 500, letterSpacing: '0.14em', color: C.maple,
        whiteSpace: 'nowrap', display: 'flex', alignItems: 'center',
      }}>
        INPUT //
        <span style={{ display: 'inline-block', width: 1, height: 12, marginLeft: 10, background: 'rgba(28,25,23,0.15)' }} />
      </span>
      <span style={{ flex: 1, color: text ? C.ink : C.ash, fontSize: 13, fontFamily: FONT.sans, whiteSpace: 'pre' }}>
        {text || placeholder}
        {cursor && blink && <span style={{ display: 'inline-block', width: 2, height: 14, background: C.amber, verticalAlign: -2, marginLeft: 1 }} />}
      </span>
    </div>
  );
};

// ---------------- Sessions Sidebar (v2: 四厂商全显) ----------------
export const Sidebar: React.FC<{
  highlight?: string; borrowed?: string; x?: number; opacity?: number;
}> = ({ highlight, borrowed, x = 12, opacity = 1 }) => {
  const group = (name: string, label: string, count: number, items: string[][], open: boolean) => {
    const vcol = C.vendor[name] || C.ash;
    return (
      <div key={name} style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 6,
          fontFamily: FONT.mono, fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase',
          color: C.ash, padding: '9px 14px 4px',
        }}>
          <span style={{ fontSize: 8, opacity: 0.7 }}>{open ? '▾' : '▸'}</span>
          <span style={{ width: 2, height: 9, background: vcol, display: 'inline-block' }} />
          <span>{label}</span>
          <span style={{
            marginLeft: 'auto', fontSize: 9, padding: '0 5px',
            background: C.parchment, color: C.ash, borderRadius: 1, fontVariantNumeric: 'tabular-nums',
          }}>{count}</span>
        </div>
        {open && items.map(([title, time], i) => {
          const isHl = highlight === title;
          const isBorrowed = borrowed === title;
          return (
            <div key={i} style={{
              padding: '6px 10px', borderBottom: '1px solid rgba(34,29,24,0.06)',
              background: isHl ? C.inset : 'transparent',
              boxShadow: isHl ? `inset 2px 0 0 ${C.maple}` : 'none',
              opacity: isBorrowed ? 0.45 : 1,
            }}>
              {isBorrowed ? (
                <span style={{
                  display: 'block', fontSize: 12, color: C.ash,
                  border: '1px dashed rgba(87,80,73,0.4)', borderRadius: 2, padding: '2px 6px',
                }}>{title}</span>
              ) : (
                <span style={{ display: 'block', fontSize: 12, lineHeight: 1.35, color: C.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</span>
              )}
              <span style={{ fontFamily: FONT.mono, fontSize: 9, color: C.ash, letterSpacing: '0.04em', marginTop: 1, display: 'block' }}>{time}</span>
            </div>
          );
        })}
      </div>
    );
  };
  return (
    <div style={{
      ...island, position: 'absolute', top: 70, left: x, bottom: 12, width: 264,
      display: 'flex', flexDirection: 'column', overflow: 'hidden', zIndex: 20, opacity,
    }}>
      <div style={{
        fontFamily: FONT.serif, fontSize: 13, fontWeight: 700, color: C.ink, letterSpacing: '0.05em',
        padding: '11px 14px 8px', borderBottom: `1px solid ${C.hairline}`,
      }}>本机会话 — 拖入画布</div>
      <div style={{ flex: 1, overflow: 'hidden' }}>
        {group('devin', 'DEVIN', SESSIONS.devin.count, SESSIONS.devin.items.slice(0, 4), true)}
        {group('codex', 'CODEX', SESSIONS.codex.count, SESSIONS.codex.items.slice(0, 3), true)}
        {group('antigravity', 'ANTIGRAVITY', SESSIONS.antigravity.count, SESSIONS.antigravity.items, !SESSIONS.antigravity.collapsed)}
        {group('dsh', SESSIONS.dsh.label, SESSIONS.dsh.count, SESSIONS.dsh.items.slice(0, 3), true)}
      </div>
      <div style={{ padding: '8px 14px', fontSize: 10.5, lineHeight: 1.5, color: C.ash, borderTop: `1px solid ${C.hairline}` }}>
        拖会话到画布生成节点，节点继承会话上下文。
      </div>
    </div>
  );
};

// ---------------- MiniMap 右下小地图浮岛 ----------------
export const MiniMap: React.FC<{
  nodes?: { x: number; y: number; active?: boolean }[];
  opacity?: number;
}> = ({ nodes = [{ x: 0.48, y: 0.46, active: true }], opacity = 1 }) => (
  <div style={{
    ...island, position: 'absolute', right: 16, bottom: 52, width: 176, height: 108,
    zIndex: 20, opacity, padding: 8, overflow: 'hidden',
  }}>
    <div style={{
      position: 'absolute', inset: 8,
      background: 'rgba(243,238,228,0.65)', border: `1px solid ${C.hairline}`, borderRadius: 1,
    }}>
      <div style={{
        position: 'absolute', left: '12%', top: '14%', width: '74%', height: '72%',
        border: '1px solid rgba(28,25,23,0.16)', background: 'rgba(250,247,241,0.35)',
      }} />
      {nodes.map((n, i) => (
        <div key={i} style={{
          position: 'absolute', left: `${n.x * 100}%`, top: `${n.y * 100}%`,
          width: 20, height: 9, transform: 'translate(-50%,-50%)',
          background: n.active ? C.amber : C.ink, opacity: n.active ? 0.9 : 0.4, borderRadius: 1,
        }} />
      ))}
    </div>
  </div>
);

// ---------------- EventLog（单层精确排版 + 自动滚底） ----------------
export const EventLog: React.FC<{
  rows: EvRow[]; x: number; y: number; width: number; height?: number; fontSize?: number;
}> = ({ rows, x, y, width, height = 680, fontSize = 16 }) => {
  const rowH = Math.round(fontSize * 2.55);
  const padY = 14;
  const innerH = height - padY * 2 - 36; // 留出顶部标题栏高度
  const totalH = rows.length * rowH;
  const scrollY = Math.max(0, totalH - innerH);

  return (
    <div style={{
      ...island,
      position: 'absolute', left: x, top: y, width, height,
      background: 'rgba(245,240,230,0.92)',
      border: `1px solid ${C.hairline}`, borderRadius: 2,
      overflow: 'hidden', display: 'flex', flexDirection: 'column',
    }}>
      {/* 标题栏 */}
      <div style={{
        height: 36, flex: 'none', padding: '0 14px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        borderBottom: `1px solid ${C.hairline}`,
        fontFamily: FONT.mono, fontSize: 11, letterSpacing: '0.14em', color: C.ash,
      }}>
        <span>EVENT LOG // 运行实况</span>
        <span>{rows.length} EVENTS</span>
      </div>
      {/* 滚动区域 */}
      <div style={{ flex: 1, overflow: 'hidden', padding: `${padY}px 12px`, position: 'relative' }}>
        <div style={{ transform: `translateY(${-scrollY}px)` }}>
          {rows.map((r, i) => {
            const isTrigger = r.kind === 'trigger';
            const isBreak = isTrigger && r.msg.startsWith('break');
            return (
              <div key={i} style={{
                height: rowH, display: 'flex', alignItems: 'center', gap: 12,
                padding: '0 10px', borderRadius: 2,
                background: isBreak ? 'rgba(196,92,28,0.16)' : isTrigger ? 'rgba(196,92,28,0.09)' : 'transparent',
                boxShadow: isTrigger ? `inset 3px 0 0 ${C.maple}` : 'none',
                borderBottom: '1px solid rgba(34,29,24,0.045)',
              }}>
                <span style={{
                  fontFamily: FONT.mono, fontSize: fontSize * 0.82, color: C.ash,
                  width: 78, flex: 'none', fontVariantNumeric: 'tabular-nums',
                }}>{r.ts}</span>
                <span style={{
                  fontFamily: FONT.mono, fontSize: fontSize * 0.78, fontWeight: 600,
                  color: EVENT_KIND_COLOR[r.kind] || C.ash,
                  width: 102, flex: 'none', textTransform: 'uppercase', letterSpacing: '0.05em',
                }}>{r.kind}</span>
                <span style={{
                  fontFamily: FONT.sans, fontSize, fontWeight: isBreak ? 700 : 400,
                  color: isBreak ? C.maple : C.ink,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>{r.msg}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ---------------- Keycap 3D ----------------
export const Keycap: React.FC<{
  x: number; y: number; label: string; wide?: boolean; pressed?: boolean; scale?: number;
}> = ({ x, y, label, wide = false, pressed = false, scale = 1 }) => {
  const w = wide ? 180 : 120;
  const depth = pressed ? 4 : 10;
  return (
    <div style={{ position: 'absolute', left: x - w / 2, top: y - 60, width: w, height: 120, transform: `scale(${scale})`, transformOrigin: 'center' }}>
      <div style={{ position: 'absolute', left: 0, right: 0, top: depth, height: 120 - depth, background: '#151210', borderRadius: 14 }} />
      <div style={{
        position: 'absolute', left: 0, right: 0, top: pressed ? 6 : 0, height: 120 - depth,
        background: pressed ? '#36302B' : '#2A2522', borderRadius: 14,
        border: pressed ? `1px solid rgba(224,142,44,0.5)` : '1px solid rgba(250,247,241,0.08)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: FONT.mono, fontWeight: 600, fontSize: 36, color: C.ivory,
        boxShadow: pressed ? '0 2px 6px rgba(0,0,0,0.5)' : '0 10px 24px rgba(0,0,0,0.45)',
      }}>{label}</div>
    </div>
  );
};

// ---------------- StickyNote ----------------
export const StickyNote: React.FC<{
  x: number; y: number; text: string; rotate?: number; scale?: number; opacity?: number;
}> = ({ x, y, text, rotate = 0, scale = 1, opacity = 1 }) => (
  <div style={{
    position: 'absolute', left: x, top: y, transform: `translate(-50%,-50%) rotate(${rotate}deg) scale(${scale})`,
    background: '#F0E4BE', color: '#4A3A28',
    fontFamily: FONT.serif, fontSize: 18, fontWeight: 600,
    padding: '13px 16px', width: 196,
    boxShadow: '0 8px 20px rgba(0,0,0,0.35)', opacity,
    borderRadius: 1,
  }}>{text}</div>
);

// ---------------- NightTerminal 暗场玻璃终端 ----------------
const NIGHT_POOL = ['▸ reading src/…', '▸ planning 3 steps', '✓ 12 tests passed', '… thinking', '▸ editing 2 files', '✓ done',
  '▸ parsing output', '▸ writing patches', '✓ build ok', '… reasoning', '▸ searching 4 files', '✓ committed'];

export const NightTerminal: React.FC<{
  x: number; y: number; w: number; h: number; vendor: string;
  lines: number;                 // 可见行数（驱动滚动）
  blur?: number; opacity?: number; scale?: number; z?: number;
  flash?: number;                // 0..1 点亮闪白
  selectedLine?: number;         // 被琥珀选框选中的行（S1-1 Ctrl+C）
  shakeX?: number;               // 落地轻震（S1-1 Ctrl+V）
}> = ({ x, y, w, h, vendor, lines, blur = 0, opacity = 1, scale = 1, z = 0, flash = 0, selectedLine = -1, shakeX = 0 }) => {
  const vcolor = C.vendor[vendor] || C.ash;
  const count = Math.min(8, Math.max(1, lines));
  const startIdx = Math.max(0, lines - count);
  const visible = Array.from({ length: count }, (_, idx) => NIGHT_POOL[(startIdx + idx) % NIGHT_POOL.length]);
  return (
    <div style={{
      position: 'absolute', left: x - w / 2 + shakeX, top: y - h / 2, width: w, height: h,
      transform: `translateZ(${z}px) scale(${scale})`,
      background: C.nightPanel,
      border: `1px solid rgba(250,247,241,${0.08 + flash * 0.27})`,
      borderRadius: 4, overflow: 'hidden',
      filter: blur ? `blur(${blur}px)` : undefined,
      opacity,
      boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
        borderBottom: '1px solid rgba(250,247,241,0.06)',
      }}>
        <span style={{ width: 2, height: 12, background: vcolor }} />
        <span style={{ fontFamily: FONT.mono, fontSize: 14, letterSpacing: '0.14em', color: C.nightDim, textTransform: 'uppercase' }}>{vendor}</span>
      </div>
      <div style={{ padding: '12px 16px', fontFamily: FONT.mono, fontSize: 13, lineHeight: 2.0, color: 'rgba(250,247,241,0.55)' }}>
        {visible.map((l, i) => {
          const isSel = selectedLine === i;
          return (
            <div key={i} style={{
              opacity: isSel ? 1 : 0.35 + (i / Math.max(1, visible.length)) * 0.65,
              background: isSel ? 'rgba(224,142,44,0.2)' : 'transparent',
              border: isSel ? `1px solid ${C.maple}` : '1px solid transparent',
              borderRadius: 2, padding: isSel ? '0 4px' : '0', margin: isSel ? '0 -4px' : '0',
            }}>{l}</div>
          );
        })}
      </div>
    </div>
  );
};

// ---------------- DesktopWindow 象牙玻璃「桌面版」窗口 ----------------
export const DesktopWindow: React.FC<{
  x: number; y: number; w: number; h: number; title: string;
  vendor?: string; xray?: number;   // xray 0..1：变线框
  scale?: number; opacity?: number; z?: number;
  borderColor?: string;
  children?: React.ReactNode;
}> = ({ x, y, w, h, title, vendor, xray = 0, scale = 1, opacity = 1, z = 0, borderColor, children }) => {
  const vcolor = vendor ? (C.vendor[vendor] || C.ash) : C.ash;
  return (
    <div style={{
      position: 'absolute', left: x - w / 2, top: y - h / 2, width: w, height: h,
      transform: `translateZ(${z}px) scale(${scale})`,
      background: `rgba(250,247,241,${0.88 * (1 - xray * 0.9)})`,
      border: `1px solid ${borderColor ?? (xray > 0 ? `rgba(28,25,23,${0.11 + xray * 0.5})` : C.hairline)}`,
      borderRadius: 2, overflow: 'hidden',
      boxShadow: xray > 0.5 ? 'none' : '0 14px 36px rgba(42,31,18,0.09)',
      opacity,
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
        borderBottom: `1px solid ${C.hairline}`,
      }}>
        <span style={{ width: 2, height: 12, background: vcolor }} />
        <span style={{ fontFamily: FONT.mono, fontSize: 12, letterSpacing: '0.14em', color: C.ash }}>{title}</span>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 41, bottom: 0 }}>{children}</div>
    </div>
  );
};

// 抽象灰条（桌面版窗口内容占位）
export const GreyBars: React.FC<{ rows?: number; pad?: number }> = ({ rows = 5, pad = 16 }) => (
  <div style={{ padding: pad }}>
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} style={{
        height: 10, borderRadius: 2, marginBottom: 12,
        width: `${88 - (i % 3) * 18}%`,
        background: `rgba(87,80,73,${0.16 - (i % 3) * 0.03})`,
      }} />
    ))}
  </div>
);
