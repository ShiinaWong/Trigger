import React from 'react';
import { interpolate, random, useCurrentFrame } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE } from '../tokens';
import { NightBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { NightTerminal, Keycap, StickyNote } from '../components/ui';
import { InkBleed, SlashWipe } from '../components/text';

// S1 · 痛点 · 复制粘贴地狱（绝对 f480–1320 → 局部 0–840）
const A = (abs: number) => abs - 480;

// 幽灵块飞行位置（抛物线）
const ghostPos = (t: number, x0: number, y0: number, x1: number, y1: number, arc = 220) => {
  const x = x0 + (x1 - x0) * t;
  const y = y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * arc;
  return [x, y];
};

// 脏灰色拖尾：抖动手绘线
const Scribble: React.FC<{ x0: number; y0: number; x1: number; y1: number; seed: string; opacity?: number }> = ({ x0, y0, x1, y1, seed, opacity = 1 }) => {
  const pts: string[] = [];
  const N = 14;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const jx = (random(`${seed}jx${i}`) - 0.5) * 8;
    const jy = (random(`${seed}jy${i}`) - 0.5) * 8;
    pts.push(`${x0 + (x1 - x0) * t + jx},${y0 + (y1 - y0) * t + jy - Math.sin(Math.PI * t) * 180}`);
  }
  return <polyline points={pts.join(' ')} fill="none" stroke={C.scribble} strokeWidth={1} opacity={opacity} />;
};

const NOTES = [
  { x: 420, y: 240, text: 'B 在等 A', r: -5, at: 480 },
  { x: 1500, y: 210, text: 'C 还没回', r: 4, at: 510 },
  { x: 260, y: 700, text: '这版是第几轮来着？', r: -3, at: 555 },
  { x: 1620, y: 760, text: '谁在等谁？？', r: 6, at: 592 },
  { x: 880, y: 180, text: '稿子又混了', r: -6, at: 630 },
  { x: 1180, y: 830, text: '先发给谁来着', r: 3, at: 668 },
  { x: 620, y: 860, text: '第 5 版？？', r: -4, at: 700 },
];

export const S1: React.FC = () => {
  const f = useCurrentFrame();
  const freeze = f >= A(1200);

  // ---------- 阶段 ----------
  // ph1: 单次复制粘贴 f480-720（局部 0-240）
  // ph2: ×N f720-960（局部 240-480）
  // ph3: ×N² f960-1200（局部 480-720）
  // ph4: 冻结 f1200-1320（局部 720-840）

  // 按键时间序列
  const pressTimes: number[] = [];
  for (let t = A(510); t < A(720); t += 90) pressTimes.push(t);      // ph1 稀疏
  for (let t = A(720); t < A(840); t += 30) pressTimes.push(t);      // ph2 每拍
  for (let t = A(840); t < A(960); t += 15) pressTimes.push(t);      // ph2 半拍
  for (let t = A(960); t < A(1170); t += 8) pressTimes.push(t);      // ph3 16 分音符
  const lastPress = pressTimes.filter(t => f >= t).pop() ?? -999;
  const sincePress = f - lastPress;
  const pressCount = pressTimes.filter(t => f >= t).length;
  const cPressed = sincePress < 10 && lastPress % 2 === 0;
  const vPressed = sincePress < 10 && lastPress % 2 === 1;

  // 窗口布局：ph1/2 两扇，ph3 四扇菱形
  const four = f >= A(960);
  const winDefs = four
    ? [
        { v: 'codex', x: 560, y: 380 }, { v: 'devin', x: 1360, y: 380 },
        { v: 'dsh', x: 560, y: 720 }, { v: 'codex', x: 1360, y: 720 },
      ]
    : [{ v: 'codex', x: 560, y: 540 }, { v: 'devin', x: 1360, y: 540 }];

  // 幽灵块：最近一次按键后 40 帧内飞行
  const ghostT = sincePress >= 0 && sincePress < 40 ? sincePress / 40 : -1;
  const flyFromLeft = pressCount % 2 === 1;
  const [gx0, gy0, gx1, gy1] = flyFromLeft
    ? [560, four ? 380 : 540, 1360, four ? 380 : 540]
    : [1360, four ? 720 : 540, 560, four ? 720 : 540];
  const [gx, gy] = ghostT >= 0 ? ghostPos(ghostT, gx0, gy0, gx1, gy1) : [-100, -100];

  // 拖尾累积：每次按键留一条
  const trails = pressTimes.filter(t => f >= t + 40 && t < A(1200)).slice(-14);

  // 计数器
  const counter = f >= A(930) ? 'N' : String(Math.max(1, Math.floor(pressCount / 2) + 1));
  const showCounter = f >= A(720);
  const sup2 = f >= A(1080); // N² 上标
  const supDrop = interpolate(f - A(1080), [0, 14], [-80, 0], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // 冻结去饱和 & 震动
  const freezeSat = interpolate(f, [A(1200), A(1210)], [1, 0.1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const shake = sup2 && f < A(1080) + 12 && f >= A(1080) ? Math.sin(f * 3) * 2 * (1 - (f - A(1080)) / 12) : 0;
  // 碎裂粒子
  const shatter = f >= A(1290);

  // 顶部 H2 文案
  const h2text = f < A(720) ? '想让 codex 写的东西交给 devin 审？' : f < A(960) ? '想让两个 agent 互相挑刺、迭代收敛？' : '想三条线并行，最后汇总？';

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <NightBg grid={false} />
      <World breathe={!freeze}>
        <div style={{
          position: 'absolute', inset: 0,
          filter: freeze ? `saturate(${freezeSat}) contrast(0.8)` : `saturate(${interpolate(f, [A(1140), A(1200)], [1, 1.35], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })})`,
          transform: `translateY(${shake}px)`,
        }}>
          {/* KICKER */}
          <div style={{ position: 'absolute', left: 160, top: 100, ...TYPE.KICKER, color: C.amber, display: 'flex', alignItems: 'center', gap: 10 }}>
            01 <span style={{ width: 1, height: 12, background: 'rgba(250,247,241,0.3)' }} /> 痛点
          </div>

          {/* 拖尾 */}
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, opacity: shatter ? 0 : 1 }}>
            {trails.map((t, i) => {
              const fl = (pressTimes.indexOf(t)) % 2 === 0;
              return <Scribble key={i} seed={`sc${t}`} x0={fl ? 560 : 1360} y0={540} x1={fl ? 1360 : 560} y1={540} />;
            })}
          </svg>
          {/* 碎裂粒子 */}
          {shatter && (
            <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
              {Array.from({ length: 60 }).map((_, i) => {
                const age = f - A(1290);
                const bx = 460 + random(`shx${i}`) * 1000;
                const by = 300 + random(`shy${i}`) * 480;
                const vx = (random(`svx${i}`) - 0.5) * 14;
                const vy = (random(`svy${i}`) - 0.5) * 14;
                return (
                  <rect key={i} x={bx + vx * age} y={by + vy * age + 0.1 * age * age} width={5} height={5}
                    fill="rgba(250,247,241,0.4)"
                    opacity={interpolate(age, [0, 30], [0.7, 0], { extrapolateRight: 'clamp' })}
                    transform={`rotate(${age * 4} ${bx + vx * age} ${by + vy * age})`} />
                );
              })}
            </svg>
          )}

          {/* 窗口 */}
          {winDefs.map((w, i) => (
            <NightTerminal key={i} x={w.x} y={w.y} w={520} h={320} vendor={w.v} lines={Math.floor(f / 12) + 6 + i * 3} />
          ))}

          {/* 幽灵块 */}
          {ghostT >= 0 && !freeze && (
            <div style={{
              position: 'absolute', left: gx - 90, top: gy - 30, width: 180, height: 60,
              background: 'rgba(224,142,44,0.18)', border: `1px solid ${C.maple}`,
              borderRadius: 2, opacity: 0.6, padding: 8,
              fontFamily: FONT.mono, fontSize: 11, color: 'rgba(250,247,241,0.7)',
            }}>
              <div style={{ height: 7, width: '85%', background: 'rgba(250,247,241,0.25)', borderRadius: 2, marginBottom: 6 }} />
              <div style={{ height: 7, width: '60%', background: 'rgba(250,247,241,0.18)', borderRadius: 2 }} />
            </div>
          )}

          {/* 键帽 */}
          {!four && f < A(1200) && (
            <>
              <Keycap x={720} y={940} label="Ctrl" wide pressed={cPressed} />
              <Keycap x={900} y={940} label="C" pressed={cPressed} />
              <Keycap x={1100} y={940} label="Ctrl" wide pressed={vPressed} />
              <Keycap x={1270} y={940} label="V" pressed={vPressed} />
            </>
          )}

          {/* 计数器 */}
          {showCounter && (
            <div style={{
              position: 'absolute', right: 100, top: 460,
              fontFamily: FONT.mono, fontWeight: 600, fontSize: 110, color: C.ivory,
              fontVariantNumeric: 'tabular-nums', display: 'flex', alignItems: 'baseline', gap: 12,
            }}>
              <span style={{ fontSize: 64, color: C.nightDim }}>×</span>{counter}
              {sup2 && (
                <span style={{
                  position: 'absolute', top: supDrop - 10, right: -34, fontSize: 56, color: C.maple,
                }}>²</span>
              )}
            </div>
          )}

          {/* 便利贴 */}
          {four && NOTES.map((n, i) => {
            const p = interpolate(f - A(n.at), [0, 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
            if (p <= 0) return null;
            return <StickyNote key={i} x={n.x} y={n.y} text={n.text} rotate={n.r} scale={0.6 + 0.4 * p} opacity={shatter ? 0 : p} />;
          })}

          {/* 顶部 H2 */}
          <div style={{ position: 'absolute', left: 0, right: 0, top: 120, textAlign: 'center' }}>
            <SlashWipe key={h2text} at={0} style={{ display: 'inline-block' }}>
              <span style={{ ...TYPE.H2, color: C.nightDim }}>{h2text}</span>
            </SlashWipe>
          </div>

          {/* H0 复制/粘贴 */}
          {sincePress < 55 && lastPress >= A(510) && f < A(720) && (
            <div style={{
              position: 'absolute', top: 300, ...(lastPress % 2 === 0 ? { left: 240 } : { right: 240 }),
              ...TYPE.H0, color: C.nightText,
              opacity: interpolate(sincePress, [0, 6, 45, 55], [0, 1, 1, 0], { extrapolateRight: 'clamp' }),
              transform: `scale(${interpolate(sincePress, [0, 8], [1.15, 1], { easing: EASE_OUT, extrapolateRight: 'clamp' })})`,
            }}>{lastPress % 2 === 0 ? '复制。' : '粘贴。'}</div>
          )}
        </div>
      </World>

      {/* 冻结字幕 */}
      {freeze && !shatter && (
        <InkBleed text="还要自己记着，谁在等谁。" at={A(1206)} accent="谁在等谁"
          style={{ position: 'absolute', left: 0, right: 0, top: 480, textAlign: 'center', ...TYPE.H1, color: C.nightText }} />
      )}
    </div>
  );
};
