import React from 'react';
import { Sequence, interpolate, random, spring, useCurrentFrame } from 'remotion';
import { C, EASE_INOUT, EASE_OUT, FONT, SPRING_POP, TYPE } from '../tokens';
import { CanvasBg, NightBg } from '../components/CanvasBg';
import { Grain } from '../components/Grain';
import { AgentNode } from '../components/AgentNode';
import { Ribbon, Comet, makeBezier, bez, BezierPts } from '../components/Ribbon';
import { DesktopWindow, Keycap, NightTerminal } from '../components/ui';
import { InkBleed, TrackIn } from '../components/text';
import { STREAM_PAYMENT } from '../data';
import { VSECTIONS } from '../timeline';

// V · 竖屏短版（v2.1：修复 V2 光带穿字 + 彻底消除 V3 后 4.8s 与 V5 后 6.5s 死屏）
// 安全区：x 70–940（中心偏左 x=505 避开右侧平台互动栏），y 240–1540

const SAFE_L = 70;
const SAFE_W = 870;
const SAFE_CX = SAFE_L + SAFE_W / 2; // 505

// ---------------- V0 钩子（f0–240）：0 帧直接出大字，4 家窗口竖向错落 ----------------
const V0: React.FC = () => {
  const f = useCurrentFrame();
  const camScale = interpolate(f, [0, 240], [1.0, 1.05]);
  const wins = [
    { v: 'devin',       x: 280, y: 420,  w: 390, h: 250, blur: 1.5, at: 0 },
    { v: 'codex',       x: 740, y: 660,  w: 410, h: 260, blur: 0.5, at: 15 },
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
            <div key={w.v} style={{ opacity: p * 0.58 }}>
              <NightTerminal x={w.x} y={w.y} w={w.w} h={w.h} vendor={w.v}
                lines={Math.floor(f / 12) + 5 + i * 3} blur={w.blur + (1 - p) * 6} scale={0.96 + 0.04 * p} />
            </div>
          );
        })}
      </div>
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

      {/* 脏灰拖尾（提亮至 0.22 / 1.8px 确保小屏高可读） */}
      <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0 }}>
        {past.slice(-16).map((t, i) => {
          const pts: string[] = [];
          for (let k = 0; k <= 12; k++) {
            const p = k / 12;
            const jx = (random(`vscx${t}_${k}`) - 0.5) * 14 + Math.sin(Math.PI * p) * (i % 2 === 0 ? 180 : -180);
            const jy = (random(`vscy${t}_${k}`) - 0.5) * 10;
            pts.push(`${SAFE_CX + jx},${540 + p * 540 + jy}`);
          }
          return <polyline key={t} points={pts.join(' ')} fill="none" stroke="rgba(250,247,241,0.22)" strokeWidth={1.8} />;
        })}
      </svg>

      <NightTerminal x={SAFE_CX} y={530} w={680} h={290} vendor="codex" lines={Math.floor(f / 10) + 6} selectedLine={cDown ? 2 : -1} />
      <NightTerminal x={SAFE_CX} y={1100} w={680} h={290} vendor="devin" lines={Math.floor(f / 10) + 9} shakeX={vDown ? Math.sin(since * 3) * 4 : 0} />

      <Keycap x={SAFE_CX - 235} y={815} label="Ctrl" wide pressed={cDown} scale={0.78} />
      <Keycap x={SAFE_CX - 95}  y={815} label="C"         pressed={cDown} scale={0.78} />
      <Keycap x={SAFE_CX + 75}  y={815} label="Ctrl" wide pressed={vDown} scale={0.78} />
      <Keycap x={SAFE_CX + 215} y={815} label="V"         pressed={vDown} scale={0.78} />

      {f < 150 && since < 26 && idx > 0 && (
        <div style={{
          position: 'absolute', left: SAFE_L, width: SAFE_W, top: 1320, textAlign: 'center',
          ...TYPE.H0, fontSize: 104, color: isC ? C.nightText : C.amber,
        }}>{isC ? '复制。' : '粘贴。'}</div>
      )}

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

// ---------------- V2 竖向 DROP（v2.1：光带先收平 f46..72，再显 Trigger f72，零穿字） ----------------
const V2: React.FC = () => {
  const f = useCurrentFrame();
  const shot: BezierPts = { p0: [SAFE_CX, 280], p1: [SAFE_CX - 160, 720], p2: [SAFE_CX + 160, 1080], p3: [SAFE_CX, 1480] };
  const underline = makeBezier(SAFE_CX - 235, 925, SAFE_CX + 235, 925);
  const drawP = interpolate(f, [0, 18], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const contract = interpolate(f, [46, 72], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const b: BezierPts = contract > 0 ? {
    p0: [lerp(shot.p0[0], underline.p0[0], contract), lerp(shot.p0[1], underline.p0[1], contract)],
    p1: [lerp(shot.p1[0], underline.p1[0], contract), lerp(shot.p1[1], underline.p1[1], contract)],
    p2: [lerp(shot.p2[0], underline.p2[0], contract), lerp(shot.p2[1], underline.p2[1], contract)],
    p3: [lerp(shot.p3[0], underline.p3[0], contract), lerp(shot.p3[1], underline.p3[1], contract)],
  } : shot;

  const seeds: number[][] = [];
  for (let i = 0; i < 7; i++) seeds.push(bez(shot.p0, shot.p1, shot.p2, shot.p3, i / 6));
  const revealR = (i: number) => interpolate(f - 6 - i * 2, [0, 52], [0, 2600], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const breatheW = 3.8 + 0.9 * (0.5 + 0.5 * Math.sin((f / 45) * Math.PI * 2));

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 635, textAlign: 'center' }}>
        <div style={{
          ...TYPE.KICKER, fontSize: 18, color: C.maple, marginBottom: 16,
          opacity: interpolate(f, [84, 102], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
        }}>MULTI-AGENT ORCHESTRATION // 开源</div>
        {f >= 72 && (
          <TrackIn at={72} dur={38} from={0.26} to={0.06}
            style={{ fontFamily: FONT.serif, fontWeight: 700, fontSize: 158, lineHeight: 1.05, color: C.ink }}>
            Trigger
          </TrackIn>
        )}
      </div>
      {f >= 96 && (
        <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 982, textAlign: 'center' }}>
          <InkBleed text="把 agent 的真实会话，" at={96} accent="真实会话" stagger={1} charDur={12}
            style={{ ...TYPE.H1, fontSize: 58, color: C.ink, lineHeight: 1.32 }} />
          <InkBleed text="串成流水线。" at={112} stagger={1} charDur={12}
            style={{ ...TYPE.H1, fontSize: 58, color: C.ink, lineHeight: 1.32 }} />
          <InkBleed text="DEVIN · CODEX · DEEPSEEK · ANTIGRAVITY" at={130} stagger={1} charDur={8}
            style={{ marginTop: 26, ...TYPE.KICKER, fontSize: 18, color: C.ash }} />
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
        <Ribbon b={b} progress={drawP} maxW={contract >= 1 ? breatheW : 4.4} />
        {drawP < 1 && <Comet b={b} t={drawP} size={5.5} />}
      </svg>
      {f < 2 && <div style={{ position: 'absolute', inset: 0, background: C.ivory, opacity: 0.3 }} />}
    </div>
  );
};

// ---------------- V3 上下分屏 · 两窗同步（v2.1：三拍连贯推进，彻底消除后 4.8s 死屏） ----------------
const V3_STREAM_FULL = STREAM_PAYMENT + '\n✓ 已写入 src/payment/retry.ts · 12 tests passed';

const V3: React.FC = () => {
  const f = useCurrentFrame();
  const splitIn = interpolate(f, [0, 20], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const chars = Math.floor(Math.max(0, f - 20) / 1.9);
  const doneRun = f >= 295;
  const syncB: BezierPts = { p0: [SAFE_CX, 815], p1: [SAFE_CX, 900], p2: [SAFE_CX, 960], p3: [SAFE_CX, 1020] };
  const cometT = ((f - 20) % 52) / 52;

  // 第三拍（f340..480）：「不是截图识别 / 不是剪贴板 hack → 借用 → 编排 → 归还」覆盖收束
  const ph3 = f >= 340;
  const veil = interpolate(f, [340, 354], [0, 0.86], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const strike1 = interpolate(f, [352, 366], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const strike2 = interpolate(f, [374, 388], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const finalIn = interpolate(f, [402, 422], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 245, textAlign: 'center' }}>
        <InkBleed text="同一个会话，两个窗口。" at={0} accent="两个窗口"
          style={{ ...TYPE.H0, fontSize: 70, color: C.ink }} />
      </div>

      {/* 上半：Trigger 运行态 → 完成态节点 */}
      <div style={{ position: 'absolute', left: SAFE_CX, top: 555, transform: 'scale(1.52)', transformOrigin: 'center center' }}>
        <AgentNode x={0} y={0} label="重构支付模块的重试逻辑" vendor="devin" status={doneRun ? 'done' : 'running'}
          tail={V3_STREAM_FULL} tailChars={chars} tailHeight={145} width={295} />
      </div>

      {/* 水平分割线 */}
      <div style={{
        position: 'absolute', left: SAFE_L, top: 960, height: 1,
        width: `${splitIn * SAFE_W}px`, background: C.hairlineStrong,
      }} />

      {f >= 20 && !doneRun && (
        <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <Ribbon b={syncB} maxW={2.2} opacity={0.65} />
          <Comet b={syncB} t={cometT} size={4} />
        </svg>
      )}

      {/* 下半：桌面版窗口 */}
      <DesktopWindow x={SAFE_CX} y={1240} w={820} h={420} title="devin · 桌面版" vendor="devin">
        <div style={{ display: 'flex', height: '100%' }}>
          <div style={{ width: 225, borderRight: `1px solid ${C.hairline}`, padding: 10 }}>
            {f >= 150 && (
              <div style={{
                transform: `translateY(${interpolate(f - 150, [0, 18], [-18, 0], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}px)`,
                opacity: interpolate(f - 150, [0, 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
                background: 'rgba(224,142,44,0.12)', borderRadius: 2, padding: '7px 8px', marginBottom: 6,
              }}>
                <div style={{ fontSize: 12, color: C.ink, fontWeight: 500 }}>Trigger 创建 · 落地页文案</div>
                <div style={{ fontFamily: FONT.mono, fontSize: 9.5, color: C.amber }}>刚刚</div>
              </div>
            )}
            <div style={{ background: C.inset, boxShadow: `inset 2px 0 0 ${doneRun ? C.celadon : C.maple}`, borderRadius: 2, padding: '7px 8px' }}>
              <div style={{ fontSize: 12, color: C.ink }}>重构支付模块的重试逻辑</div>
              <div style={{ fontFamily: FONT.mono, fontSize: 9.5, color: doneRun ? C.celadon : C.ash }}>
                {doneRun ? '已完成 · 可随时接管' : '实时同步中…'}
              </div>
            </div>
          </div>
          <div style={{ flex: 1, padding: 16, fontFamily: FONT.mono, fontSize: 14, lineHeight: 1.85, color: C.stone, whiteSpace: 'pre-wrap' }}>
            {V3_STREAM_FULL.slice(0, chars)}
            {!doneRun && <span style={{ display: 'inline-block', width: 2, height: 14, background: C.amber, verticalAlign: -2, opacity: Math.floor(f / 15) % 2 ? 1 : 0.2 }} />}
          </div>
        </div>
      </DesktopWindow>

      {/* 底部副文案（f120..335） */}
      {f >= 120 && !ph3 && (
        <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 1480, textAlign: 'center' }}>
          <InkBleed text={doneRun ? '运行结束自动归还，桌面版随时接管。' : '上下文、记忆，全部继承。'} key={doneRun ? 'd' : 'r'} at={doneRun ? 295 : 120}
            style={{ ...TYPE.H2, fontSize: 30, color: doneRun ? C.celadon : C.stone }} />
        </div>
      )}

      {/* 第三拍：不是 hack → 借用 → 编排 → 归还 */}
      {ph3 && (
        <div style={{ position: 'absolute', inset: 0, background: `rgba(243,238,228,${veil})`, zIndex: 20 }}>
          {[
            { t: '不是截图识别', s: strike1, at: 344, y: 780 },
            { t: '不是剪贴板 hack', s: strike2, at: 366, y: 885 },
          ].map((item, i) => (
            <div key={i} style={{
              position: 'absolute', left: SAFE_L, width: SAFE_W, top: item.y, textAlign: 'center',
              opacity: interpolate(f - item.at, [0, 8], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) * (1 - finalIn),
              transform: `translateY(${-28 * finalIn}px)`,
            }}>
              <span style={{ ...TYPE.H1, fontSize: 56, color: C.stone, position: 'relative', display: 'inline-block' }}>
                {item.t}
                <span style={{ position: 'absolute', left: 0, top: '55%', height: 3.5, width: `${item.s * 100}%`, background: C.maple }} />
              </span>
            </div>
          ))}
          {finalIn > 0 && (
            <div style={{
              position: 'absolute', left: SAFE_L, width: SAFE_W, top: 860, textAlign: 'center',
              fontFamily: FONT.mono, fontWeight: 700, fontSize: 58, color: C.ink,
              opacity: finalIn, transform: `scale(${0.92 + 0.08 * finalIn})`,
            }}>
              借用 <span style={{ color: C.maple }}>→</span> 编排 <span style={{ color: C.maple }}>→</span> 归还
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ---------------- V4 竖排循环 + [[trigger:break]]（f1320–1920 → 局部 0–600） ----------------
const V4: React.FC = () => {
  const f = useCurrentFrame();
  const nodes = [
    { id: 'A', label: '写作者', vendor: 'codex',       y: 520,  start: true },
    { id: 'B', label: '审稿人', vendor: 'devin',       y: 830 },
    { id: 'C', label: '总编辑', vendor: 'antigravity', y: 1140 },
  ];
  const nx = 365;
  const eAB: BezierPts = { p0: [nx, 562], p1: [nx, 660], p2: [nx, 700], p3: [nx, 788] };
  const eBC: BezierPts = { p0: [nx, 872], p1: [nx, 970], p2: [nx, 1010], p3: [nx, 1098] };
  const eLoop: BezierPts = { p0: [nx + 130, 1140], p1: [860, 1140], p2: [860, 520], p3: [nx + 130, 520] };

  const rounds = [{ s: 25, d: 115 }, { s: 140, d: 75 }, { s: 215, d: 55 }];
  let rIdx = -1, ph = 0;
  for (let i = 0; i < rounds.length; i++) {
    if (f >= rounds[i].s && f < rounds[i].s + rounds[i].d) { rIdx = i; ph = (f - rounds[i].s) / rounds[i].d; break; }
  }
  const doneRounds = rounds.filter(r => f >= r.s + r.d).length;
  const showBreak = f >= 300 && f < 435;
  const broken = f >= 435;
  const breakGap = interpolate(f, [435, 478], [0, 0.5], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const detach = spring({ frame: f - 300, fps: 60, config: SPRING_POP, durationInFrames: 22 });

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

      {/* 轮次角标 */}
      {!showBreak && !broken && rIdx >= 0 && (
        <div style={{
          position: 'absolute', right: 140, top: 325,
          fontFamily: FONT.serif, fontWeight: 900, fontSize: 54, color: C.ink,
        }}>第 {rIdx + 1} 轮</div>
      )}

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
        <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 1320, textAlign: 'center' }}>
          <InkBleed text="它们自己觉得够了，就停。" at={442} accent="就停"
            style={{ ...TYPE.H1, fontSize: 60, color: C.ink }} />
          <InkBleed text="语义收敛，不用硬写终止条件。" at={476}
            style={{ marginTop: 18, ...TYPE.H2, fontSize: 28, color: C.ash }} />
        </div>
      )}
    </div>
  );
};

// ---------------- V5 收尾（v2.1：三拍推进——四厂商正门速览 → 12 光带汇流 Logo → 1s 定格，彻底消除 6.5s 死屏） ----------------
const V5_VENDORS = [
  { v: 'devin',       name: 'DEVIN',       proto: 'ACP · devin acp',             official: false },
  { v: 'codex',       name: 'CODEX',       proto: 'app-server · stdio JSON-RPC', official: false },
  { v: 'dsh',         name: 'DEEPSEEK',    proto: 'ACP · dsh --profile acp',     official: false },
  { v: 'antigravity', name: 'ANTIGRAVITY', proto: 'sidecar · 官方插件正门',       official: true },
];

const V5: React.FC = () => {
  const f = useCurrentFrame();
  // 拍 1（f0..185）：四厂商控制面总览卡片
  const recapOut = interpolate(f, [162, 186], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  // 拍 2（f186..420）：12 光带+彗星汇流 → Trigger 字标 → 地址/开源/Star 逐行揭示
  const converge = interpolate(f, [186, 224], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const underline = makeBezier(SAFE_CX - 235, 920, SAFE_CX + 235, 920);
  const breatheW = 3.8 + 0.7 * (0.5 + 0.5 * Math.sin(((f - 240) / 45) * Math.PI * 2));
  const fadeOut = interpolate(f, [465, 480], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - fadeOut }}>
      <CanvasBg />

      {/* 拍 1：四厂商协议总览（三逆向 + 第四家走正门） */}
      {recapOut < 1 && (
        <div style={{
          position: 'absolute', left: SAFE_L, width: SAFE_W, top: 360,
          opacity: 1 - recapOut, transform: `translateY(${-45 * recapOut}px)`,
        }}>
          <div style={{ ...TYPE.KICKER, fontSize: 19, color: C.maple, marginBottom: 18 }}>
            03 // FOUR CONTROL PLANES
          </div>
          <InkBleed text="三家协议逆向，" at={0} accent="逆向" stagger={1} charDur={10}
            style={{ ...TYPE.H1, fontSize: 64, color: C.ink, lineHeight: 1.25 }} />
          <InkBleed text="第四家走官方正门。" at={16} accent="官方正门" accentColor={C.trust} stagger={1} charDur={10}
            style={{ ...TYPE.H1, fontSize: 64, color: C.ink, lineHeight: 1.25, marginBottom: 42 }} />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {V5_VENDORS.map((item, i) => {
              const p = spring({ frame: f - 24 - i * 16, fps: 60, config: SPRING_POP, durationInFrames: 24 });
              return (
                <div key={item.v} style={{
                  transform: `translateX(${(1 - p) * 40}px) scale(${0.95 + 0.05 * p})`,
                  opacity: Math.min(1, p * 1.3),
                  background: C.card,
                  border: `1px solid ${item.official ? 'rgba(94,139,116,0.45)' : C.hairline}`,
                  borderLeft: `4px solid ${item.official ? C.trust : C.vendor[item.v]}`,
                  borderRadius: 3, padding: '20px 24px',
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  boxShadow: '0 10px 26px rgba(42,31,18,0.06)',
                }}>
                  <div>
                    <div style={{ fontFamily: FONT.mono, fontSize: 18, fontWeight: 700, color: item.official ? C.trust : C.ink }}>{item.name}</div>
                    <div style={{ fontFamily: FONT.mono, fontSize: 15, color: C.stone, marginTop: 4 }}>{item.proto}</div>
                  </div>
                  <span style={{
                    fontFamily: FONT.mono, fontSize: 13, fontWeight: 600, padding: '4px 12px', borderRadius: 2,
                    color: item.official ? C.trust : C.maple,
                    border: `1px solid ${item.official ? C.trust : 'rgba(196,92,28,0.4)'}`,
                    background: item.official ? 'rgba(94,139,116,0.1)' : 'rgba(196,92,28,0.07)',
                  }}>{item.official ? 'TRUST BOUNDARY ✓' : 'PROTOCOL ✓'}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 拍 2 & 拍 3：12 光带+彗星汇流 → 终版 Logo → 1 秒定格 */}
      {f >= 186 && (
        <>
          <svg width={1080} height={1920} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {converge < 1 && Array.from({ length: 12 }).map((_, i) => {
              const ang = (i / 12) * Math.PI * 2;
              const sx = SAFE_CX + Math.cos(ang) * 760;
              const sy = 920 + Math.sin(ang) * 760;
              const ex = SAFE_CX - 235 + 470 * (i / 11);
              const b = makeBezier(sx, sy, ex, 920);
              const isCel = i % 4 === 3;
              return (
                <g key={i}>
                  <Ribbon b={b} progress={converge} maxW={3} color={isCel ? 'celadon' : 'amber'} opacity={0.85 * (1 - converge * 0.78)} />
                  <Comet b={b} t={converge} size={4.5} tint={isCel ? 'celadon' : 'amber'} />
                </g>
              );
            })}
            <Ribbon b={underline} progress={interpolate(f - 216, [0, 24], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}
              maxW={f >= 240 ? breatheW : 4} />
          </svg>

          {f >= 214 && (
            <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 695, textAlign: 'center' }}>
              <TrackIn at={214} dur={34} from={0.25} to={0.06}
                style={{ fontFamily: FONT.serif, fontWeight: 700, fontSize: 158, lineHeight: 1.05, color: C.ink }}>
                Trigger
              </TrackIn>
            </div>
          )}

          {f >= 246 && (
            <div style={{ position: 'absolute', left: SAFE_L, width: SAFE_W, top: 975, textAlign: 'center' }}>
              <div style={{
                ...TYPE.KICKER, fontSize: 18, color: C.ash, marginBottom: 26,
                opacity: interpolate(f - 246, [0, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
              }}>DEVIN · CODEX · DEEPSEEK · ANTIGRAVITY</div>

              <div style={{
                fontFamily: FONT.mono, fontSize: 32, color: C.ink, fontWeight: 600,
                opacity: interpolate(f - 266, [0, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
              }}>github.com/Yfimar/Trigger</div>

              <div style={{
                fontFamily: FONT.mono, fontSize: 20, color: C.amber, letterSpacing: '0.2em', marginTop: 18,
                opacity: interpolate(f - 282, [0, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
              }}>开源 · MIT · v0.2.1</div>

              {f >= 302 && (
                <InkBleed text="Star 一个，就当给 agent 们随份子了。" at={302} stagger={1} charDur={12}
                  style={{ marginTop: 36, fontFamily: FONT.serif, fontSize: 28, color: C.stone }} />
              )}

              <div style={{
                fontFamily: FONT.sans, fontSize: 24, color: C.ash, marginTop: 34,
                opacity: interpolate(f - 332, [0, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
              }}>完整版见 B 站 / YouTube</div>
            </div>
          )}
        </>
      )}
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
