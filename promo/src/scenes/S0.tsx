import React from 'react';
import { interpolate, random, useCurrentFrame } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE } from '../tokens';
import { NightBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { NightTerminal } from '../components/ui';
import { InkBleed } from '../components/text';

// S0 · 冷开 · 孤岛（f0–480 局部帧）
export const S0: React.FC = () => {
  const f = useCurrentFrame();

  // ---- 摄像机：慢推 1.00→1.05（线性，f0-240），然后拉远 1.05→0.78（f240-420）
  const camScale = f < 240
    ? interpolate(f, [0, 240], [1.0, 1.05])
    : interpolate(f, [240, 420], [1.05, 0.78], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // ---- 窗口点亮：f30/f60/f90，24 帧 EASE_OUT
  const winIn = (at: number) => interpolate(f - at, [0, 24], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const flash = (at: number) => interpolate(f - at, [0, 6, 24], [1, 0.5, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // ---- 窗口漂移疏离（f420-480）
  const drift = interpolate(f, [420, 480], [0, 40], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // ---- 滚动行数：每 12 帧一行，相互错开
  const lines = (off: number) => Math.max(1, Math.floor((f - off) / 12) + 4);

  const wins = [
    { v: 'devin', x: 430 - drift, y: 330, w: 520, h: 320, z: -260, blur: 1.5, at: 30, linesOff: 0 },
    { v: 'codex', x: 960, y: 560, w: 620, h: 380, z: 0, blur: 0, at: 60, linesOff: 4 },
    { v: 'dsh', x: 1500 + drift, y: 300, w: 520, h: 320, z: -320, blur: 2, at: 90, linesOff: 8 },
  ];

  // ---- 断裂虚线粒子
  const particles = (seedPre: string, startF: number, x0: number, y0: number, x1: number, y1: number) => {
    const age = f - startF;
    if (age < 0 || age > 40) return null;
    const arr = [];
    for (let i = 0; i < 40; i++) {
      const t = i / 40;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      const vx = (random(`${seedPre}x${i}`) - 0.5) * 3;
      const vy = random(`${seedPre}y${i}`) * -1 + 0.5;
      const g = 0.15 * age * age * 0.5;
      arr.push(
        <circle key={i} cx={px + vx * age} cy={py + vy * age + g} r={1.6}
          fill="rgba(250,247,241,0.5)" opacity={interpolate(age, [0, 24, 40], [0.8, 0.5, 0], { extrapolateRight: 'clamp' })} />
      );
    }
    return arr;
  };

  // 虚线伸出进度：f300 起 36 帧到中点
  const dash1Prog = interpolate(f, [300, 336], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const dash1Shake = f > 336 && f < 348 ? Math.sin(f * 2.5) * 3 : 0;
  const dash1Gone = f >= 348;
  const dash2Prog = interpolate(f, [360, 378], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const dash2Gone = f >= 390;

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <NightBg grid={f >= 240} />
      <World scale={camScale}>
        {/* 三扇终端 */}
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
              {/* KICKER 小字 */}
              {p > 0.5 && (
                <div style={{
                  position: 'absolute', left: w.x, top: w.y + w.h / 2 + 26, transform: 'translateX(-50%)',
                  ...TYPE.KICKER, color: C.nightDim, opacity: p, fontSize: 16,
                }}>{w.v === 'dsh' ? 'DeepSeek' : w.v}</div>
              )}
            </React.Fragment>
          );
        })}

        {/* 断裂的虚线 + 粒子 */}
        <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
          {!dash1Gone && dash1Prog > 0 && (
            <line x1={690} y1={330} x2={690 + (790 - 690) * dash1Prog} y2={330 + (440 - 330) * dash1Prog + dash1Shake}
              stroke="rgba(250,247,241,0.3)" strokeWidth={1.5} strokeDasharray="5 7" />
          )}
          {particles('p1', 348, 740, 385, 740, 385)}
          {!dash2Gone && dash2Prog > 0 && (
            <line x1={1270} y1={480} x2={1270 + (1380 - 1270) * dash2Prog} y2={480 + (380 - 480) * dash2Prog}
              stroke="rgba(250,247,241,0.3)" strokeWidth={1.5} strokeDasharray="5 7" />
          )}
          {particles('p2', 390, 1325, 430, 1325, 430)}
        </svg>

        {/* H1 文案 */}
        {f >= 120 && f < 240 && (
          <InkBleed text="它们每一个都很强。" at={120}
            style={{ position: 'absolute', left: 0, right: 0, top: 850, textAlign: 'center', ...TYPE.H1, color: C.nightText }} />
        )}
        {f >= 330 && (
          <div style={{ opacity: interpolate(f, [460, 470], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>
            <InkBleed text="但它们是孤岛。" at={330} accent="孤岛"
              style={{ position: 'absolute', left: 0, right: 0, top: 850, textAlign: 'center', ...TYPE.H1, color: C.nightText }} />
          </div>
        )}
      </World>
    </div>
  );
};
