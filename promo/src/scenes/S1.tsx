import React from 'react';
import { interpolate, random, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, FONT, TYPE, SPRING_POP } from '../tokens';
import { NightBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { NightTerminal, Keycap, StickyNote } from '../components/ui';
import { InkBleed, SlashWipe } from '../components/text';

// S1 · 痛点 · 复制粘贴地狱（v2 · S1-3 四厂商全齐 + 严格 C/V 交替，绝对 f480–1320 → 局部 0–840）
const A = (abs: number) => abs - 480;

const ghostPos = (t: number, x0: number, y0: number, x1: number, y1: number, arc = 200) => {
  const x = x0 + (x1 - x0) * t;
  const y = y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * arc;
  return [x, y];
};

// 脏灰色拖尾：抖动手绘线
const Scribble: React.FC<{ x0: number; y0: number; x1: number; y1: number; seed: string; arc?: number; opacity?: number }> = ({
  x0, y0, x1, y1, seed, arc = 140, opacity = 1,
}) => {
  const pts: string[] = [];
  const N = 16;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const jx = (random(`${seed}jx${i}`) - 0.5) * 10;
    const jy = (random(`${seed}jy${i}`) - 0.5) * 10;
    pts.push(`${x0 + (x1 - x0) * t + jx},${y0 + (y1 - y0) * t + jy - Math.sin(Math.PI * t) * arc}`);
  }
  return <polyline points={pts.join(' ')} fill="none" stroke="rgba(250,247,241,0.22)" strokeWidth={1.6} opacity={opacity} />;
};

type PressEv = { at: number; kind: 'C' | 'V'; from: number; to: number; flyDur: number };

// 构建完整的 C/V 交替按键表
function buildPresses(): PressEv[] {
  const evs: PressEv[] = [
    // S1-1：两次完整往返（慢 → 快一倍）
    { at: A(510), kind: 'C', from: 0, to: 1, flyDur: 36 },
    { at: A(570), kind: 'V', from: 0, to: 1, flyDur: 0 },
    { at: A(615), kind: 'C', from: 1, to: 0, flyDur: 24 },
    { at: A(650), kind: 'V', from: 1, to: 0, flyDur: 0 },
  ];
  let idx = 0;
  // S1-2：f720..840 每拍一次；f840..960 每半拍一次
  for (let t = A(720); t < A(840); t += 30) {
    const kind = idx % 2 === 0 ? 'C' : 'V';
    const pair = Math.floor(idx / 2) % 2;
    evs.push({ at: t, kind, from: pair, to: 1 - pair, flyDur: 26 });
    idx++;
  }
  for (let t = A(840); t < A(960); t += 15) {
    const kind = idx % 2 === 0 ? 'C' : 'V';
    const pair = Math.floor(idx / 2) % 2;
    evs.push({ at: t, kind, from: pair, to: 1 - pair, flyDur: 14 });
    idx++;
  }
  // S1-3：f960..1185 16 分音符（7/8 交替），在 4 扇窗口间随机乱飞
  const quadPairs: [number, number][] = [
    [0, 1], [1, 3], [3, 2], [2, 0], [0, 3], [1, 2], [2, 1], [3, 0],
  ];
  let t = A(960);
  let qi = 0;
  while (t < A(1185)) {
    const kind = qi % 2 === 0 ? 'C' : 'V';
    const [from, to] = quadPairs[Math.floor(qi / 2) % quadPairs.length];
    evs.push({ at: t, kind, from, to, flyDur: 10 });
    t += qi % 2 === 0 ? 7 : 8;
    qi++;
  }
  return evs;
}

const PRESSES = buildPresses();

// 7 张便利贴（避开顶部 H2、四扇窗口标题栏与右侧计数器）
const NOTES = [
  { x: 195,  y: 220, text: 'B 在等 A',         r: -5, at: 965 },
  { x: 1455, y: 225, text: 'C 还没回',         r: 4,  at: 995 },
  { x: 215,  y: 745, text: '这版是第几轮来着？', r: -3, at: 1030 },
  { x: 1455, y: 815, text: '谁在等谁？？',     r: 6,  at: 1065 },
  { x: 870,  y: 215, text: '稿子又混了',       r: -5, at: 1100 },
  { x: 875,  y: 865, text: '先发给谁来着',     r: 3,  at: 1135 },
  { x: 520,  y: 890, text: '第 5 版？？',       r: -4, at: 1165 },
];

export const S1: React.FC = () => {
  const f = useCurrentFrame();
  const freeze = f >= A(1200);
  const four = f >= A(960);

  // 窗口布局：ph1/2 两扇；ph3 四厂商全齐（2×2，左移留出右侧计数器区）
  const winDefs = four
    ? [
        { v: 'codex',       x: 520,  y: 385, w: 490, h: 285 },
        { v: 'devin',       x: 1220, y: 385, w: 490, h: 285 },
        { v: 'dsh',         x: 520,  y: 705, w: 490, h: 285 },
        { v: 'antigravity', x: 1220, y: 705, w: 490, h: 285 },
      ]
    : [
        { v: 'codex', x: 560,  y: 500, w: 540, h: 330 },
        { v: 'devin', x: 1360, y: 500, w: 540, h: 330 },
      ];

  const past = PRESSES.filter(p => f >= p.at && p.at < A(1200));
  const last = past[past.length - 1];
  const sinceLast = last ? f - last.at : 999;

  // 当前按下状态（C 或 V）
  const cPressed = !freeze && last?.kind === 'C' && sinceLast < 9;
  const vPressed = !freeze && last?.kind === 'V' && sinceLast < 9;

  // 正在飞行的幽灵块（最近一次 C 触发飞行）
  const pastC = past.filter(p => p.kind === 'C');
  const lastC = pastC[pastC.length - 1];
  const ghostAge = lastC ? f - (lastC.at + (f < A(720) ? 18 : 2)) : -1;
  const ghostT = lastC && !freeze && ghostAge >= 0 && ghostAge <= lastC.flyDur ? ghostAge / lastC.flyDur : -1;
  const fromW = lastC ? winDefs[lastC.from % winDefs.length] : winDefs[0];
  const toW = lastC ? winDefs[lastC.to % winDefs.length] : winDefs[1];
  const [gx, gy] = ghostT >= 0 ? ghostPos(ghostT, fromW.x, fromW.y, toW.x, toW.y, four ? 120 : 210) : [-500, -500];

  // 落地窗口抖动（最近一次 V）
  const pastV = past.filter(p => p.kind === 'V');
  const lastV = pastV[pastV.length - 1];
  const vAge = lastV ? f - lastV.at : 999;

  // 累积脏拖尾：S1-2 之后每趟留一条，S1-3 四窗交叉乱麻
  const trails = pastC.filter(p => p.at >= A(720) && f >= p.at + p.flyDur).slice(-22);

  // 计数器
  const showCounter = f >= A(720);
  const counterVal = f >= A(930) ? 'N' : String(Math.max(1, pastC.length - 1));
  const sup2 = f >= A(1080);
  const supSpring = spring({ frame: f - A(1080), fps: 60, config: SPRING_POP, durationInFrames: 24 });
  const supDrop = (1 - supSpring) * -80;

  // 冻结去饱和 & 震动 & 碎裂
  const freezeSat = interpolate(f, [A(1200), A(1210)], [1, 0.1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const shake = sup2 && f >= A(1080) && f < A(1092) ? Math.sin(f * 3) * 2.5 * (1 - (f - A(1080)) / 12) : 0;
  const shatter = f >= A(1290);

  const h2text = f < A(720)
    ? '想让 codex 写的东西交给 devin 审？'
    : f < A(960)
      ? '想让两个 agent 互相挑刺、迭代收敛？'
      : '想三条线并行，最后汇总？';

  // S1-1 大字「复制。」「粘贴。」
  const showPh1Word = f < A(720) && last && sinceLast < 46;
  const ph1Left = last ? (last.kind === 'C' ? last.from === 0 : last.to === 0) : true;

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <NightBg grid={false} />
      <World breathe={!freeze}>
        <div style={{
          position: 'absolute', inset: 0,
          filter: freeze
            ? `saturate(${freezeSat}) contrast(0.8)`
            : `saturate(${interpolate(f, [A(1140), A(1200)], [1, 1.35], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })})`,
          transform: `translateY(${shake}px)`,
        }}>
          {/* KICKER */}
          <div style={{ position: 'absolute', left: 160, top: 96, ...TYPE.KICKER, color: C.amber, display: 'flex', alignItems: 'center', gap: 10 }}>
            01 <span style={{ width: 1, height: 12, background: 'rgba(250,247,241,0.3)' }} /> 痛点
          </div>

          {/* 脏拖尾乱麻 */}
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, opacity: shatter ? 0 : 1 }}>
            {trails.map((ev, i) => {
              const a = winDefs[ev.from % winDefs.length];
              const b = winDefs[ev.to % winDefs.length];
              const arcDir = (i % 2 === 0 ? 1 : -1) * (four ? 70 + (i % 3) * 35 : 160);
              return <Scribble key={ev.at} seed={`sc${ev.at}`} x0={a.x} y0={a.y} x1={b.x} y1={b.y} arc={arcDir} />;
            })}
          </svg>

          {/* Voronoi 风格碎片炸开 */}
          {shatter && (
            <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
              {Array.from({ length: 60 }).map((_, i) => {
                const age = f - A(1290);
                const bx = 380 + random(`shx${i}`) * 1160;
                const by = 240 + random(`shy${i}`) * 580;
                const vx = (random(`svx${i}`) - 0.5) * 16;
                const vy = (random(`svy${i}`) - 0.5) * 16;
                const sz = 4 + random(`ssz${i}`) * 8;
                const cx = bx + vx * age;
                const cy = by + vy * age + 0.12 * age * age;
                return (
                  <polygon key={i}
                    points={`0,${-sz} ${sz * 0.8},${sz * 0.4} ${-sz * 0.7},${sz * 0.7}`}
                    fill="rgba(250,247,241,0.42)"
                    opacity={interpolate(age, [0, 30], [0.78, 0], { extrapolateRight: 'clamp' })}
                    transform={`translate(${cx},${cy}) rotate(${age * (3 + (i % 5))})`} />
                );
              })}
            </svg>
          )}

          {/* 窗口（含 Ctrl+C 选中高亮 + Ctrl+V 落地震动） */}
          {winDefs.map((w, i) => {
            const isSel = !freeze && lastC && lastC.from % winDefs.length === i && f - lastC.at >= 0 && f - lastC.at < 26;
            const isTargetShake = !freeze && lastV && lastV.to % winDefs.length === i && vAge >= 0 && vAge < 12;
            const sx = isTargetShake ? Math.sin(vAge * 2.4) * 3.5 * (1 - vAge / 12) : 0;
            return (
              <NightTerminal key={`${four ? 'q' : 'd'}${i}`} x={w.x} y={w.y} w={w.w} h={w.h} vendor={w.v}
                lines={Math.floor(f / 12) + 6 + i * 3}
                selectedLine={isSel ? 3 : -1}
                shakeX={sx}
              />
            );
          })}

          {/* 飞行幽灵块 */}
          {ghostT >= 0 && !freeze && (
            <div style={{
              position: 'absolute', left: gx - 92, top: gy - 30, width: 184, height: 60,
              background: 'rgba(224,142,44,0.2)', border: `1px solid ${C.maple}`,
              borderRadius: 2, opacity: 0.72, padding: 8,
              boxShadow: '0 8px 24px rgba(224,142,44,0.18)',
            }}>
              <div style={{ height: 7, width: '85%', background: 'rgba(250,247,241,0.3)', borderRadius: 2, marginBottom: 6 }} />
              <div style={{ height: 7, width: '60%', background: 'rgba(250,247,241,0.2)', borderRadius: 2 }} />
            </div>
          )}

          {/* 3D 键帽（S1-1 / S1-2） */}
          {!four && f < A(1200) && (
            <>
              <Keycap x={710} y={855} label="Ctrl" wide pressed={cPressed} />
              <Keycap x={890} y={855} label="C" pressed={cPressed} />
              <Keycap x={1090} y={855} label="Ctrl" wide pressed={vPressed} />
              <Keycap x={1260} y={855} label="V" pressed={vPressed} />
            </>
          )}

          {/* 计数器 ×N / ×N² */}
          {showCounter && (
            <div style={{
              position: 'absolute', right: 86, top: 455,
              fontFamily: FONT.mono, fontWeight: 600, fontSize: 112, color: C.ivory,
              fontVariantNumeric: 'tabular-nums', display: 'flex', alignItems: 'baseline', gap: 10,
            }}>
              <span style={{ fontSize: 64, color: C.nightDim }}>×</span>{counterVal}
              {sup2 && (
                <span style={{
                  position: 'absolute', top: supDrop - 14, right: -36, fontSize: 58, color: C.maple,
                }}>²</span>
              )}
            </div>
          )}

          {/* 便利贴 */}
          {four && NOTES.map((n, i) => {
            const sp = spring({ frame: f - A(n.at), fps: 60, config: SPRING_POP, durationInFrames: 20 });
            if (f < A(n.at)) return null;
            return <StickyNote key={i} x={n.x} y={n.y} text={n.text} rotate={n.r} scale={0.55 + 0.45 * sp} opacity={shatter ? 0 : Math.min(1, sp * 1.3)} />;
          })}

          {/* 顶部 H2 */}
          <div style={{ position: 'absolute', left: 0, right: 0, top: 112, textAlign: 'center' }}>
            <SlashWipe key={h2text} at={0} style={{ display: 'inline-block' }}>
              <span style={{ ...TYPE.H2, color: C.nightDim }}>{h2text}</span>
            </SlashWipe>
          </div>

          {/* H0 复制 / 粘贴 */}
          {showPh1Word && last && (
            <div style={{
              position: 'absolute', top: 210, ...(ph1Left ? { left: 260 } : { right: 260 }),
              ...TYPE.H0, fontSize: 112, color: last.kind === 'C' ? C.nightText : C.amber,
              opacity: interpolate(sinceLast, [0, 5, 34, 46], [0, 1, 1, 0], { extrapolateRight: 'clamp' }),
              transform: `scale(${interpolate(sinceLast, [0, 8], [1.14, 1], { easing: EASE_OUT, extrapolateRight: 'clamp' })})`,
            }}>{last.kind === 'C' ? '复制。' : '粘贴。'}</div>
          )}
        </div>
      </World>

      {/* 冻结压暗托底 + 字幕（避免杂乱背景透字） */}
      {freeze && !shatter && (
        <>
          <div style={{
            position: 'absolute', inset: 0,
            background: 'rgba(14,12,11,0.68)',
            opacity: interpolate(f, [A(1200), A(1210)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
          }} />
          <InkBleed text="还要自己记着，谁在等谁。" at={A(1206)} accent="谁在等谁"
            style={{ position: 'absolute', left: 0, right: 0, top: 470, textAlign: 'center', ...TYPE.H1, color: C.nightText }} />
        </>
      )}
    </div>
  );
};
