import React from 'react';
import { interpolate, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE, SPRING_POP } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { AgentNode } from '../components/AgentNode';
import { Ribbon, Comet, makeBezier, BezierPts } from '../components/Ribbon';
import { InkBleed } from '../components/text';
import { GRAPH_FULLSTACK, GHOST } from '../data';

// S7 · 场景二 · 跨厂商混编（绝对 f4920–5640 → 局部 0–720）
const A = (abs: number) => abs - 4920;

const NODE_W = 200;
const pos = (id: string) => GRAPH_FULLSTACK.nodes.find(n => n.id === id)!;
function edgeBez(s: string, t: string): BezierPts {
  const a = pos(s), b = pos(t);
  return makeBezier(a.x + NODE_W / 2, a.y, b.x - NODE_W / 2, b.y);
}

// 幽灵桌面窗口内容
const GhostWin: React.FC<{ vendor: string; lines: string[]; chars: number; opacity: number }> = ({ vendor, lines, chars, opacity }) => {
  const all = lines.join('\n');
  const shown = all.slice(0, chars);
  return (
    <div style={{
      width: 340, height: 210, opacity,
      background: 'rgba(250,247,241,0.85)', backdropFilter: 'blur(8px)',
      border: `1px solid ${C.hairline}`, borderRadius: 2,
      boxShadow: '0 18px 44px rgba(42,31,18,0.12)',
      overflow: 'hidden',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderBottom: `1px solid ${C.hairline}` }}>
        <span style={{ width: 2, height: 10, background: C.vendor[vendor] }} />
        <span style={{ fontFamily: FONT.mono, fontSize: 10, letterSpacing: '0.12em', color: C.ash }}>{vendor} · 桌面版</span>
      </div>
      <div style={{ padding: '10px 14px', fontFamily: FONT.mono, fontSize: 11, lineHeight: 1.7, color: C.stone, whiteSpace: 'pre-wrap' }}>
        {shown}
      </div>
    </div>
  );
};

export const S7: React.FC = () => {
  const f = useCurrentFrame();

  // 入场推移
  const slideIn = interpolate(f, [0, 40], [1, 0], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const inX = slideIn * 1920;

  // 搭建：P 先出，三条光带扇出，节点随光带抵达弹出
  const pIn = spring({ frame: f - A(4940) + A(4920), fps: 60, config: SPRING_POP, durationInFrames: 30 });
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

  // 环绕视差
  const rotY = interpolate(f, [A(5160), A(5400)], [-6, 6], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const midIds = ['F', 'B', 'W'];
  const ghostChars = Math.max(0, Math.floor((f - A(5200)) / 1.2));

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
      <div style={{ position: 'absolute', left: 160, top: 100, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10, zIndex: 25 }}>
        05 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> 场景二 · 跨厂商混编
      </div>

      <World rotateY={f >= A(5160) && f < A(5400) ? rotY : 0}>
        <div style={{ position: 'absolute', inset: 0, transform: `translateX(${inX}px)` }}>
          {/* 边 */}
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
            {['F', 'B', 'W'].map((t, i) => (
              <Ribbon key={t} b={edgeBez('P', t)} progress={fanP} maxW={3.2} />
            ))}
            {joinP > 0 && midIds.map(s => (
              <Ribbon key={`${s}R`} b={edgeBez(s, 'R')} progress={joinP} maxW={2.8} color="grey" opacity={0.8} />
            ))}
            {/* 运行时彗星 */}
            {fan2 > 0 && fan2 < 1 && midIds.map(t => (
              <Comet key={`c${t}`} b={edgeBez('P', t)} t={fan2} />
            ))}
            {dones.map((d, i) => d && f < [A(5400), A(5430), A(5460)][i] + 20 && (
              <Comet key={`cr${i}`} b={edgeBez(midIds[i], 'R')}
                t={interpolate(f - [A(5400), A(5430), A(5460)][i], [0, 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
            ))}
          </svg>

          {/* 幽灵窗口（节点背后） */}
          {midIds.map((id, i) => {
            const n = pos(id);
            const ghostOp = interpolate(f - A(5200) - i * 8, [0, 30], [0, 0.35 + 0.35], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) / 2;
            const suck = dones[i] ? interpolate(f - [A(5400), A(5430), A(5460)][i], [0, 16], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
            if (ghostOp <= 0 || suck <= 0) return null;
            const vendorKey = id === 'F' ? 'devin' : id === 'B' ? 'dsh' : 'codex';
            return (
              <div key={`g${id}`} style={{
                position: 'absolute', left: n.x - 170, top: n.y - 140 - 140, zIndex: 1,
                transform: `translateZ(-220px) scale(${suck * 0.8})`, opacity: ghostOp * suck,
                transformOrigin: 'center bottom',
              }}>
                <GhostWin vendor={vendorKey} lines={GHOST[vendorKey as keyof typeof GHOST]} chars={ghostChars} opacity={1} />
              </div>
            );
          })}

          {/* 节点 */}
          {GRAPH_FULLSTACK.nodes.map((n, i) => {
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

      {/* 文案 */}
      {f >= A(4980) && f < A(5160) && (
        <InkBleed text="三家厂商，同一张图。" at={A(4980)} accent="同一张图"
          style={{ position: 'absolute', left: 0, right: 0, top: 880, textAlign: 'center', ...TYPE.H0, fontSize: 92, color: C.ink }} />
      )}
      {f >= A(5180) && f < A(5400) && (
        <>
          <InkBleed text="每个节点，都是一个真实会话。" at={A(5180)} accent="真实会话"
            style={{ position: 'absolute', left: 0, right: 0, top: 120, textAlign: 'center', ...TYPE.H1, fontSize: 56, color: C.ink }} />
          <InkBleed text="打开 devin 看前端写组件，同时切到 codex 看文案润色。" at={A(5280)} stagger={1}
            style={{ position: 'absolute', left: 0, right: 0, top: 940, textAlign: 'center', ...TYPE.H2, fontSize: 28, color: C.stone }} />
        </>
      )}
      {f >= A(5500) && (
        <InkBleed text="它们以为自己在单打独斗。" at={A(5500)} accent="单打独斗"
          style={{ position: 'absolute', left: 0, right: 0, top: 200, textAlign: 'center', ...TYPE.H0, fontSize: 92, color: C.ink }} />
      )}
    </div>
  );
};
