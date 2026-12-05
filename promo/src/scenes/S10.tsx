import React from 'react';
import { interpolate, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, FONT, TYPE, SPRING_POP, SPRING_SOFT } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { Ribbon, Comet, makeBezier } from '../components/Ribbon';
import { InkBleed, TrackIn } from '../components/text';

// S10 · 快速开始＋Roadmap＋终版 Logo（v2.1：S10-1 结果停留延长至 1.87s + S10-3 回收光带提亮 0.85 并叠 12 彗星）
const A = (abs: number) => abs - 6600;

const STEPS = [
  { no: '01', main: '下载 trigger-portable.exe', sub: '便携版双击即用，或安装版' },
  { no: '02', main: '装好任意一家 CLI 或 Antigravity', sub: 'devin / codex / dsh 登录即用；antigravity 自动装 trigger-bridge 热加载即通' },
  { no: '03', main: '拖会话 → 画箭头 → 运行', sub: '就这样' },
];

const ROAD = [
  { t: 'devin / codex / dsh 协议全通',   state: 'done' },
  { t: 'antigravity 官方 sidecar 接入',  state: 'done' },
  { t: 'Windows 便携版 ＋ 安装包',        state: 'done' },
  { t: 'macOS / Linux · 更多厂商',        state: 'todo' },
] as const;

export const S10: React.FC = () => {
  const f = useCurrentFrame();

  // ---------------- S10-1 三步上手（紧凑入场，测试结果在 f6728..6840 停留整整 1.87 秒！） ----------------
  const ph1 = f < A(6840);
  const stepIn = (i: number) => spring({ frame: f - i * 18, fps: 60, config: SPRING_SOFT, durationInFrames: 30 });
  const typedLen = Math.max(0, Math.floor((f - A(6660)) / 1.5));
  const cmd = 'node e2e-verify.mjs';
  const dotsLit = Math.max(0, Math.floor((f - A(6694)) / 2));
  const verifyDone = f >= A(6726);

  // ---------------- S10-2 Roadmap ----------------
  const ph2 = f >= A(6840) && f < A(7020);
  const roadP = interpolate(f - A(6840), [0, 28], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const roadNodeIn = (i: number) => spring({ frame: f - A(6840) - 8 - i * 26, fps: 60, config: SPRING_POP, durationInFrames: 24 });
  const ph2out = interpolate(f, [A(7000), A(7020)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // ---------------- S10-3 终版 Logo（12 条高可见度光带 0.85 + 12 彗星向中心汇流） ----------------
  const ph3 = f >= A(7020);
  const converge = interpolate(f, [A(7020), A(7052)], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const underline = makeBezier(670, 558, 1250, 558);
  const fadeOut = interpolate(f, [A(7180), A(7200)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />

      {/* ---------- S10-1 三步上手 ---------- */}
      {ph1 && (
        <div style={{ position: 'absolute', inset: 0 }}>
          <div style={{ position: 'absolute', left: 160, top: 96, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10 }}>
            08 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> 快速开始
          </div>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 245, display: 'flex', justifyContent: 'center', gap: 80 }}>
            {STEPS.map((s, i) => {
              const p = stepIn(i);
              return (
                <div key={i} style={{ width: 420, opacity: p, transform: `translateY(${(1 - p) * 24}px)`, filter: `blur(${(1 - p) * 6}px)` }}>
                  <div style={{ fontFamily: FONT.serif, fontWeight: 600, fontSize: 96, color: C.maple, lineHeight: 1 }}>{s.no}</div>
                  <div style={{ fontFamily: FONT.serif, fontWeight: 600, fontSize: 27, color: C.ink, marginTop: 18, lineHeight: 1.45 }}>{s.main}</div>
                  <div style={{ fontFamily: FONT.sans, fontSize: 16, color: C.ash, marginTop: 10, lineHeight: 1.65 }}>{s.sub}</div>
                </div>
              );
            })}
          </div>
          {/* 终端胶囊（f6660 起打字，f6726 出绿灯结果并完整停留 1.87s） */}
          {f >= A(6655) && (
            <div style={{
              position: 'absolute', left: '50%', top: 665, transform: 'translateX(-50%)',
              width: 840, background: '#221E1B', borderRadius: 6, padding: '20px 28px',
              boxShadow: '0 18px 44px rgba(42,31,18,0.2)',
              opacity: interpolate(f - A(6655), [0, 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
            }}>
              <div style={{ fontFamily: FONT.mono, fontSize: 17.5, color: C.ivory }}>
                <span style={{ color: C.ash }}>$ </span>
                {cmd.slice(0, typedLen)}
                {typedLen < cmd.length && (
                  <span style={{ display: 'inline-block', width: 8, height: 15, background: C.amber, verticalAlign: -2, opacity: Math.floor(f / 15) % 2 ? 1 : 0.2 }} />
                )}
              </div>
              {typedLen >= cmd.length && (
                <>
                  <div style={{ display: 'flex', gap: 7, marginTop: 15, alignItems: 'center' }}>
                    {Array.from({ length: 15 }).map((_, i) => (
                      <span key={i} style={{
                        width: 9.5, height: 9.5, borderRadius: 9999,
                        background: i < dotsLit ? C.celadon : 'rgba(250,247,241,0.15)',
                        boxShadow: i < dotsLit ? '0 0 6px rgba(94,139,116,0.6)' : 'none',
                      }} />
                    ))}
                    {verifyDone && (
                      <span style={{ fontFamily: FONT.mono, fontSize: 15.5, fontWeight: 600, color: C.celadon, marginLeft: 14 }}>
                        codex 8/8 · dsh 7/7 · 15/15 ✓
                      </span>
                    )}
                  </div>
                  {verifyDone && (
                    <div style={{
                      marginTop: 10, fontFamily: FONT.mono, fontSize: 14, color: 'rgba(250,247,241,0.78)',
                      opacity: interpolate(f - A(6732), [0, 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
                    }}>
                      <span style={{ color: C.trust }}>●</span> devin acp · antigravity sidecar (trigger-bridge) · ready ✓
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* ---------- S10-2 Roadmap（四节点单行齐平） ---------- */}
      {ph2 && (
        <div style={{ position: 'absolute', inset: 0, opacity: 1 - ph2out, transform: `translateY(${-40 * ph2out}px)` }}>
          <div style={{ position: 'absolute', left: 160, top: 96, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10 }}>
            09 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> ROADMAP · v0.2.1
          </div>
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
            <Ribbon b={makeBezier(230, 520, 1690, 520)} progress={roadP} maxW={4} />
          </svg>
          {ROAD.map((r, i) => {
            const x = 350 + i * 405;
            const p = roadNodeIn(i);
            if (p <= 0) return null;
            const isDone = r.state === 'done';
            return (
              <div key={i} style={{ position: 'absolute', left: x, top: 520, transform: 'translate(-50%,-50%)' }}>
                <div style={{
                  width: 24, height: 24, borderRadius: 9999, transform: `scale(${p})`,
                  background: isDone ? C.celadon : C.mist,
                  border: `2px solid ${isDone ? C.celadon : C.ash}`,
                  boxShadow: isDone ? '0 0 12px rgba(94,139,116,0.35)' : 'none',
                }} />
                <div style={{
                  position: 'absolute', top: 38, left: '50%', transform: `translateX(-50%) scale(${p})`,
                  width: 370, textAlign: 'center', whiteSpace: 'nowrap',
                  fontFamily: FONT.serif, fontSize: 20, fontWeight: 600, color: isDone ? C.ink : C.ash, lineHeight: 1.45,
                }}>
                  <span style={{ color: isDone ? C.celadon : C.ash }}>{isDone ? '✓ ' : '○ '}</span>{r.t}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ---------- S10-3 终版 Logo（12 光带 0.85 起 + 12 彗星汇流） ---------- */}
      {ph3 && (
        <div style={{ position: 'absolute', inset: 0, opacity: 1 - fadeOut }}>
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
            {converge < 1 && Array.from({ length: 12 }).map((_, i) => {
              const ang = (i / 12) * Math.PI * 2;
              const sx = 960 + Math.cos(ang) * 1080;
              const sy = 540 + Math.sin(ang) * 680;
              const ex = 670 + (1250 - 670) * (i / 11);
              const b = makeBezier(sx, sy, ex, 558);
              const isCel = i % 4 === 3;
              return (
                <g key={i}>
                  <Ribbon b={b} progress={converge} maxW={2.8} color={isCel ? 'celadon' : 'amber'} opacity={0.85 * (1 - converge * 0.78)} />
                  <Comet b={b} t={converge} size={4.2} tint={isCel ? 'celadon' : 'amber'} />
                </g>
              );
            })}
            <Ribbon b={underline} progress={interpolate(f - A(7050), [0, 24], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} maxW={3.4} widthScale={1.3} />
          </svg>
          {f >= A(7050) && (
            <TrackIn at={A(7050)} dur={30} from={0.22} to={0.06}
              style={{
                position: 'absolute', left: 0, right: 0, top: 300, textAlign: 'center',
                fontFamily: FONT.serif, fontWeight: 700, fontSize: 176, lineHeight: 1.05, color: C.ink,
              }}>Trigger</TrackIn>
          )}
          {f >= A(7080) && (
            <>
              <div style={{
                position: 'absolute', left: 0, right: 0, top: 616, textAlign: 'center',
                fontFamily: FONT.mono, fontSize: 28, color: C.ink,
                opacity: interpolate(f - A(7080), [0, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
              }}>github.com/Yfimar/Trigger</div>
              <div style={{
                position: 'absolute', left: 0, right: 0, top: 672, textAlign: 'center',
                fontFamily: FONT.mono, fontSize: 16, color: C.amber, letterSpacing: '0.2em',
                opacity: interpolate(f - A(7080) - 10, [0, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
              }}>MIT · 开源 · v0.2.1</div>
              <InkBleed text="Star 一个，就当给 agent 们随份子了。" at={A(7080) + 20}
                style={{ position: 'absolute', left: 0, right: 0, top: 738, textAlign: 'center', fontFamily: FONT.serif, fontSize: 26, color: C.ash }} />
            </>
          )}
          <div style={{
            position: 'absolute', left: 0, right: 0, bottom: 26, textAlign: 'center',
            fontFamily: FONT.sans, fontSize: 11, color: 'rgba(143,134,124,0.65)',
          }}>Trigger 为独立开源项目，与片中提及的各厂商无隶属或背书关系。</div>
        </div>
      )}
    </div>
  );
};
