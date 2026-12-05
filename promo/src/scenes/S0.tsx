import React from 'react';
import { interpolate, random, useCurrentFrame } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, TYPE } from '../tokens';
import { NightBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { NightTerminal } from '../components/ui';
import { InkBleed } from '../components/text';

// S0 · 冷开 · 孤岛（v2.1 · DEVIN 提前至 f12 点亮 + 2.4px 虚线 + 枫红断点火花，f0–480 局部帧）
export const S0: React.FC = () => {
  const f = useCurrentFrame();

  // ---- 摄像机：慢推 1.00→1.05（线性，f0-240），然后拉远 1.05→0.78（f240-420）
  const camScale = f < 240
    ? interpolate(f, [0, 240], [1.0, 1.05])
    : interpolate(f, [240, 420], [1.05, 0.78], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // ---- 四扇窗口依次点亮：f12 / f42 / f72 / f102（消除首 0.5s 纯黑死帧），24 帧 EASE_OUT
  const winIn = (at: number) => interpolate(f - at, [0, 24], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const flash = (at: number) => interpolate(f - at, [0, 6, 24], [1, 0.5, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // ---- 窗口四向漂移疏离（f420-480）
  const drift = interpolate(f, [420, 480], [0, 42], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // ---- 滚动行数：每 12 帧一行，相互错开
  const lines = (off: number) => Math.max(1, Math.floor((f - off) / 12) + 4);

  const wins = [
    { v: 'devin',       label: 'devin',       x: 400 - drift,        y: 315 - drift * 0.35, w: 500, h: 300, z: -260, blur: 1.5, at: 12,  linesOff: 0 },
    { v: 'codex',       label: 'codex',       x: 900 - drift * 0.2,  y: 550 + drift * 0.25, w: 590, h: 350, z: 0,    blur: 0,   at: 42,  linesOff: 4 },
    { v: 'dsh',         label: 'DeepSeek',    x: 1480 + drift,       y: 285 - drift * 0.35, w: 500, h: 300, z: -320, blur: 2,   at: 72,  linesOff: 8 },
    { v: 'antigravity', label: 'antigravity', x: 1545 + drift * 0.8, y: 730 + drift * 0.45, w: 480, h: 285, z: -160, blur: 1,   at: 102, linesOff: 12 },
  ];

  // ---- 断裂虚线粒子 + 断点枫红火花（沿整条线段分布，断点瞬时爆发）
  const shatterFx = (seedPre: string, startF: number, x0: number, y0: number, x1: number, y1: number) => {
    const age = f - startF;
    if (age < 0 || age > 40) return null;
    const arr: React.ReactNode[] = [];
    // 断点瞬时枫红火花（前 14 帧）
    if (age < 14) {
      const spOp = interpolate(age, [0, 3, 14], [0.95, 1, 0], { extrapolateRight: 'clamp' });
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      arr.push(
        <circle key="glow" cx={mx} cy={my} r={4 + age * 2.2} fill="none" stroke={C.maple} strokeWidth={2} opacity={spOp * 0.85} />
      );
      for (let s = 0; s < 8; s++) {
        const ang = (s / 8) * Math.PI * 2 + random(`${seedPre}ang${s}`) * 0.4;
        const r1 = 4 + age * 2.8;
        const r2 = r1 + 10;
        arr.push(
          <line key={`sp${s}`}
            x1={mx + Math.cos(ang) * r1} y1={my + Math.sin(ang) * r1}
            x2={mx + Math.cos(ang) * r2} y2={my + Math.sin(ang) * r2}
            stroke={s % 2 === 0 ? C.maple : C.amber} strokeWidth={2} strokeLinecap="round" opacity={spOp} />
        );
      }
    }
    for (let i = 0; i < 40; i++) {
      const t = i / 40;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      const vx = (random(`${seedPre}x${i}`) - 0.5) * 3.6;
      const vy = random(`${seedPre}y${i}`) * -1.6 + 0.4;
      const g = 0.15 * age * age * 0.5;
      arr.push(
        <circle key={i} cx={px + vx * age} cy={py + vy * age + g} r={1.9}
          fill={i % 6 === 0 ? C.maple : 'rgba(250,247,241,0.62)'}
          opacity={interpolate(age, [0, 24, 40], [0.9, 0.48, 0], { extrapolateRight: 'clamp' })} />
      );
    }
    return arr;
  };

  // ---- 三次尝试连接（一次比一次快，2.4px 粗虚线 + 断裂火花）：
  const d1Prog = interpolate(f, [300, 336], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const d1Shake = f > 336 && f < 348 ? Math.sin(f * 2.5) * 3.8 : 0;
  const d1Gone = f >= 348;

  const d2Prog = interpolate(f, [360, 378], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const d2Shake = f > 378 && f < 388 ? Math.sin(f * 3.2) * 3.8 : 0;
  const d2Gone = f >= 388;

  const d3Prog = interpolate(f, [390, 400], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const d3Shake = f > 400 && f < 406 ? Math.sin(f * 4.0) * 3.8 : 0;
  const d3Gone = f >= 406;

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <NightBg grid={f >= 240} />
      <World scale={camScale}>
        {/* 四扇暗场玻璃终端 */}
        {wins.map(w => {
          const p = winIn(w.at);
          return (
            <React.Fragment key={w.v}>
              <div style={{ opacity: p }}>
                <NightTerminal
                  x={w.x} y={w.y} w={w.w} h={w.h} vendor={w.v}
                  lines={lines(w.linesOff)}
                  blur={(1 - p) * 8 + w.blur} z={w.z}
                  scale={0.96 + 0.04 * p}
                  flash={flash(w.at)}
                />
              </div>
              {p > 0.45 && (
                <div style={{
                  position: 'absolute', left: w.x, top: w.y + w.h / 2 + 22, transform: 'translateX(-50%)',
                  ...TYPE.KICKER, color: C.nightDim, opacity: p, fontSize: 15,
                }}>{w.label}</div>
              )}
            </React.Fragment>
          );
        })}

        {/* 三条先后尝试连接并碎裂的 2.4px 虚线 + 断点枫红火花 */}
        <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          {!d1Gone && d1Prog > 0 && (
            <line x1={650} y1={340} x2={650 + (770 - 650) * d1Prog} y2={340 + (450 - 340) * d1Prog + d1Shake}
              stroke="rgba(250,247,241,0.48)" strokeWidth={2.4} strokeDasharray="6 7" />
          )}
          {shatterFx('p1', 348, 650, 340, 770, 450)}

          {!d2Gone && d2Prog > 0 && (
            <line x1={1195} y1={450} x2={1195 + (1335 - 1195) * d2Prog} y2={450 + (350 - 450) * d2Prog + d2Shake}
              stroke="rgba(250,247,241,0.48)" strokeWidth={2.4} strokeDasharray="6 7" />
          )}
          {shatterFx('p2', 388, 1195, 450, 1335, 350)}

          {!d3Gone && d3Prog > 0 && (
            <line x1={1305} y1={680} x2={1305 + (1195 - 1305) * d3Prog} y2={680 + (620 - 680) * d3Prog + d3Shake}
              stroke="rgba(250,247,241,0.48)" strokeWidth={2.4} strokeDasharray="6 7" />
          )}
          {shatterFx('p3', 406, 1305, 680, 1195, 620)}
        </svg>

        {/* H1 文案 */}
        {f >= 132 && f < 240 && (
          <InkBleed text="它们每一个都很强。" at={132}
            style={{ position: 'absolute', left: 0, right: 0, top: 830, textAlign: 'center', ...TYPE.H1, fontSize: 72, color: C.nightText }} />
        )}
        {f >= 330 && (
          <div style={{ opacity: interpolate(f, [460, 470], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>
            <InkBleed text="但它们是孤岛。" at={330} accent="孤岛"
              style={{ position: 'absolute', left: 0, right: 0, top: 830, textAlign: 'center', ...TYPE.H1, fontSize: 72, color: C.nightText }} />
          </div>
        )}
      </World>
    </div>
  );
};
