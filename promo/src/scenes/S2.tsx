import React from 'react';
import { interpolate, random, useCurrentFrame, spring } from 'remotion';
import { C, EASE_INOUT, FONT, TYPE, SPRING_SOFT } from '../tokens';
import { NightBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { InkBleed, Typewriter } from '../components/text';

// S2 · 现状 · API vs 真实会话（绝对 f1320–1920 → 局部 0–600）
const A = (abs: number) => abs - 1320;

// completion() 胶囊池（S2-2 起向右飘近堆栈包围盒时弹开）
const Bubbles: React.FC<{ die?: number; hasStack?: boolean }> = ({ die = 0, hasStack = false }) => {
  const f = useCurrentFrame();
  const bubbles: React.ReactNode[] = [];
  for (let i = 0; i < 32; i++) {
    const birth = (i * 6) % 192;
    const life = ((f - birth) % 26 + 26) % 26;
    const seedBase = `bb${i}`;
    const baseX = 180 + random(`${seedBase}x`) * 560;
    const baseY = 200 + random(`${seedBase}y`) * 510;
    const lin = life / 26;
    // 部分气泡向右漂近堆栈 (x ≈ 1080) 后弹回
    const drift = hasStack && i % 4 === 0
      ? (lin < 0.5 ? lin * 340 : (1 - lin) * 340)
      : lin * 16;
    const bx = Math.min(1040, baseX + drift);
    const by = baseY + (hasStack && i % 4 === 0 && lin > 0.5 ? (lin - 0.5) * 60 : 0);
    const sc = lin < 0.2 ? lin / 0.2 : lin > 0.75 ? 1 + (lin - 0.75) * 1.2 : 1;
    const op = (lin > 0.75 ? 1 - (lin - 0.75) / 0.25 : 1) * (1 - die);
    if (op <= 0) continue;
    bubbles.push(
      <div key={i} style={{
        position: 'absolute', left: bx, top: by,
        transform: `translate(-50%,-50%) scale(${sc})`, opacity: op * 0.85,
        background: 'rgba(250,247,241,0.06)', border: '1px solid rgba(250,247,241,0.14)',
        borderRadius: 999, padding: '5px 12px',
        fontFamily: FONT.mono, fontSize: 12, color: 'rgba(250,247,241,0.52)',
      }}>completion()</div>
    );
  }
  return <>{bubbles}</>;
};

const LAYERS = [
  { tag: 'WORKSPACE STATE', zh: '工作区状态' },
  { tag: 'MEMORY', zh: '记忆' },
  { tag: 'CONTEXT', zh: '上下文' },
];

export const S2: React.FC = () => {
  const f = useCurrentFrame();

  const stackIn = (i: number) => spring({ frame: f - A(1560) - i * 10, fps: 60, config: SPRING_SOFT, durationInFrames: 40 });
  const flatten = interpolate(f, [A(1800), A(1860)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const shrink = interpolate(f, [A(1860), A(1890)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const charge = interpolate(f, [A(1890), A(1905)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const breathe = f >= A(1890) ? 1 + 0.22 * Math.sin(((f - A(1890)) / 15) * Math.PI) : 1;
  const die = interpolate(f, [A(1800), A(1850)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const rx = 55 * (1 - flatten), rz = -45 * (1 - flatten);

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <NightBg grid={false} />
      <World>
        {/* KICKER */}
        <div style={{ position: 'absolute', left: 160, top: 96, ...TYPE.KICKER, color: C.amber, display: 'flex', alignItems: 'center', gap: 10 }}>
          02 <span style={{ width: 1, height: 12, background: 'rgba(250,247,241,0.3)' }} /> 现状
        </div>

        {/* 左：一次性调用池 */}
        <div style={{ position: 'absolute', inset: 0, opacity: 1 - flatten }}>
          <Bubbles die={die} hasStack={f >= A(1560)} />
        </div>

        {/* 右：分层会话堆栈 */}
        {f >= A(1560) && shrink < 1 && (
          <div style={{
            position: 'absolute', left: interpolate(shrink, [0, 1], [1380, 180]), top: interpolate(shrink, [0, 1], [475, 540]),
            transformStyle: 'preserve-3d', transform: `perspective(1800px) rotateX(${rx}deg) rotateZ(${rz}deg)`,
          }}>
            {LAYERS.map((l, i) => {
              const p = stackIn(i);
              const z = (i * 36) * (1 - flatten) - 200 * (1 - p);
              return (
                <div key={i} style={{
                  position: 'absolute', left: -150, top: -90, width: 300, height: 180,
                  transform: `translateZ(${z}px)`,
                  background: `rgba(250,247,241,${0.05 + p * 0.05})`,
                  border: '1px solid rgba(250,247,241,0.18)', borderRadius: 2,
                  opacity: p * (1 - flatten),
                }}>
                  <span style={{
                    position: 'absolute', left: 10 + (1 - p) * -6, top: 8,
                    fontFamily: FONT.mono, fontSize: 11, letterSpacing: '0.1em', color: 'rgba(250,247,241,0.58)',
                    opacity: p,
                  }}>{l.tag} · {l.zh}</span>
                </div>
              );
            })}
            {/* 顶层会话卡片 */}
            <div style={{
              position: 'absolute', left: -150, top: -32, width: 300, height: 64,
              transform: `translateZ(${108 * (1 - flatten)}px) scale(${1 - shrink * 0.92})`,
              background: C.card, borderRadius: 2, padding: '10px 14px',
              opacity: stackIn(2) * (1 - shrink * 0.9),
              boxShadow: '0 12px 40px rgba(0,0,0,0.4)',
            }}>
              <div style={{ fontFamily: FONT.sans, fontSize: 13, color: C.ink }}>重构支付模块的重试逻辑</div>
              <div style={{ fontFamily: FONT.mono, fontSize: 9.5, color: C.ash, marginTop: 3 }}>DEVIN · 2小时前</div>
            </div>
          </div>
        )}

        {/* 端口（平滑收束，无尺度跳变） */}
        {f >= A(1860) && (
          <div style={{
            position: 'absolute',
            left: interpolate(shrink, [0, 1], [1380, 180]) - 6,
            top: interpolate(shrink, [0, 1], [475, 540]) - 6,
            width: 12, height: 12, borderRadius: 9999,
            background: C.card,
            border: `2px solid ${charge > 0.3 ? C.amber : '#4A433C'}`,
            boxShadow: charge > 0
              ? `0 0 0 ${5 * charge * breathe}px rgba(224,142,44,${0.28 * charge}), 0 0 ${22 * breathe}px rgba(224,142,44,${0.6 * charge})`
              : 'none',
            transform: `scale(${interpolate(shrink, [0, 1], [0.2, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) * (1 + charge * 0.35) * breathe})`,
          }} />
        )}

        {/* 文案（严格位于底部 120px 安全区上方） */}
        {f >= A(1340) && f < A(1560) && (
          <>
            <InkBleed text="多数编排框架，编排的是 API 调用。" at={A(1340)} accent="API 调用"
              style={{ position: 'absolute', left: 160, top: 790, ...TYPE.H1, fontSize: 56, color: C.nightText }} />
            <InkBleed text="一次性 · 无状态 · 用完即焚" at={A(1400)}
              style={{ position: 'absolute', left: 160, top: 878, ...TYPE.H2, color: C.nightDim }} />
          </>
        )}
        {f >= A(1580) && f < A(1800) && (
          <>
            <InkBleed text="而你亲手养出来的会话——" at={A(1580)}
              style={{ position: 'absolute', right: 160, top: 790, textAlign: 'right', ...TYPE.H1, fontSize: 56, color: C.nightText }} />
            <InkBleed text="有上下文、有记忆、有工作区状态。它们碰都不碰。" at={A(1700)}
              style={{ position: 'absolute', right: 160, top: 878, textAlign: 'right', ...TYPE.H2, fontSize: 27, color: C.nightDim }} />
          </>
        )}
        {f >= A(1810) && f < A(1900) && (
          <div style={{
            position: 'absolute', left: 0, right: 0, top: 300, textAlign: 'center',
            opacity: interpolate(f, [A(1880), A(1892)], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
          }}>
            <Typewriter text="Trigger 走了另一条路：" at={A(1810)} cpi={3}
              style={{ ...TYPE.H1, fontSize: 64, color: C.nightText, fontFamily: FONT.serif, fontWeight: 700 }} />
          </div>
        )}
      </World>
    </div>
  );
};
