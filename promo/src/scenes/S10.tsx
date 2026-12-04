import React from 'react';
import { interpolate, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE, SPRING_POP, SPRING_SOFT } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { Ribbon, makeBezier } from '../components/Ribbon';
import { InkBleed, TrackIn, Typewriter } from '../components/text';

// S10 · 快速开始＋收尾（绝对 f6600–7200 → 局部 0–600）
const A = (abs: number) => abs - 6600;

const STEPS = [
  { no: '01', main: '下载 trigger-portable.exe', sub: '便携版双击即用，或安装版' },
  { no: '02', main: '装好任意一家 CLI 并登录', sub: 'devin / codex / dsh；codex 用 deepseek 等自定义 provider 也行' },
  { no: '03', main: '拖会话 → 画箭头 → 运行', sub: '就这样' },
];

const ROAD = [
  { t: 'devin / codex / dsh 控制面全通', state: 'done' },
  { t: 'Windows 便携版 ＋ 安装包', state: 'done' },
  { t: 'antigravity 接入中', state: 'doing' },
  { t: 'macOS / Linux · 更多厂商', state: 'todo' },
] as const;

export const S10: React.FC = () => {
  const f = useCurrentFrame();

  // ---------------- S10-1 三步上手 ----------------
  const ph1 = f < A(6840);
  const stepIn = (i: number) => spring({ frame: f - i * 30, fps: 60, config: SPRING_SOFT, durationInFrames: 36 });
  const typedLen = Math.max(0, Math.floor((f - A(6720)) / 2));
  const cmd = 'node e2e-verify.mjs';
  const dotsLit = Math.max(0, Math.floor((f - A(6780)) / 4));
  const verifyDone = f >= A(6840) - 20;

  // ---------------- S10-2 roadmap ----------------
  const ph2 = f >= A(6840) && f < A(7020);
  const roadP = interpolate(f - A(6840), [0, 30], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const roadNodeIn = (i: number) => spring({ frame: f - A(6840) - 10 - i * 30, fps: 60, config: SPRING_POP, durationInFrames: 26 });
  const ph2out = interpolate(f, [A(7000), A(7020)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // ---------------- S10-3 终版 logo ----------------
  const ph3 = f >= A(7020);
  // 12 条光带残影从四周飞回中心
  const converge = interpolate(f, [A(7020), A(7050)], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const underline = makeBezier(680, 600, 1240, 600);
  const static_ = f >= A(7140);
  const fadeOut = interpolate(f, [A(7180), A(7200)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />

      {/* ---------- 三步上手 ---------- */}
      {ph1 && (
        <div style={{ position: 'absolute', inset: 0 }}>
          <div style={{ position: 'absolute', left: 160, top: 100, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10 }}>
            08 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> 快速开始
          </div>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 260, display: 'flex', justifyContent: 'center', gap: 90 }}>
            {STEPS.map((s, i) => {
              const p = stepIn(i);
              return (
                <div key={i} style={{ width: 400, opacity: p, transform: `translateY(${(1 - p) * 24}px)`, filter: `blur(${(1 - p) * 6}px)` }}>
                  <div style={{ fontFamily: FONT.serif, fontWeight: 600, fontSize: 96, color: C.maple, lineHeight: 1 }}>{s.no}</div>
                  <div style={{ fontFamily: FONT.serif, fontWeight: 600, fontSize: 27, color: C.ink, marginTop: 18, lineHeight: 1.5 }}>{s.main}</div>
                  <div style={{ fontFamily: FONT.sans, fontSize: 16, color: C.ash, marginTop: 10, lineHeight: 1.6 }}>{s.sub}</div>
                </div>
              );
            })}
          </div>
          {/* 终端 */}
          {f >= A(6720) && (
            <div style={{
              position: 'absolute', left: '50%', top: 700, transform: 'translateX(-50%)',
              width: 760, background: '#221E1B', borderRadius: 6, padding: '18px 24px',
              boxShadow: '0 18px 44px rgba(42,31,18,0.2)',
            }}>
              <div style={{ fontFamily: FONT.mono, fontSize: 17, color: C.ivory }}>
                <span style={{ color: C.ash }}>$ </span>
                {cmd.slice(0, typedLen)}
                {typedLen < cmd.length && <span style={{ display: 'inline-block', width: 8, height: 15, background: C.amber, verticalAlign: -2, opacity: Math.floor(f / 15) % 2 ? 1 : 0.2 }} />}
              </div>
              {typedLen >= cmd.length && (
                <div style={{ display: 'flex', gap: 7, marginTop: 14, alignItems: 'center' }}>
                  {Array.from({ length: 15 }).map((_, i) => (
                    <span key={i} style={{
                      width: 9, height: 9, borderRadius: 9999,
                      background: i < dotsLit ? C.celadon : 'rgba(250,247,241,0.15)',
                      transition: 'none',
                    }} />
                  ))}
                  {verifyDone && (
                    <span style={{ fontFamily: FONT.mono, fontSize: 15, color: C.celadon, marginLeft: 14 }}>
                      codex 8/8 · dsh 7/7 · 15/15 ✓
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ---------- Roadmap ---------- */}
      {ph2 && (
        <div style={{ position: 'absolute', inset: 0, opacity: 1 - ph2out, transform: `translateY(${-40 * ph2out}px)` }}>
          <div style={{ position: 'absolute', left: 160, top: 100, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10 }}>
            09 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> ROADMAP
          </div>
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
            <Ribbon b={makeBezier(260, 540, 1660, 540)} progress={roadP} maxW={4} />
          </svg>
          {ROAD.map((r, i) => {
            const x = 380 + i * 390;
            const p = roadNodeIn(i);
            if (p <= 0) return null;
            return (
              <div key={i} style={{ position: 'absolute', left: x, top: 540, transform: 'translate(-50%,-50%)' }}>
                <div style={{
                  width: 22, height: 22, borderRadius: 9999, transform: `scale(${p})`,
                  background: r.state === 'done' ? C.celadon : r.state === 'doing' ? 'rgba(224,142,44,0.35)' : 'transparent',
                  border: `2px solid ${r.state === 'done' ? C.celadon : r.state === 'doing' ? C.amber : C.ash}`,
                  boxShadow: r.state === 'doing' ? '0 0 12px rgba(224,142,44,0.5)' : 'none',
                }} />
                <div style={{
                  position: 'absolute', top: 34, left: '50%', transform: `translateX(-50%) scale(${p})`,
                  width: 260, textAlign: 'center',
                  fontFamily: FONT.serif, fontSize: 20, fontWeight: 600, color: r.state === 'todo' ? C.ash : C.ink,
                }}>
                  {r.state === 'done' ? '✓ ' : r.state === 'doing' ? '◐ ' : '○ '}{r.t}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ---------- 终版 logo ---------- */}
      {ph3 && (
        <div style={{ position: 'absolute', inset: 0, opacity: 1 - fadeOut }}>
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
            {/* 回收的残影光带 */}
            {converge < 1 && Array.from({ length: 12 }).map((_, i) => {
              const ang = (i / 12) * Math.PI * 2;
              const sx = 960 + Math.cos(ang) * 1100;
              const sy = 540 + Math.sin(ang) * 700;
              const ex = 680 + (1240 - 680) * (i / 12);
              const b = makeBezier(sx, sy, ex, 600);
              return <Ribbon key={i} b={b} progress={converge} maxW={2.2} opacity={0.5 * (1 - converge)} />;
            })}
            <Ribbon b={underline} progress={interpolate(f - A(7050), [0, 24], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} maxW={3.4} widthScale={1.3} />
          </svg>
          {f >= A(7050) && (
            <TrackIn at={A(7050)} dur={30} from={0.22} to={0.06}
              style={{
                position: 'absolute', left: 0, right: 0, top: 350, textAlign: 'center',
                fontFamily: FONT.serif, fontWeight: 700, fontSize: 168, color: C.ink,
              }}>Trigger</TrackIn>
          )}
          {f >= A(7080) && (
            <>
              <div style={{
                position: 'absolute', left: 0, right: 0, top: 660, textAlign: 'center',
                fontFamily: FONT.mono, fontSize: 28, color: C.ink,
                opacity: interpolate(f - A(7080), [0, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
              }}>github.com/Yfimar/Trigger</div>
              <div style={{
                position: 'absolute', left: 0, right: 0, top: 714, textAlign: 'center',
                fontFamily: FONT.mono, fontSize: 16, color: C.amber, letterSpacing: '0.2em',
                opacity: interpolate(f - A(7080) - 10, [0, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
              }}>MIT · 开源</div>
              <InkBleed text="Star 一个，就当给 agent 们随份子了。" at={A(7080) + 20}
                style={{ position: 'absolute', left: 0, right: 0, top: 780, textAlign: 'center', fontFamily: FONT.serif, fontSize: 26, color: C.ash }} />
            </>
          )}
          <div style={{
            position: 'absolute', left: 0, right: 0, bottom: 26, textAlign: 'center',
            fontFamily: FONT.sans, fontSize: 10, color: 'rgba(143,134,124,0.6)',
          }}>Trigger 为独立开源项目，与片中提及的各厂商无隶属或背书关系。</div>
        </div>
      )}
    </div>
  );
};
