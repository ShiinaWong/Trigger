import React from 'react';
import { interpolate, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, EASE_IN, FONT, TYPE, SPRING_POP, SPRING_UI, SPRING_SOFT } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { Ribbon, Comet, makeBezier } from '../components/Ribbon';
import { DesktopWindow, GreyBars } from '../components/ui';
import { InkBleed } from '../components/text';
import { AgentNode } from '../components/AgentNode';

// S4 · 原理 · 控制面协议（v2 重写：「三家逆向，一家走正门」，绝对 f2400–3240 → 局部 0–840）
const A = (abs: number) => abs - 2400;

const CHIPS = ['{"method":"session/prompt"}', '{"method":"session/update"}', '{"method":"turn/start"}'];

const VENDORS = [
  { v: 'devin',       label: 'ACP · devin acp',            x: 295,  official: false },
  { v: 'codex',       label: 'app-server · stdio JSON-RPC', x: 738,  official: false },
  { v: 'dsh',         label: 'ACP · dsh --profile acp',     x: 1182, official: false },
  { v: 'antigravity', label: 'sidecar · 官方插件通道',      x: 1625, official: true },
];

const CARDS = [
  { v: 'DEVIN',       line1: 'ACP',        line2: '逆向 Rust 二进制 ＋ 黑匣子日志',                                  official: false },
  { v: 'CODEX',       line1: 'app-server', line2: '桌面版安装目录里翻出来的 stdio JSON-RPC',                          official: false },
  { v: 'DSH',         line1: 'ACP',        line2: '官方插件市场里躺着 dsh-acp-app，写明 automation-only',             official: false },
  { v: 'ANTIGRAVITY', line1: 'sidecar',    line2: '官方插件通道：trigger-bridge 自动安装、热加载，凭据不出信任边界',  official: true },
];

// 协议管道＋JSON-RPC 芯片流（仅前三家逆向窗口使用）
const Pipe: React.FC<{ x: number; y0: number; y1: number; f: number; opacity?: number }> = ({ x, y0, y1, f, opacity = 1 }) => (
  <g opacity={opacity}>
    <line x1={x} y1={y0} x2={x} y2={y1} stroke="rgba(28,25,23,0.35)" strokeWidth={12} strokeLinecap="round" opacity={0.22} />
    <line x1={x} y1={y0} x2={x} y2={y1} stroke={C.amber} strokeWidth={2} opacity={0.55} />
    {CHIPS.map((chip, i) => {
      const t = ((f * 5.2 + i * 260) % 780) / 780;
      const cy = y0 + (y1 - y0) * t;
      return (
        <g key={i} opacity={t > 0.03 && t < 0.96 ? 1 : 0}>
          <rect x={x - 74} y={cy - 10} width={148} height={20} rx={2} fill={C.ink} opacity={0.92} />
          <text x={x} y={cy + 3.5} textAnchor="middle" fill={C.ivory} fontSize={9.2} fontFamily={FONT.mono}>{chip}</text>
        </g>
      );
    })}
  </g>
);

// 小钥匙图标（代表 LS 凭据：只在青瓷信任边界内轻弹，绝不出界）
const KeyIcon: React.FC<{ x: number; y: number; opacity: number }> = ({ x, y, opacity }) => (
  <svg width={26} height={16} viewBox="0 0 26 16" style={{ position: 'absolute', left: x - 13, top: y - 8, opacity, pointerEvents: 'none' }}>
    <circle cx={6.5} cy={8} r={4.5} fill="none" stroke={C.trust} strokeWidth={1.8} />
    <line x1={11} y1={8} x2={23.5} y2={8} stroke={C.trust} strokeWidth={1.8} strokeLinecap="round" />
    <line x1={18.5} y1={8} x2={18.5} y2={12.5} stroke={C.trust} strokeWidth={1.8} strokeLinecap="round" />
    <line x1={22} y1={8} x2={22} y2={11.5} stroke={C.trust} strokeWidth={1.8} strokeLinecap="round" />
  </svg>
);

export const S4: React.FC = () => {
  const f = useCurrentFrame();

  // ---- S4-1：单窗弹出 + X 光扫描（f2400..2640）
  const winIn = spring({ frame: f, fps: 60, config: SPRING_UI, durationInFrames: 40 });
  const scan = interpolate(f, [A(2520), A(2560)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // ---- S4-2：拉远排开成四扇窗口（f2640..2700）
  const spread = interpolate(f, [A(2640), A(2700)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const plateIn = (i: number) => spring({ frame: f - A(2700) - i * 30, fps: 60, config: SPRING_POP, durationInFrames: 26 });

  // 正门触发（f2790）：插件滑入卡扣 + 青瓷信任边界擦出 + 铭牌推出 + 钥匙轻弹
  const plugIn = spring({ frame: f - A(2790), fps: 60, config: SPRING_POP, durationInFrames: 24 });
  const plugged = f >= A(2790);
  const boundaryP = interpolate(f, [A(2790), A(2808)], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const sidecarPlateP = interpolate(f, [A(2796), A(2816)], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // 钥匙向右漂近信任边界右缘，碰到后 SPRING_SOFT 柔和弹回
  const keyApproach = interpolate(f, [A(2810), A(2838)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const keyBounce = spring({ frame: f - A(2838), fps: 60, config: SPRING_SOFT, durationInFrames: 34 });
  const keyOffset = keyApproach * 28 - keyBounce * 20;

  // 底部两行 H1 + inline 印章 & 青瓷双线框
  const stampReverse = spring({ frame: f - A(2770), fps: 60, config: SPRING_POP, durationInFrames: 22 });
  const frontDoorFrame = interpolate(f, [A(2824), A(2838)], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const s42TextOut = interpolate(f, [A(2868), A(2882)], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // ---- S4-3：四窗上移缩小 + 四张 3D 考古卡片翻入 + 翻折收回 + 四条光带汇流（f2880..3120）
  const rise = interpolate(f, [A(2880), A(2940)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const cardFlipIn = (i: number) => spring({ frame: f - A(2892) - i * 8, fps: 60, config: SPRING_UI, durationInFrames: 28 });
  const cardFoldOut = interpolate(f, [A(2990), A(3018)], [0, 1], { easing: EASE_IN, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const pipesFade = interpolate(f, [A(2876), A(2905)], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // 四条汇流光带：从四扇上移后的窗口底部弯折汇入底部中央引擎节点 (960, 815)
  const ribbonP = interpolate(f, [A(3000), A(3080)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const onlyEngine = interpolate(f, [A(3120), A(3170)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const ribbons = VENDORS.map((v) => {
    const sx = v.x;
    const sy = 318;
    const tx = 960;
    const ty = 782;
    return {
      v: v.v,
      official: v.official,
      b: {
        p0: [sx, sy],
        p1: [sx, sy + 210],
        p2: [tx + (sx - tx) * 0.22, ty - 170],
        p3: [tx, ty],
      },
    };
  });

  // S4-1 顶部标题
  const h1 = f < A(2560) ? '每家桌面版，都不是魔法。' : f < A(2880) ? '它们背后，都有一条控制面协议。' : '';

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      <World>
        {/* KICKER */}
        <div style={{ position: 'absolute', left: 160, top: 96, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10, opacity: 1 - onlyEngine }}>
          03 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> 原理
        </div>

        {/* 顶部 H1 */}
        {h1 && (
          <div style={{ position: 'absolute', left: 0, right: 0, top: 155, textAlign: 'center', opacity: (1 - onlyEngine) * s42TextOut }}>
            <InkBleed key={h1} text={h1} at={f < A(2560) ? A(2420) : A(2560)} accent={f < A(2560) ? '不是魔法' : '控制面协议'}
              style={{ ...TYPE.H1, fontSize: 58, color: C.ink }} />
          </div>
        )}

        {/* 四扇窗口（前三扇 X 光 + 管道；第四扇 ANTIGRAVITY 保持完整实体 + 官方 sidecar 插件槽 + 青瓷信任边界） */}
        {VENDORS.map((v, i) => {
          const isInitial = i === 1; // 初始单窗由第 2 扇（codex）展开，其余三扇在 spread 时浮现
          const baseOp = isInitial ? winIn : spread * winIn;
          if (baseOp <= 0) return null;

          const wx = interpolate(spread, [0, 1], [960, v.x]);
          const wy = interpolate(rise, [0, 1], [interpolate(spread, [0, 1], [485, 425]), 228]);
          const wW = interpolate(spread, [0, 1], [540, 350]);
          const wH = interpolate(spread, [0, 1], [330, 215]);
          const sScale = interpolate(rise, [0, 1], [1, 0.72]);
          const xrayVal = v.official ? 0 : (isInitial ? scan : spread);

          return (
            <div key={v.v} style={{ opacity: baseOp * (1 - onlyEngine) }}>
              {/* 窗口主体 */}
              <div style={{
                position: 'absolute', left: wx, top: wy,
                transform: `translate(-50%,-50%) scale(${sScale})`,
              }}>
                {/* ANTIGRAVITY 专属：青瓷 TRUST BOUNDARY 信任边界 */}
                {v.official && boundaryP > 0 && (
                  <div style={{
                    position: 'absolute',
                    left: -wW / 2 - 26, top: -wH / 2 - 26,
                    width: wW + 52, height: wH + 52,
                    border: `1.5px dashed ${C.trust}`,
                    borderRadius: 6,
                    background: 'rgba(94,139,116,0.035)',
                    clipPath: `inset(-18px ${(1 - boundaryP) * 100}% -4px -4px)`,
                    pointerEvents: 'none',
                  }}>
                    <span style={{
                      position: 'absolute', left: 10, top: -9,
                      background: C.mist, padding: '1px 7px',
                      fontFamily: FONT.mono, fontSize: 10.5, fontWeight: 600,
                      letterSpacing: '0.14em', color: C.trust,
                    }}>TRUST BOUNDARY</span>
                  </div>
                )}

                <DesktopWindow
                  x={0} y={0} w={wW} h={wH}
                  title={spread < 0.15 && isInitial ? '某厂商 · 桌面版' : `${v.v} · 桌面版`}
                  vendor={v.v}
                  xray={xrayVal}
                  borderColor={v.official && plugged ? 'rgba(94,139,116,0.45)' : undefined}
                >
                  <GreyBars rows={4} pad={14} />

                  {/* ANTIGRAVITY 右侧插件槽 + trigger-bridge 卡扣 */}
                  {v.official && (
                    <div style={{
                      position: 'absolute', right: 12, bottom: 14, width: 136, height: 34,
                      border: plugged ? `1.5px solid ${C.trust}` : '1.5px dashed rgba(87,80,73,0.42)',
                      borderRadius: 3,
                      background: plugged ? 'rgba(94,139,116,0.12)' : 'rgba(234,227,213,0.45)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      overflow: 'hidden',
                    }}>
                      {!plugged ? (
                        <span style={{ fontFamily: FONT.mono, fontSize: 9.5, color: C.ash, letterSpacing: '0.06em' }}>PLUGIN SLOT</span>
                      ) : (
                        <div style={{
                          transform: `translateY(${(1 - plugIn) * 32}px)`,
                          fontFamily: FONT.mono, fontSize: 11, fontWeight: 600, color: C.trust,
                          display: 'flex', alignItems: 'center', gap: 5,
                        }}>
                          <span style={{ width: 6, height: 6, borderRadius: 999, background: C.trust }} />
                          trigger-bridge
                        </div>
                      )}
                    </div>
                  )}
                </DesktopWindow>

                {/* ANTIGRAVITY 信任边界内的小钥匙（漂向边界被弹回，凭据不出界） */}
                {v.official && f >= A(2805) && rise < 0.7 && (
                  <KeyIcon x={wW / 2 - 22 + keyOffset} y={-wH / 2 + 64} opacity={(1 - rise) * 0.95} />
                )}

                {/* S4-1 扫描线 */}
                {scan > 0 && scan < 1 && isInitial && (
                  <div style={{
                    position: 'absolute', left: -wW / 2 - 14, width: wW + 28, top: -wH / 2 + scan * wH, height: 2,
                    background: C.amber, boxShadow: '0 0 12px rgba(224,142,44,0.85)',
                  }} />
                )}
              </div>

              {/* 前三家：管道 + 芯片 + 脉冲核心 */}
              {!v.official && scan > 0.55 && pipesFade > 0 && (
                <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
                  <Pipe x={wx} y0={wy + (wH * sScale) / 2} y1={660} f={f} opacity={(isInitial ? 1 : spread) * pipesFade} />
                  <circle cx={wx} cy={672} r={9 + 3 * Math.sin((f / 30) * Math.PI * 2)} fill="none"
                    stroke={C.amber} strokeWidth={2} opacity={(isInitial ? 1 : spread) * pipesFade * 0.8} />
                </svg>
              )}

              {/* 前三家：墨色底盖章铭牌 */}
              {!v.official && plateIn(i) > 0 && pipesFade > 0 && (
                <div style={{
                  position: 'absolute', left: wx, top: 615,
                  transform: `translate(-50%,-50%) scale(${1.15 - 0.15 * plateIn(i)})`,
                  background: C.ink, color: C.ivory, fontFamily: FONT.mono, fontSize: 13.5,
                  padding: '7px 13px', borderRadius: 2, whiteSpace: 'nowrap',
                  opacity: Math.min(1, plateIn(i)) * pipesFade,
                  boxShadow: '0 8px 20px rgba(28,25,23,0.22)',
                }}>{v.label}</div>
              )}

              {/* 第四家：青瓷描边铭牌从插件槽下方平滑推出 */}
              {v.official && sidecarPlateP > 0 && pipesFade > 0 && (
                <div style={{
                  position: 'absolute', left: wx, top: 615 - (1 - sidecarPlateP) * 28,
                  transform: 'translate(-50%,-50%)',
                  background: C.ivory, color: C.trust,
                  border: `1.5px solid ${C.trust}`,
                  fontFamily: FONT.mono, fontSize: 13.5, fontWeight: 600,
                  padding: '6px 14px', borderRadius: 2, whiteSpace: 'nowrap',
                  opacity: sidecarPlateP * pipesFade,
                  boxShadow: '0 8px 20px rgba(94,139,116,0.14)',
                }}>{v.label}</div>
              )}
            </div>
          );
        })}

        {/* S4-2 底部两行文案（inline 紧贴关键词的枫红印章框 + 青瓷双线框） */}
        {f >= A(2770) && s42TextOut > 0 && (
          <div style={{ position: 'absolute', left: 0, right: 0, top: 735, textAlign: 'center', opacity: s42TextOut }}>
            <div style={{ ...TYPE.H1, fontSize: 56, color: C.ink, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <span>三家的协议，我</span>
              <span style={{ position: 'relative', display: 'inline-block', padding: '0 10px', margin: '0 2px', color: C.maple }}>
                全逆向了
                <span style={{
                  position: 'absolute', inset: '-4px -2px',
                  border: `2.5px solid ${C.maple}`, borderRadius: 2,
                  transform: `scale(${1.3 - 0.3 * stampReverse}) rotate(${(1 - stampReverse) * 3}deg)`,
                  opacity: stampReverse, pointerEvents: 'none',
                }} />
              </span>
              <span>。</span>
            </div>

            {f >= A(2820) && (
              <div style={{
                marginTop: 18, ...TYPE.H1, fontSize: 56, color: C.ink,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                opacity: interpolate(f, [A(2820), A(2834)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
              }}>
                <span>第四家，走</span>
                <span style={{ position: 'relative', display: 'inline-block', padding: '2px 14px', margin: '0 4px', color: C.trust }}>
                  正门
                  {/* 青瓷双线框：从中心对称展开，稳重不旋转 */}
                  <span style={{
                    position: 'absolute', inset: '-3px 0',
                    border: `1.5px solid ${C.trust}`, borderRadius: 2,
                    transform: `scaleX(${frontDoorFrame})`, transformOrigin: 'center',
                    opacity: frontDoorFrame, pointerEvents: 'none',
                  }} />
                  <span style={{
                    position: 'absolute', inset: '-7px -4px',
                    border: `1px solid rgba(94,139,116,0.55)`, borderRadius: 3,
                    transform: `scaleX(${frontDoorFrame})`, transformOrigin: 'center',
                    opacity: frontDoorFrame, pointerEvents: 'none',
                  }} />
                </span>
                <span>。</span>
              </div>
            )}
          </div>
        )}

        {/* S4-3 四张 3D 翻入考古卡片 */}
        {f >= A(2888) && cardFoldOut < 1 && (
          <div style={{ position: 'absolute', inset: 0, perspective: 1400 }}>
            {CARDS.map((c, i) => {
              const flip = cardFlipIn(i);
              const rotY = (1 - flip) * 88;
              const rotX = cardFoldOut * 88;
              return (
                <div key={c.v} style={{
                  position: 'absolute', left: VENDORS[i].x - 190, top: 445, width: 380, height: 186,
                  transform: `rotateY(${rotY}deg) rotateX(${rotX}deg) translateY(${-cardFoldOut * 40}px)`,
                  transformOrigin: 'center top',
                  opacity: Math.min(1, flip * 1.4) * (1 - cardFoldOut),
                  background: C.card,
                  border: `1px solid ${c.official ? 'rgba(94,139,116,0.35)' : C.hairline}`,
                  borderLeft: c.official ? `3px solid ${C.trust}` : `2px solid ${C.vendor[VENDORS[i].v]}`,
                  borderRadius: 2,
                  boxShadow: '0 10px 28px rgba(42,31,18,0.07)',
                  padding: '18px 20px',
                }}>
                  <div style={{ ...TYPE.KICKER, color: c.official ? C.trust : C.maple, fontSize: 13.5, marginBottom: 8 }}>{c.v}</div>
                  <div style={{ fontFamily: FONT.mono, fontWeight: 600, fontSize: 16, color: C.ink, marginBottom: 10 }}>{c.line1}</div>
                  <div style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 1.65, color: C.stone }}>{c.line2}</div>
                </div>
              );
            })}
          </div>
        )}

        {/* S4-3 / S4-4 四条棱镜光带汇流 → Trigger 流程引擎节点 */}
        {ribbonP > 0 && (
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {ribbons.map((r, i) => (
              <Ribbon key={r.v} b={r.b} progress={ribbonP} maxW={3.3}
                color={r.official ? 'celadon' : 'amber'} trigger opacity={1} />
            ))}
            {/* 第四条光带穿出青瓷信任边界的发光开口点 */}
            {onlyEngine < 1 && (
              <circle cx={1625} cy={318} r={5.5} fill={C.ivory} stroke={C.trust} strokeWidth={2}
                opacity={(1 - onlyEngine) * Math.min(1, ribbonP * 3)}
                style={{ filter: 'drop-shadow(0 0 8px rgba(94,139,116,0.85))' }} />
            )}
            {/* 四颗彗星同时抵达引擎节点 */}
            {ribbonP >= 0.85 && ribbons.map((r, i) => (
              <Comet key={`cm${r.v}`} b={r.b} tint={r.official ? 'celadon' : 'amber'}
                t={interpolate(f - A(3056), [0, 24], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
            ))}
          </svg>
        )}

        {ribbonP > 0.2 && (
          <AgentNode x={960} y={815} label="Trigger 流程引擎" vendor="trigger" start
            status={f >= A(3080) ? 'running' : 'idle'}
            scale={interpolate(ribbonP, [0.2, 0.9], [0.65, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}
            opacity={1} width={250} />
        )}

        {/* S4-4 H0 */}
        {f >= A(3130) && (
          <InkBleed text="说的是和桌面版同一种语言。" at={A(3130)} accent="同一种语言"
            style={{ position: 'absolute', left: 0, right: 0, top: 340, textAlign: 'center', ...TYPE.H0, fontSize: 88, color: C.ink }} />
        )}
      </World>
    </div>
  );
};
