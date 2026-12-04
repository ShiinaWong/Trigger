import React from 'react';
import { interpolate, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE, SPRING_POP } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { AgentNode } from '../components/AgentNode';
import { Ribbon, Comet, makeBezier, BezierPts } from '../components/Ribbon';
import { InkBleed } from '../components/text';
import { GRAPH_FULLSTACK, GHOST } from '../data';

// S7 · 场景二 · 四厂商跨厂商混编（v2：ANTIGRAVITY 规划师 → DEVIN/DSH/CODEX 并行 → CODEX 审查，绝对 f4920–5640 → 局部 0–720）
const A = (abs: number) => abs - 4920;

const NODE_W = 200;

// 在 S7-2 幽灵窗口出现时，图平滑左移 90px，为右侧三扇独立不重叠的桌面幽灵窗口腾出完美舞台
const BASE_NODES = GRAPH_FULLSTACK.nodes.map(n => ({
  ...n,
  x: n.id === 'P' ? 235 : n.id === 'R' ? 1230 : 735,
  y: n.id === 'F' ? 290 : n.id === 'W' ? 710 : 500,
}));

const pos = (id: string) => BASE_NODES.find(n => n.id === id)!;
function edgeBez(s: string, t: string): BezierPts {
  const a = pos(s), b = pos(t);
  return makeBezier(a.x + NODE_W / 2, a.y, b.x - NODE_W / 2, b.y);
}

// 幽灵桌面窗口（支持 ~~删除线~~ 润色渲染）
const GhostWin: React.FC<{ vendor: string; lines: string[]; chars: number; opacity: number }> = ({ vendor, lines, chars, opacity }) => {
  const all = lines.join('\n');
  const shown = all.slice(0, chars);
  const shownLines = shown.split('\n');
  return (
    <div style={{
      width: 375, height: 172, opacity,
      background: 'rgba(250,247,241,0.9)', backdropFilter: 'blur(10px)',
      border: `1px solid ${C.hairline}`, borderRadius: 2,
      boxShadow: '0 18px 42px rgba(42,31,18,0.11)',
      overflow: 'hidden',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 12px', borderBottom: `1px solid ${C.hairline}` }}>
        <span style={{ width: 2.5, height: 10, background: C.vendor[vendor] || C.ash }} />
        <span style={{ fontFamily: FONT.mono, fontSize: 10.5, letterSpacing: '0.12em', color: C.ash, textTransform: 'uppercase' }}>{vendor} · 桌面版</span>
      </div>
      <div style={{ padding: '9px 14px', fontFamily: FONT.mono, fontSize: 11.5, lineHeight: 1.65, color: C.stone, whiteSpace: 'pre-wrap' }}>
        {shownLines.map((ln, idx) => {
          const strike = ln.startsWith('~~');
          const clean = ln.replace(/^~~|~~$/g, '');
          return (
            <div key={idx} style={{
              color: strike ? C.ash : C.ink,
              textDecoration: strike ? 'line-through' : 'none',
              textDecorationColor: strike ? C.maple : undefined,
              opacity: strike ? 0.65 : 1,
            }}>{clean}</div>
          );
        })}
      </div>
    </div>
  );
};

export const S7: React.FC = () => {
  const f = useCurrentFrame();

  // 入场推移
  const slideIn = interpolate(f, [0, 40], [1, 0], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const inX = slideIn * 1920;

  // 搭建：P (ANTIGRAVITY) 先出，三条光带扇出，节点随光带抵达弹出
  const pIn = spring({ frame: f - 20, fps: 60, config: SPRING_POP, durationInFrames: 30 });
  const fanP = interpolate(f, [A(4960), A(4978)], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const midIn = (i: number) => spring({ frame: f - A(4978) - i * 4, fps: 60, config: SPRING_POP, durationInFrames: 26 });
  const joinP = interpolate(f, [A(5010), A(5040)], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // 运行编排
  const pRun = f >= A(5160) && f < A(5190);
  const fan2 = interpolate(f, [A(5190), A(5214)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const midsRunning = f >= A(5214) && f < A(5460);
  const dones = [A(5400), A(5430), A(5460)].map(t => f >= t);
  const joinCount = `${dones.filter(Boolean).length}/3`;
  const rRun = f >= A(5490) && f < A(5580);
  const rDone = f >= A(5580);

  // S7-2 幽灵窗口出现时，图整体平滑左移 45px，避免右侧 3 扇幽灵窗口挤出安全区
  const shiftLeft = interpolate(f, [A(5190), A(5235)], [0, -48], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
    * (1 - interpolate(f, [A(5460), A(5510)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));

  // 3D 环绕视差
  const rotY = interpolate(f, [A(5160), A(5400)], [-5, 5], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const midIds = ['F', 'B', 'W'];
  const ghostChars = Math.max(0, Math.floor((f - A(5200)) / 1.1));

  const nodeStatusOf = (id: string): 'idle' | 'running' | 'done' => {
    if (id === 'P') return pRun ? 'running' : f >= A(5190) ? 'done' : 'idle';
    if (midIds.includes(id)) {
      const idx = midIds.indexOf(id);
      if (dones[idx]) return 'done';
      return midsRunning ? 'running' : 'idle';
    }
    return rDone ? 'done' : rRun ? 'running' : 'idle';
  };

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      {/* KICKER */}
      <div style={{ position: 'absolute', left: 160, top: 94, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10, zIndex: 25 }}>
        05 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> 场景二 · 四厂商混编
      </div>

      <World rotateY={f >= A(5160) && f < A(5420) ? rotY : 0}>
        <div style={{ position: 'absolute', inset: 0, transform: `translateX(${inX + shiftLeft}px)` }}>
          {/* 边 */}
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {midIds.map((t) => (
              <Ribbon key={t} b={edgeBez('P', t)} progress={fanP} maxW={3.2} />
            ))}
            {joinP > 0 && midIds.map(s => (
              <Ribbon key={`${s}R`} b={edgeBez(s, 'R')} progress={joinP} maxW={2.8} color="grey" opacity={0.82} />
            ))}
            {/* 运行时彗星 */}
            {fan2 > 0 && fan2 < 1 && midIds.map(t => (
              <Comet key={`c${t}`} b={edgeBez('P', t)} t={fan2} />
            ))}
            {dones.map((d, i) => d && f < [A(5400), A(5430), A(5460)][i] + 20 && (
              <Comet key={`cr${i}`} b={edgeBez(midIds[i], 'R')}
                t={interpolate(f - [A(5400), A(5430), A(5460)][i], [0, 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
            ))}

            {/* 节点 ↔ 右侧幽灵桌面窗口的细虚线牵引线 */}
            {midIds.map((id, i) => {
              const n = pos(id);
              const gOp = interpolate(f - A(5200) - i * 8, [0, 26], [0, 0.55], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
              const suck = dones[i] ? interpolate(f - [A(5400), A(5430), A(5460)][i], [0, 16], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
              if (gOp <= 0 || suck <= 0) return null;
              return (
                <line key={`teth${id}`}
                  x1={n.x + 100} y1={n.y}
                  x2={1435} y2={n.y}
                  stroke={C.vendor[n.vendor] || C.ash} strokeWidth={1} strokeDasharray="4 6" opacity={gOp * suck} />
              );
            })}
          </svg>

          {/* 右侧三扇独立错落的幽灵桌面窗口（与 F/B/W 同行 y=290/500/710，完全无重叠、无裁切） */}
          {midIds.map((id, i) => {
            const n = pos(id);
            const gIn = interpolate(f - A(5200) - i * 8, [0, 28], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
            const suck = dones[i] ? interpolate(f - [A(5400), A(5430), A(5460)][i], [0, 16], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
            if (gIn <= 0 || suck <= 0) return null;
            const vendorKey = id === 'F' ? 'devin' : id === 'B' ? 'dsh' : 'codex';
            const pullX = (1 - suck) * (n.x - 1625);
            return (
              <div key={`g${id}`} style={{
                position: 'absolute', left: 1435 + (1 - gIn) * 32 + pullX, top: n.y - 86, zIndex: 2,
                transform: `translateZ(-90px) scale(${(0.92 + 0.08 * gIn) * suck})`,
                opacity: gIn * suck * 0.92,
                transformOrigin: 'left center',
              }}>
                <GhostWin vendor={vendorKey} lines={GHOST[vendorKey as keyof typeof GHOST]} chars={ghostChars} opacity={1} />
              </div>
            );
          })}

          {/* 节点 */}
          {BASE_NODES.map((n) => {
            const isP = n.id === 'P';
            const isMid = midIds.includes(n.id);
            const sc = isP ? pIn : isMid ? midIn(midIds.indexOf(n.id)) : joinP;
            return (
              <div key={n.id} style={{ zIndex: 5, position: 'absolute', inset: 0 }}>
                <AgentNode x={n.x} y={n.y} label={n.label} vendor={n.vendor}
                  start={n.start} join={!!n.join} joinCount={n.join ? joinCount : undefined}
                  status={nodeStatusOf(n.id)} scale={Math.max(0.001, sc)} opacity={sc} />
              </div>
            );
          })}
        </div>
      </World>

      {/* 文案（严格安全区，绝不撞顶部或底栏） */}
      {f >= A(4980) && f < A(5160) && (
        <InkBleed text="四家厂商，同一张图。" at={A(4980)} accent="同一张图"
          style={{ position: 'absolute', left: 0, right: 0, top: 830, textAlign: 'center', ...TYPE.H0, fontSize: 90, color: C.ink }} />
      )}
      {f >= A(5180) && f < A(5420) && (
        <>
          <InkBleed text="每个节点，都是一个真实会话。" at={A(5180)} accent="真实会话"
            style={{ position: 'absolute', left: 0, right: 0, top: 96, textAlign: 'center', ...TYPE.H1, fontSize: 54, color: C.ink }} />
          <InkBleed text="antigravity 拆完任务，打开 devin 看前端写组件，同时切到 codex 看文案润色。" at={A(5280)} stagger={1}
            style={{ position: 'absolute', left: 0, right: 0, top: 882, textAlign: 'center', ...TYPE.H2, fontSize: 27, color: C.stone }} />
        </>
      )}
      {f >= A(5500) && (
        <InkBleed text="它们以为自己在单打独斗。" at={A(5500)} accent="单打独斗"
          style={{ position: 'absolute', left: 0, right: 0, top: 155, textAlign: 'center', ...TYPE.H0, fontSize: 90, color: C.ink }} />
      )}
    </div>
  );
};
