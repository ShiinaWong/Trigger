import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { Ribbon, Comet, makeBezier, bez, BezierPts } from '../components/Ribbon';
import { InkBleed, TrackIn } from '../components/text';

// S3 · DROP · 光带破夜＋标题（绝对 f1920–2400 → 局部 0–480）
const A = (abs: number) => abs - 1920;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpBez = (b0: BezierPts, b1: BezierPts, t: number): BezierPts => ({
  p0: [lerp(b0.p0[0], b1.p0[0], t), lerp(b0.p0[1], b1.p0[1], t)],
  p1: [lerp(b0.p1[0], b1.p1[0], t), lerp(b0.p1[1], b1.p1[1], t)],
  p2: [lerp(b0.p2[0], b1.p2[0], t), lerp(b0.p2[1], b1.p2[1], t)],
  p3: [lerp(b0.p3[0], b1.p3[0], t), lerp(b0.p3[1], b1.p3[1], t)],
});

export const S3: React.FC = () => {
  const f = useCurrentFrame();

  // 破夜光带：18 帧画完
  const shot = makeBezier(180, 540, 1740, 540);
  shot.p1 = [700, 380]; shot.p2 = [1220, 700];
  const drawP = interpolate(f, [0, 18], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // 收短成 logo 下划线：f110-140 连续插值
  const underline = makeBezier(680, 600, 1240, 600);
  const contract = interpolate(f, [110, 140], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const ribbonB = contract > 0 ? lerpBez(shot, underline, contract) : shot;

  // 墨晕揭幕：f6-70，7 个种子点扩张圆
  const seeds: number[][] = [];
  for (let i = 0; i < 7; i++) seeds.push(bez(shot.p0, shot.p1, shot.p2, shot.p3, i / 6));
  const revealR = (i: number) => interpolate(f - 6 - i * 2, [0, 64], [0, 2900], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const breatheW = 2.8 + 0.8 * (0.5 + 0.5 * Math.sin((f / 60) * Math.PI * 2));
  const maxW = lerp(4.2, breatheW * 1.4, contract);

  // 结尾上移淡出
  const outro = interpolate(f, [A(2370), A(2400)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const camScale = interpolate(f, [0, 480], [1.0, 1.04], { easing: EASE_INOUT });
  const cometT = drawP < 1 ? drawP : -1;

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {/* 宣纸层在下 */}
      <CanvasBg />
      <World scale={camScale}>
        {/* logo 文案区（在墨夜层下，但揭幕完成后才出现） */}
        <div style={{
          position: 'absolute', inset: 0,
          transform: `translateY(${-24 * outro}px)`, opacity: 1 - outro,
        }}>
          <TrackIn at={A(2040)} dur={60} from={0.3} to={0.06}
            style={{
              position: 'absolute', left: 0, right: 0, top: 300, textAlign: 'center',
              fontFamily: FONT.serif, fontWeight: 700, fontSize: 200, color: C.ink,
            }}>Trigger</TrackIn>
          <div style={{
            position: 'absolute', left: 0, right: 0, top: 330, textAlign: 'center',
            ...TYPE.KICKER, color: C.maple,
            opacity: interpolate(f - A(2100), [0, 20], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
          }}>MULTI-AGENT ORCHESTRATION // 开源</div>
          {f >= A(2160) && (
            <InkBleed text="把 agent 的真实会话，串成流水线。" at={A(2160)} accent="真实会话"
              style={{ position: 'absolute', left: 0, right: 0, top: 690, textAlign: 'center', ...TYPE.H1, fontSize: 64, color: C.ink }} />
          )}
          {f >= A(2280) && (
            <InkBleed text="devin · codex · DeepSeek——它们还不知道自己被编排了。" at={A(2280)} stagger={1}
              style={{ position: 'absolute', left: 0, right: 0, top: 795, textAlign: 'center', ...TYPE.H2, fontSize: 28, color: C.ash }} />
          )}
        </div>
      </World>

      {/* 墨夜层（带墨晕揭幕 mask）＋ 光带（在最上层，揭幕前后都可见） */}
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        <defs>
          <filter id="inkEdge" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="7" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="60" />
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <mask id="revealMask">
            <rect width={1920} height={1080} fill="white" />
            {seeds.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={revealR(i)} fill="black" filter="url(#inkEdge)" />
            ))}
          </mask>
        </defs>
        <rect width={1920} height={1080} fill={C.night} mask="url(#revealMask)" />
        {/* 光带 */}
        <g style={{ transform: `translateY(${-24 * outro}px)`, opacity: 1 - outro }}>
          <Ribbon b={ribbonB} progress={drawP} maxW={maxW} />
          <Comet b={ribbonB} t={cometT} size={5} />
        </g>
      </svg>

      {/* 闪白帧 */}
      {f >= 0 && f < 2 && (
        <div style={{ position: 'absolute', inset: 0, background: C.ivory, opacity: 0.3 }} />
      )}
    </div>
  );
};
