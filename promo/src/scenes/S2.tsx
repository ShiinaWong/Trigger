import React from 'react';
import { interpolate, random, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE, SPRING_SOFT, SPRING_POP } from '../tokens';
import { NightBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { InkBleed, Typewriter } from '../components/text';

// S2 · 现状 · API vs 真实会话（绝对 f1320–1920 → 局部 0–600）
const A = (abs: number) => abs - 1320;

// completion() 胶囊池
const Bubbles: React.FC<{ die?: number }> = ({ die = 0 }) => {
  const f = useCurrentFrame();
  const bubbles: React.ReactNode[] = [];
  for (let i = 0; i < 34; i++) {
    const birth = (i * 6) % 200;
    const life = ((f - birth) % 26 + 26) % 26;
    const seedBase = `bb${i}`;
    const bx = 180 + random(`${seedBase}x`) * 560;
    const by = 240 + random(`${seedBase}y`) * 600;
    const lin = life / 26;
    const sc = lin < 0.2 ? lin / 0.2 : lin > 0.75 ? 1 + (lin - 0.75) * 1.2 : 1;
    const op = (lin > 0.75 ? 1 - (lin - 0.75) / 0.25 : 1) * (1 - die);
    if (op <= 0) continue;
    bubbles.push(
      <div key={i} style={{
        position: 'absolute', left: bx, top: by,
        transform: `translate(-50%,-50%) scale(${sc})`, opacity: op * 0.85,
        background: 'rgba(250,247,241,0.06)', border: '1px solid rgba(250,247,241,0.14)',
        borderRadius: 999, padding: '5px 12px',
        fontFamily: FONT.mono, fontSize: 12, color: 'rgba(250,247,241,0.5)',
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

  // 分层堆栈升起（f1560 起，错开 10 帧）
  const stackIn = (i: number) => spring({ frame: f - A(1560) - i * 10, fps: 60, config: SPRING_SOFT, durationInFrames: 40 });
  // 压扁合并（f1800-1860）
  const flatten = interpolate(f, [A(1800), A(1860)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  // 卡片 → 端口（f1860-1890）
  const shrink = interpolate(f, [A(1860), A(1890)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  // 端口呼吸（f1890 起）
  const breathe = f > A(1890) ? 1 + 0.18 * Math.sin(((f - A(1890)) / 30) * Math.PI * 2) : 1;
  const die = interpolate(f, [A(1800), A(1850)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const rx = 55 * (1 - flatten), rz = -45 * (1 - flatten);

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <NightBg grid={false} />
      <World>
        {/* KICKER */}
        <div style={{ position: 'absolute', left: 160, top: 100, ...TYPE.KICKER, color: C.amber, display: 'flex', alignItems: 'center', gap: 10 }}>
          02 <span style={{ width: 1, height: 12, background: 'rgba(250,247,241,0.3)' }} /> 现状
        </div>

        {/* 左：一次性调用池 */}
        <div style={{ position: 'absolute', inset: 0, opacity: 1 - flatten }}>
          <Bubbles die={die} />
        </div>

        {/* 右：分层会话堆栈 */}
        {f >= A(1560) && shrink < 1 && (
          <div style={{
            position: 'absolute', left: 1400 - shrink * 1220, top: 540,
            transformStyle: 'preserve-3d', transform: `perspective(1800px) rotateX(${rx}deg) rotateZ(${rz}deg)`,
            opacity: 1 - shrink * 0,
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
                    position: 'absolute', left: 10, top: 8,
                    fontFamily: FONT.mono, fontSize: 11, letterSpacing: '0.1em', color: 'rgba(250,247,241,0.55)',
                    opacity: p,
                  }}>{l.tag} · {l.zh}</span>
                </div>
              );
            })}
            {/* 顶层会话卡片 */}
            <div style={{
              position: 'absolute', left: -150, top: -90, width: 300, height: 64,
              transform: `translateZ(${108 * (1 - flatten) + shrink * 0}px) scale(${1 - shrink * 0.8})`,
              background: C.card, borderRadius: 2, padding: '10px 14px',
              opacity: stackIn(2),
              boxShadow: '0 12px 40px rgba(0,0,0,0.4)',
            }}>
              <div style={{ fontFamily: FONT.sans, fontSize: 13, color: C.ink }}>重构支付模块的重试逻辑</div>
              <div style={{ fontFamily: FONT.mono, fontSize: 9.5, color: C.ash, marginTop: 3 }}>DEVIN · 2小时前</div>
            </div>
          </div>
        )}

        {/* 端口（最终收束） */}
        {f >= A(1860) && (
          <div style={{
            position: 'absolute', left: interpolate(shrink, [0, 1], [1400, 180]) - 5, top: 535,
            width: 10, height: 10, borderRadius: 9999,
            background: C.card, border: `1.5px solid ${f >= A(1890) ? C.amber : '#4A433C'}`,
            boxShadow: f >= A(1890) ? `0 0 0 ${4 * breathe}px rgba(224,142,44,0.24), 0 0 18px rgba(224,142,44,0.5)` : 'none',
            transform: `scale(${interpolate(shrink, [0, 1], [0, 1], { extrapolateLeft: 'clamp' }) + (f >= A(1890) ? 1 : 0)})`,
          }} />
        )}

        {/* 文案 */}
        {f >= A(1340) && f < A(1560) && (
          <>
            <InkBleed text="多数编排框架，编排的是 API 调用。" at={A(1340)} accent="API 调用"
              style={{ position: 'absolute', left: 160, top: 880, ...TYPE.H1, fontSize: 56, color: C.nightText }} />
            <InkBleed text="一次性 · 无状态 · 用完即焚" at={A(1400)}
              style={{ position: 'absolute', left: 160, top: 960, ...TYPE.H2, color: C.nightDim }} />
          </>
        )}
        {f >= A(1580) && f < A(1800) && (
          <>
            <InkBleed text="而你亲手养出来的会话——" at={A(1580)}
              style={{ position: 'absolute', right: 160, top: 880, textAlign: 'right', ...TYPE.H1, fontSize: 56, color: C.nightText }} />
            <InkBleed text="有上下文、有记忆、有工作区状态。它们碰都不碰。" at={A(1700)}
              style={{ position: 'absolute', right: 160, top: 960, textAlign: 'right', ...TYPE.H2, fontSize: 26, color: C.nightDim }} />
          </>
        )}
        {f >= A(1810) && f < A(1880) + 30 && (
          <div style={{
            position: 'absolute', left: 0, right: 0, top: 300, textAlign: 'center',
            opacity: interpolate(f, [A(1880), A(1890)], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
          }}>
            <Typewriter text="Trigger 走了另一条路：" at={A(1810)} cpi={3}
              style={{ ...TYPE.H1, fontSize: 64, color: C.nightText, fontFamily: FONT.serif, fontWeight: 700 }} />
          </div>
        )}
      </World>
    </div>
  );
};
