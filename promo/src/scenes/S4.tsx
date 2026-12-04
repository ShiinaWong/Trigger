import React from 'react';
import { interpolate, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE, SPRING_POP, SPRING_UI } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { Ribbon, Comet, makeBezier } from '../components/Ribbon';
import { DesktopWindow, GreyBars } from '../components/ui';
import { InkBleed } from '../components/text';
import { AgentNode } from '../components/AgentNode';

// S4 · 原理 · 控制面协议（绝对 f2400–3240 → 局部 0–840）
const A = (abs: number) => abs - 2400;

const CHIPS = ['{"method":"session/prompt"}', '{"method":"session/update"}', '{"method":"turn/start"}'];

const PLATES = [
  { v: 'devin', label: 'ACP · devin acp', x: 420 },
  { v: 'codex', label: 'app-server · stdio JSON-RPC', x: 960 },
  { v: 'dsh', label: 'ACP · dsh --profile acp', x: 1500 },
];

const CARDS = [
  { v: 'DEVIN', line1: 'ACP', line2: '逆向 Rust 二进制 ＋ 黑匣子日志' },
  { v: 'CODEX', line1: 'app-server', line2: '桌面版安装目录里翻出来的 stdio JSON-RPC' },
  { v: 'DSH', line1: 'ACP', line2: '官方插件市场里躺着 dsh-acp-app，写明 automation-only' },
];

// 协议管道＋芯片流
const Pipe: React.FC<{ x: number; y0: number; y1: number; f: number; opacity?: number }> = ({ x, y0, y1, f, opacity = 1 }) => (
  <g opacity={opacity}>
    <line x1={x} y1={y0} x2={x} y2={y1} stroke="rgba(28,25,23,0.35)" strokeWidth={14} strokeLinecap="round" opacity={0.25} />
    <line x1={x} y1={y0} x2={x} y2={y1} stroke={C.amber} strokeWidth={2} opacity={0.5} />
    {CHIPS.map((chip, i) => {
      const t = ((f * 6 + i * 260) % 780) / 780;
      const cy = y0 + (y1 - y0) * t;
      return (
        <g key={i} opacity={t > 0.02 && t < 0.98 ? 1 : 0}>
          <rect x={x - 78} y={cy - 11} width={156} height={22} rx={2} fill={C.ink} opacity={0.92} />
          <text x={x} y={cy + 4} textAnchor="middle" fill={C.ivory} fontSize={10} fontFamily={FONT.mono}>{chip}</text>
        </g>
      );
    })}
  </g>
);

export const S4: React.FC = () => {
  const f = useCurrentFrame();

  // S4-1：窗口弹出 + X 光扫描
  const winIn = spring({ frame: f, fps: 60, config: SPRING_UI, durationInFrames: 40 });
  const scan = interpolate(f, [A(2520), A(2560)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const scanY = scan * 500;

  // S4-2：拉远分三窗
  const spread = interpolate(f, [A(2640), A(2700)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const winX = (target: number) => interpolate(spread, [0, 1], [960, target]);
  const winScale = interpolate(spread, [0, 1], [1, 0.72]);
  const sideOpacity = spread; // 左右两窗淡入

  // 铭牌盖章
  const plateIn = (i: number) => spring({ frame: f - A(2700) - i * 30, fps: 60, config: SPRING_POP, durationInFrames: 30 });

  // 盖章方框
  const stamp = spring({ frame: f - A(2790), fps: 60, config: SPRING_POP, durationInFrames: 24 });

  // S4-3：考古卡片 + 汇流
  const cardsIn = interpolate(f, [A(2880), A(2940)], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const ribbonP = interpolate(f, [A(2990), A(3080)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const pipesOut = interpolate(f, [A(2990), A(3030)], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // S4-4：只剩引擎和光带
  const onlyEngine = interpolate(f, [A(3120), A(3180)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // 三条汇流光带
  const ribbons = PLATES.map((p, i) => {
    const yBase = p.x === 960 ? 570 : 570;
    return makeBezier(p.x, yBase + 40, 1560, 700);
  });

  const h1 = f < A(2560) ? '每家桌面版，都不是魔法。' : f < A(2880) ? '它们背后，都有一条控制面协议。' : '';

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      <World>
        {/* KICKER */}
        <div style={{ position: 'absolute', left: 160, top: 100, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10, opacity: 1 - onlyEngine }}>
          03 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> 原理
        </div>

        {/* H1 顶部文案 */}
        {h1 && (
          <div style={{ position: 'absolute', left: 0, right: 0, top: 170, textAlign: 'center', opacity: 1 - onlyEngine }}>
            <InkBleed key={h1} text={h1} at={f < A(2560) ? A(2420) : A(2560)} accent={f < A(2560) ? '不是魔法' : '控制面协议'}
              style={{ ...TYPE.H1, fontSize: 60, color: C.ink }} />
          </div>
        )}

        {/* 三扇 X 光窗口 */}
        {PLATES.map((p, i) => {
          const isCenter = p.x === 960;
          const op = isCenter ? winIn : sideOpacity * winIn;
          if (op <= 0) return null;
          const wx = winX(p.x);
          const fadeOut = f >= A(2880) ? interpolate(f, [A(2880), A(2940)], [1, 0.0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
          return (
            <div key={p.v} style={{ opacity: op * fadeOut * (1 - onlyEngine) }}>
              <div style={{ position: 'absolute', left: wx, top: 500, transform: `translate(-50%,-50%) scale(${winScale})` }}>
                <DesktopWindow x={0} y={0} w={800 * 0.62} h={500 * 0.62} title={`${p.v} · 桌面版`} vendor={p.v} xray={isCenter ? scan : spread}>
                  <GreyBars rows={5} />
                </DesktopWindow>
                {/* 扫描线 */}
                {scan > 0 && scan < 1 && isCenter && (
                  <div style={{
                    position: 'absolute', left: -250, right: -250, top: -155 + scanY * 0.62, height: 2,
                    background: C.amber, boxShadow: '0 0 12px rgba(224,142,44,0.8)',
                  }} />
                )}
              </div>

              {/* 管道（从窗底伸出） */}
              <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
                {scan > 0.6 && (
                  <Pipe x={wx} y0={500 + 155 * winScale} y1={760} f={f} opacity={(isCenter ? 1 : spread) * pipesOut * (1 - onlyEngine)} />
                )}
                {/* 会话核心脉冲 */}
                {scan > 0.6 && pipesOut > 0 && (
                  <circle cx={wx} cy={770} r={10 + 3 * Math.sin((f / 30) * Math.PI * 2)} fill="none"
                    stroke={C.amber} strokeWidth={2} opacity={(isCenter ? 1 : spread) * pipesOut * 0.8 * (1 - onlyEngine)} />
                )}
              </svg>

              {/* 协议铭牌 */}
              {plateIn(i) > 0 && pipesOut > 0 && (
                <div style={{
                  position: 'absolute', left: wx, top: 660, transform: `translate(-50%,-50%) scale(${plateIn(i)})`,
                  background: C.ink, color: C.ivory, fontFamily: FONT.mono, fontSize: 15,
                  padding: '7px 14px', borderRadius: 1, whiteSpace: 'nowrap',
                  opacity: pipesOut * (1 - onlyEngine),
                  boxShadow: '0 8px 20px rgba(28,25,23,0.25)',
                }}>{p.label}</div>
              )}
            </div>
          );
        })}

        {/* 考古卡片 */}
        {cardsIn > 0 && (
          <div style={{ opacity: cardsIn * (1 - onlyEngine) }}>
            {CARDS.map((c, i) => (
              <div key={i} style={{
                position: 'absolute', left: 300 + i * 480, top: 820, width: 400,
                transform: `translateY(${(1 - cardsIn) * 40}px)`,
                background: C.card, border: `1px solid ${C.hairline}`, borderRadius: 2,
                boxShadow: '0 6px 24px rgba(42,31,18,0.055)', padding: '14px 18px',
              }}>
                <div style={{ ...TYPE.KICKER, color: C.maple, fontSize: 14, marginBottom: 6 }}>{c.v}</div>
                <div style={{ fontFamily: FONT.mono, fontSize: 14, color: C.ink, marginBottom: 4 }}>{c.line1}</div>
                <div style={{ fontFamily: FONT.sans, fontSize: 13, color: C.stone }}>{c.line2}</div>
              </div>
            ))}
          </div>
        )}

        {/* 汇流光带 + 引擎节点 */}
        {ribbonP > 0 && (
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {ribbons.map((b, i) => (
              <Ribbon key={i} b={b} progress={ribbonP} maxW={3.4} trigger opacity={1} />
            ))}
            {ribbonP >= 1 && ribbons.map((b, i) => (
              <Comet key={`c${i}`} b={b} t={interpolate(f - A(3055) - i * 2, [0, 24], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
            ))}
          </svg>
        )}
        {ribbonP > 0.3 && (
          <AgentNode x={1640} y={720} label="Trigger 流程引擎" vendor="codex" start
            status={f >= A(3080) ? 'running' : 'idle'}
            scale={interpolate(ribbonP, [0.3, 1], [0.6, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) * (1 - onlyEngine * 0)}
            opacity={1} width={220} />
        )}

        {/* S4-2 底部文案 + 盖章 */}
        {f >= A(2790) && f < A(2880) + 200 && onlyEngine < 1 && (
          <div style={{
            position: 'absolute', left: 0, right: 0, top: 900, textAlign: 'center',
            opacity: (1 - onlyEngine) * interpolate(f, [A(3060), A(3120)], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
          }}>
            <InkBleed text="我把三家的协议，全逆向了。" at={A(2790)}
              style={{ ...TYPE.H1, fontSize: 60, color: C.ink, display: 'inline-block' }} />
            {stamp > 0 && (
              <div style={{
                position: 'absolute', right: 340, top: 12, width: 250, height: 84,
                border: `2px solid ${C.maple}`, borderRadius: 2,
                transform: `scale(${1.3 - 0.3 * stamp}) rotate(${(1 - stamp) * 3}deg)`, opacity: stamp,
                pointerEvents: 'none',
              }} />
            )}
          </div>
        )}

        {/* S4-4 H0 */}
        {f >= A(3130) && (
          <InkBleed text="说的是和桌面版同一种语言。" at={A(3130)} accent="同一种语言"
            style={{ position: 'absolute', left: 0, right: 0, top: 380, textAlign: 'center', ...TYPE.H0, fontSize: 92, color: C.ink }} />
        )}
      </World>
    </div>
  );
};
