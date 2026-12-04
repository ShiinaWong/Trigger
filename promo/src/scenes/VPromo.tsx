import React from 'react';
import { Sequence, interpolate, random, spring, useCurrentFrame } from 'remotion';
import { C, EASE_INOUT, EASE_OUT, FONT, SPRING_POP, SPRING_SOFT, TYPE } from '../tokens';
import { CanvasBg, NightBg } from '../components/CanvasBg';
import { Grain } from '../components/Grain';
import { AgentNode } from '../components/AgentNode';
import { Ribbon, Comet, makeBezier, bez, BezierPts } from '../components/Ribbon';
import { DesktopWindow, Keycap, NightTerminal } from '../components/ui';
import { InkBleed, TrackIn } from '../components/text';
import { STREAM_PAYMENT } from '../data';
import { VSECTIONS } from '../timeline';

// V · 竖屏短版（1080×1920 · 60fps · 40s · 2400 帧）
// 安全区：x 80–940（中心偏左 x=510 避开右侧互动栏），y 240–1540（避开上下平台 UI）

const SAFE_L = 70;
const SAFE_W = 870;
const SAFE_CX = SAFE_L + SAFE_W / 2; // 505

// ---------------- V0 钩子（f0–240）：0 帧直接出大字，4 家窗口竖向错落 ----------------
const V0: React.FC = () => {
  const f = useCurrentFrame();
  const camScale = interpolate(f, [0, 240], [1.0, 1.05]);
  const wins = [
    { v: 'devin',       x: 280, y: 420, w: 390, h: 250, blur: 1.5, at: 0 },
    { v: 'codex',       x: 740, y: 660, w: 410, h: 260, blur: 0.5, at: 15 },
    { v: 'dsh',         x: 290, y: 1180, w: 390, h: 250, blur: 1.5, at: 30 },
    { v: 'antigravity', x: 740, y: 1410, w: 400, h: 250, blur: 1,   at: 45 },
  ];
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <NightBg grid />
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${camScale})` }}>
        {wins.map((w, i) => {
          const p = interpolate(f - w.at, [0, 20], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          return (
            <div key={w.v} style={{ opacity: p * 0.55 }}>
              <NightTerminal x={w.x} y={w.y} w={w.w} h={w.h} vendor={w.v}
                lines={Math.floor(f / 12) + 5 + i * 3} blur={w.blur + (1 - p) * 6} scale={0.96 + 0.04 * p} />
            </div>
          );
        })}
      </div>
      {/* 中央深色柔光衬底，确保首帧钩子文字高对比 */}
      <div style={{
        position: 'absolute', inset: 0,
        background: 'radial-gradient(ellipse 95% 42% at 48% 49%, rgba(14,12,11,0.82) 0%, rgba(14,12,11,0.35) 65%, transparent 100%)',
      }} />
      <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 690, textAlign: 'center' }}>
        <div style={{ ...TYPE.KICKER, fontSize: 19, color: C.amber, marginBottom: 26 }}>
          DEVIN · CODEX · DEEPSEEK · ANTIGRAVITY
        </div>
        <InkBleed text="我把 4 家 AI agent 的" at={0} stagger={1} charDur={10}
          style={{ ...TYPE.H0, fontSize: 78, color: C.nightText, lineHeight: 1.25 }} />
        <InkBleed text="真实会话，" at={14} accent="真实会话" stagger={1} charDur={10}
          style={{ ...TYPE.H0, fontSize: 96, color: C.nightText, lineHeight: 1.22 }} />
        <InkBleed text="串成了流水线。" at={26} stagger={1} charDur={10}
          style={{ ...TYPE.H0, fontSize: 84, color: C.nightText, lineHeight: 1.25 }} />
      </div>
    </div>
  );
};

// ---------------- V1 痛点（f240–600 → 局部 0–360）：上下两窗 + 键帽 + ×N² ----------------
const V1: React.FC = () => {
  const f = useCurrentFrame();
  const presses: number[] = [];
  for (let t = 15; t < 150; t += 30) presses.push(t);
  for (let t = 150; t < 255; t += 15) presses.push(t);
  for (let t = 255; t < 330; t += 8) presses.push(t);
  const past = presses.filter(t => f >= t);
  const idx = past.length;
  const last = past[idx - 1] ?? -99;
  const since = f - last;
  const isC = idx % 2 === 1;
  const cDown = isC && since < 8;
  const vDown = !isC && since < 8;
  const sup2 = f >= 240;
  const counter = f >= 200 ? 'N' : String(Math.max(1, Math.floor(idx / 2) + 1));
  const supDrop = (1 - spring({ frame: f - 240, fps: 60, config: SPRING_POP, durationInFrames: 20 })) * -70;

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <NightBg grid={false} />
      <div style={{ position: 'absolute', left: SAFE_L, top: 245, ...TYPE.KICKER, fontSize: 20, color: C.amber }}>
        01 // 复制粘贴地狱
      </div>

      {/* 脏灰拖尾 */}
      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }}>
        {past.slice(-14).map((t, i) => {
          const pts: string[] = [];
          for (let k = 0; k <= 12; k++) {
            const p = k / 12;
            const jx = (random(`vscx${t}_${k}`) - 0.5) * 14 + Math.sin(Math.PI * p) * (i % 2 === 0 ? 180 : -180);
            const jy = (random(`vscy${t}_${k}`) - 0.5) * 10;
            pts.push(`${SAFE_CX + jx},${540 + p * 540 + jy}`);
          }
          return <polyline key={t} points={pts.join(' ')} fill="none" stroke={C.scribble} strokeWidth={1.3} />;
        })}
      </svg>

      <NightTerminal x={SAFE_CX} y={530} w={680} h={290} vendor="codex" lines={Math.floor(f / 10) + 6} selectedLine={cDown ? 2 : -1} />
      <NightTerminal x={SAFE_CX} y={1100} w={680} h={290} vendor="devin" lines={Math.floor(f / 10) + 9} shakeX={vDown ? Math.sin(since * 3) * 4 : 0} />

      {/* 键帽居中夹在两窗之间 */}
      <Keycap x={SAFE_CX - 235} y={815} label="Ctrl" wide pressed={cDown} scale={0.78} />
      <Keycap x={SAFE_CX - 95}  y={815} label="C"         pressed={cDown} scale={0.78} />
      <Keycap x={SAFE_CX + 75}  y={815} label="Ctrl" wide pressed={vDown} scale={0.78} />
      <Keycap x={SAFE_CX + 215} y={815} label="V"         pressed={vDown} scale={0.78} />

      {/* 复制 / 粘贴 大字 */}
      {f < 150 && since < 26 && idx > 0 && (
        <div style={{
          position: 'absolute', left: SAFE_L, width: SAFE_W, top: 1320, textAlign: 'center',
          ...TYPE.H0, fontSize: 104, color: isC ? C.nightText : C.amber,
        }}>{isC ? '复制。' : '粘贴。'}</div>
      )}

      {/* 计数器 ×N → ×N² */}
      {f >= 150 && (
        <div style={{
          position: 'absolute', left: SAFE_L, width: SAFE_W, top: 1325, textAlign: 'center',
          fontFamily: FONT.mono, fontWeight: 600, fontSize: 124, color: C.ivory,
        }}>
          <span style={{ fontSize: 72, color: C.nightDim, marginRight: 10 }}>×</span>
          <span style={{ position: 'relative', display: 'inline-block' }}>
            {counter}
            {sup2 && (
              <span style={{ position: 'absolute', top: supDrop - 12, right: -48, fontSize: 64, color: C.maple }}>²</span>
            )}
          </span>
        </div>
      )}
    </div>
  );
};

// ---------------- V2 竖向 DROP（f600–840 → 局部 0–240） ----------------
const V2: React.FC = () => {
  const f = useCurrentFrame();
  const shot: BezierPts = { p0: [SAFE_CX, 280], p1: [SAFE_CX - 160, 720], p2: [SAFE_CX + 160, 1080], p3: [SAFE_CX, 1480] };
  const underline = makeBezier(SAFE_CX - 230, 975, SAFE_CX + 230, 975);
  const drawP = interpolate(f, [0, 18], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const contract = interpolate(f, [72, 102], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const b: BezierPts = contract > 0 ? {
    p0: [lerp(shot.p0[0], underline.p0[0], contract), lerp(shot.p0[1], underline.p0[1], contract)],
    p1: [lerp(shot.p1[0], underline.p1[0], contract), lerp(shot.p1[1], underline.p1[1], contract)],
    p2: [lerp(shot.p2[0], underline.p2[0], contract), lerp(shot.p2[1], underline.p2[1], contract)],
    p3: [lerp(shot.p3[0], underline.p3[0], contract), lerp(shot.p3[1], underline.p3[1], contract)],
  } : shot;

  const seeds: number[][] = [];
  for (let i = 0; i < 7; i++) seeds.push(bez(shot.p0, shot.p1, shot.p2, shot.p3, i / 6));
  const revealR = (i: number) => interpolate(f - 6 - i * 2, [0, 56], [0, 2600], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 685, textAlign: 'center' }}>
        <div style={{
          ...TYPE.KICKER, fontSize: 18, color: C.maple, marginBottom: 14,
          opacity: interpolate(f, [90, 110], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
        }}>MULTI-AGENT ORCHESTRATION // 开源</div>
        <TrackIn at={80} dur={45} from={0.28} to={0.06}
          style={{ fontFamily: FONT.serif, fontWeight: 700, fontSize: 162, lineHeight: 1.05, color: C.ink }}>
          Trigger
        </TrackIn>
      </div>
      {f >= 120 && (
        <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 1030, textAlign: 'center' }}>
          <InkBleed text="把 agent 的真实会话，" at={120} accent="真实会话"
            style={{ ...TYPE.H1, fontSize: 58, color: C.ink, lineHeight: 1.3 }} />
          <InkBleed text="串成流水线。" at={136}
            style={{ ...TYPE.H1, fontSize: 58, color: C.ink, lineHeight: 1.3 }} />
          <InkBleed text="devin · codex · DeepSeek · antigravity" at={165} stagger={1}
            style={{ marginTop: 22, ...TYPE.KICKER, fontSize: 18, color: C.ash }} />
        </div>
      )}

      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        <defs>
          <filter id="inkEdgeV2" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="11" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="55" />
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <mask id="revealMaskV2">
            <rect width={1080} height={1920} fill="white" />
            {seeds.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={revealR(i)} fill="black" filter="url(#inkEdgeV2)" />)}
          </mask>
        </defs>
        <rect width={1080} height={1920} fill={C.night} mask="url(#revealMaskV2)" />
        <Ribbon b={b} progress={drawP} maxW={4.4} />
        {drawP < 1 && <Comet b={b} t={drawP} size={5.5} />}
      </svg>
      {f < 2 && <div style={{ position: 'absolute', inset: 0, background: C.ivory, opacity: 0.3 }} />}
    </div>
  );
};

// ---------------- V3 上下分屏 · 两窗同步（f840–1320 → 局部 0–480） ----------------
const V3: React.FC = () => {
  const f = useCurrentFrame();
  const splitIn = interpolate(f, [0, 20], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const chars = Math.floor(Math.max(0, f - 24) / 1.8);
  const syncB: BezierPts = { p0: [SAFE_CX, 815], p1: [SAFE_CX, 900], p2: [SAFE_CX, 960], p3: [SAFE_CX, 1020] };
  const cometT = ((f - 24) % 60) / 60;

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 245, textAlign: 'center' }}>
        <InkBleed text="同一个会话，两个窗口。" at={0} accent="两个窗口"
          style={{ ...TYPE.H0, fontSize: 70, color: C.ink }} />
      </div>

      {/* 上半：Trigger 运行态节点 */}
      <div style={{ position: 'absolute', left: SAFE_CX, top: 560, transform: 'scale(1.55)', transformOrigin: 'center center' }}>
        <AgentNode x={0} y={0} label="重构支付模块的重试逻辑" vendor="devin" status="running"
          tail={STREAM_PAYMENT} tailChars={chars} tailHeight={135} width={295} />
      </div>

      {/* 水平分割线 */}
      <div style={{
        position: 'absolute', left: SAFE_L, top: 960, height: 1,
        width: `${splitIn * SAFE_W}px`, background: C.hairlineStrong,
      }} />

      {/* 竖向同步彗星 */}
      {f >= 24 && (
        <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <Ribbon b={syncB} maxW={2.2} opacity={0.65} />
          <Comet b={syncB} t={cometT} size={4} />
        </svg>
      )}

      {/* 下半：桌面版窗口 */}
      <DesktopWindow x={SAFE_CX} y={1255} w={820} h={430} title="devin · 桌面版" vendor="devin">
        <div style={{ display: 'flex', height: '100%' }}>
          <div style={{ width: 220, borderRight: `1px solid ${C.hairline}`, padding: 10 }}>
            {f >= 210 && (
              <div style={{ background: 'rgba(224,142,44,0.12)', borderRadius: 2, padding: '7px 8px', marginBottom: 6 }}>
                <div style={{ fontSize: 12, color: C.ink, fontWeight: 500 }}>Trigger 创建 · 落地页文案</div>
                <div style={{ fontFamily: FONT.mono, fontSize: 9.5, color: C.amber }}>刚刚</div>
              </div>
            )}
            <div style={{ background: C.inset, boxShadow: `inset 2px 0 0 ${C.maple}`, borderRadius: 2, padding: '7px 8px' }}>
              <div style={{ fontSize: 12, color: C.ink }}>重构支付模块的重试逻辑</div>
              <div style={{ fontFamily: FONT.mono, fontSize: 9.5, color: C.ash }}>2小时前</div>
            </div>
          </div>
          <div style={{ flex: 1, padding: 16, fontFamily: FONT.mono, fontSize: 14, lineHeight: 1.85, color: C.stone, whiteSpace: 'pre-wrap' }}>
            {STREAM_PAYMENT.slice(0, chars)}
          </div>
        </div>
      </DesktopWindow>
    </div>
  );
};

// ---------------- V4 竖排循环 + [[trigger:break]]（f1320–1920 → 局部 0–600） ----------------
const V4: React.FC = () => {
  const f = useCurrentFrame();
  const nodes = [
    { id: 'A', label: '写作者', vendor: 'codex',       y: 520, start: true },
    { id: 'B', label: '审稿人', vendor: 'devin',       y: 830 },
    { id: 'C', label: '总编辑', vendor: 'antigravity', y: 1140 },
  ];
  const nx = 365;
  const eAB: BezierPts = { p0: [nx, 562], p1: [nx, 660], p2: [nx, 700], p3: [nx, 788] };
  const eBC: BezierPts = { p0: [nx, 872], p1: [nx, 970], p2: [nx, 1010], p3: [nx, 1098] };
  const eLoop: BezierPts = { p0: [nx + 130, 1140], p1: [860, 1140], p2: [860, 520], p3: [nx + 130, 520] };

  const rounds = [{ s: 30, d: 120 }, { s: 150, d: 75 }, { s: 225, d: 55 }];
  let rIdx = -1, ph = 0;
  for (let i = 0; i < rounds.length; i++) {
    if (f >= rounds[i].s && f < rounds[i].s + rounds[i].d) { rIdx = i; ph = (f - rounds[i].s) / rounds[i].d; break; }
  }
  const doneRounds = rounds.filter(r => f >= r.s + r.d).length;
  const showBreak = f >= 310 && f < 440;
  const broken = f >= 440;
  const breakGap = interpolate(f, [440, 480], [0, 0.5], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const detach = spring({ frame: f - 310, fps: 60, config: SPRING_POP, durationInFrames: 22 });

  const stOf = (id: string): 'idle' | 'running' | 'done' => {
    if (broken) return 'done';
    if (rIdx < 0) return doneRounds > 0 ? 'done' : 'idle';
    if (id === 'A') return ph < 0.3 ? 'running' : 'done';
    if (id === 'B') return ph < 0.35 ? 'idle' : ph < 0.65 ? 'running' : 'done';
    return ph < 0.7 ? 'idle' : ph < 0.9 ? 'running' : 'done';
  };

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      <div style={{ position: 'absolute', left: SAFE_L, top: 245, ...TYPE.KICKER, fontSize: 20, color: C.maple }}>
        02 // 语义收敛 · 自主跳出
      </div>

      <div style={{ position: 'absolute', inset: 0, filter: showBreak ? 'blur(10px) brightness(0.75)' : undefined }}>
        <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }}>
          <Ribbon b={eAB} maxW={3.5} color="grey" />
          <Ribbon b={eBC} maxW={3.5} color="grey" />
          <Ribbon b={eLoop} maxW={4} color="amber" trigger={!broken} gap={breakGap} opacity={broken ? 0.25 : 1} />
          {rIdx >= 0 && ph >= 0.3 && ph < 0.42 && <Comet b={eAB} t={(ph - 0.3) / 0.12} size={5} />}
          {rIdx >= 0 && ph >= 0.65 && ph < 0.77 && <Comet b={eBC} t={(ph - 0.65) / 0.12} size={5} />}
          {rIdx >= 0 && ph >= 0.9 && !broken && <Comet b={eLoop} t={(ph - 0.9) / 0.1} size={5.5} />}
        </svg>

        {nodes.map((n) => (
          <AgentNode key={n.id} x={nx} y={n.y} label={n.label} vendor={n.vendor} start={n.start}
            status={stOf(n.id)} width={260} scale={1.22} visits={n.id === 'A' ? Math.max(1, doneRounds + (rIdx >= 0 ? 1 : 0)) : undefined} />
        ))}
      </div>

      {showBreak && (
        <div style={{
          position: 'absolute', left: SAFE_L, width: SAFE_W, top: 790, textAlign: 'center',
          transform: `scale(${1.3 - 0.3 * detach})`, opacity: detach,
        }}>
          <div style={{
            fontFamily: FONT.mono, fontWeight: 600, fontSize: 64, color: C.maple,
            textShadow: '0 0 14px rgba(224,142,44,0.65)',
          }}>[[trigger:break]]</div>
          <div style={{ marginTop: 22, ...TYPE.H2, fontSize: 30, color: C.ink }}>循环里的节点会被自动教会这个词</div>
        </div>
      )}

      {broken && (
        <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 1330, textAlign: 'center' }}>
          <InkBleed text="它们自己觉得够了，就停。" at={450} accent="就停"
            style={{ ...TYPE.H1, fontSize: 62, color: C.ink }} />
        </div>
      )}
    </div>
  );
};

// ---------------- V5 收尾（f1920–2400 → 局部 0–480） ----------------
const V5: React.FC = () => {
  const f = useCurrentFrame();
  const underline = makeBezier(SAFE_CX - 230, 915, SAFE_CX + 230, 915);
  const fadeOut = interpolate(f, [455, 480], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - fadeOut }}>
      <CanvasBg />
      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }}>
        <Ribbon b={underline} progress={interpolate(f, [15, 42], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} maxW={4} />
      </svg>
      <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 690, textAlign: 'center' }}>
        <TrackIn at={10} dur={35} from={0.25} to={0.06}
          style={{ fontFamily: FONT.serif, fontWeight: 700, fontSize: 158, lineHeight: 1.05, color: C.ink }}>
          Trigger
        </TrackIn>
      </div>
      <div style={{
        position: 'absolute', left: SAFE_L, width: SAFE_W, top: 970, textAlign: 'center',
        opacity: interpolate(f, [45, 65], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
      }}>
        <div style={{ ...TYPE.KICKER, fontSize: 18, color: C.ash, marginBottom: 24 }}>
          DEVIN · CODEX · DEEPSEEK · ANTIGRAVITY
        </div>
        <div style={{ fontFamily: FONT.mono, fontSize: 32, color: C.ink, fontWeight: 600 }}>github.com/Yfimar/Trigger</div>
        <div style={{ fontFamily: FONT.mono, fontSize: 20, color: C.amber, letterSpacing: '0.2em', marginTop: 18 }}>开源 · MIT · v0.2.1</div>
        <div style={{ fontFamily: FONT.sans, fontSize: 26, color: C.stone, marginTop: 46 }}>完整版见 B 站 / YouTube</div>
      </div>
    </div>
  );
};

export const VPromo: React.FC = () => (
  <div style={{ position: 'absolute', inset: 0, background: '#000', fontFamily: FONT.sans }}>
    <Sequence from={VSECTIONS.V0.from} durationInFrames={VSECTIONS.V0.dur}><V0 /></Sequence>
    <Sequence from={VSECTIONS.V1.from} durationInFrames={VSECTIONS.V1.dur}><V1 /></Sequence>
    <Sequence from={VSECTIONS.V2.from} durationInFrames={VSECTIONS.V2.dur}><V2 /></Sequence>
    <Sequence from={VSECTIONS.V3.from} durationInFrames={VSECTIONS.V3.dur}><V3 /></Sequence>
    <Sequence from={VSECTIONS.V4.from} durationInFrames={VSECTIONS.V4.dur}><V4 /></Sequence>
    <Sequence from={VSECTIONS.V5.from} durationInFrames={VSECTIONS.V5.dur}><V5 /></Sequence>
    <Grain />
  </div>
);
