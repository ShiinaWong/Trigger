import React, { useId } from 'react';
import { useCurrentFrame } from 'remotion';
import { C } from '../tokens';

export const bez = (p0: number[], p1: number[], p2: number[], p3: number[], t: number): number[] => {
  const u = 1 - t;
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ];
};

export type BezierPts = { p0: number[]; p1: number[]; p2: number[]; p3: number[] };

// 默认控制点（沿用 TaperedEdge）：水平拉出 dx；loopArc 从顶部绕大弧
export function makeBezier(x0: number, y0: number, x1: number, y1: number, loopArc = false): BezierPts {
  if (loopArc) return { p0: [x0, y0], p1: [x0, y0 - 320], p2: [x1, y1 - 320], p3: [x1, y1] };
  const dx = Math.max(Math.abs(x1 - x0) * 0.5, 40);
  return { p0: [x0, y0], p1: [x0 + dx, y0], p2: [x1 - dx, y1], p3: [x1, y1] };
}

export function ribbonPolygon(b: BezierPts, progress: number, maxW = 2.8, N = 48, t0 = 0): string {
  const left: number[][] = [], right: number[][] = [];
  const end = Math.max(progress, 0.0001);
  for (let i = 0; i <= N; i++) {
    const t = t0 + (i / N) * (end - t0);
    const c = bez(b.p0, b.p1, b.p2, b.p3, t);
    const a = bez(b.p0, b.p1, b.p2, b.p3, Math.min(t + 0.01, 1));
    const bb = bez(b.p0, b.p1, b.p2, b.p3, Math.max(t - 0.01, 0));
    const len = Math.hypot(a[0] - bb[0], a[1] - bb[1]) || 1;
    const nx = -(a[1] - bb[1]) / len, ny = (a[0] - bb[0]) / len;
    const head = Math.min(1, (end - t) / 0.08);
    const tail = t0 > 0 ? Math.min(1, (t - t0) / 0.08) : 1;
    const w = maxW * Math.pow(Math.sin(Math.PI * t), 0.85) * (progress < 1 ? head : 1) * tail;
    left.push([c[0] + nx * w, c[1] + ny * w]);
    right.push([c[0] - nx * w, c[1] - ny * w]);
  }
  return [...left, ...right.reverse()].map(p => p.join(',')).join(' ');
}

export function spinePath(b: BezierPts, t0 = 0, t1 = 1): string {
  const pts: string[] = [];
  for (let i = 0; i <= 48; i++) {
    const t = t0 + (i / 48) * (t1 - t0);
    const c = bez(b.p0, b.p1, b.p2, b.p3, t);
    pts.push(`${i === 0 ? 'M' : 'L'}${c[0].toFixed(1)},${c[1].toFixed(1)}`);
  }
  return pts.join(' ');
}

// 棱镜光带：两头细中间鼓的光带。progress 控制生长，gap 控制断裂
export const Ribbon: React.FC<{
  b: BezierPts;
  progress?: number;        // 画到哪里 0..1
  gap?: number;             // 断裂缝隙（0=完整），在中点断开
  maxW?: number;
  color?: 'amber' | 'grey' | 'maple' | 'celadon';
  trigger?: boolean;        // 脊线流动虚线
  opacity?: number;
  glow?: boolean;
  widthScale?: number;
}> = ({ b, progress = 1, gap = 0, maxW = 2.8, color = 'amber', trigger = false, opacity = 1, glow = true, widthScale = 1 }) => {
  const id = useId().replace(/:/g, '');
  const f = useCurrentFrame();
  const col = color === 'amber' ? C.amber : color === 'maple' ? C.maple : color === 'celadon' ? C.celadon : '#6B6157';
  const segs: [number, number][] = gap > 0 ? [[0, 0.5 - gap], [0.5 + gap, 1]] : [[0, 1]];
  const glowCss = !glow
    ? undefined
    : color === 'amber'
      ? 'drop-shadow(0 0 4px rgba(224,142,44,0.4))'
      : color === 'celadon'
        ? 'drop-shadow(0 0 5px rgba(94,139,116,0.42))'
        : undefined;
  return (
    <g opacity={opacity}>
      <defs>
        <linearGradient id={id} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={col} stopOpacity="0.25" />
          <stop offset="45%" stopColor={col} stopOpacity="0.95" />
          <stop offset="55%" stopColor={col} stopOpacity="0.95" />
          <stop offset="100%" stopColor={col} stopOpacity="0.25" />
        </linearGradient>
      </defs>
      {segs.map(([t0, t1], i) => {
        const end = Math.min(progress, t1);
        if (end <= t0) return null;
        const localEnd = progress >= t1 ? t1 : end;
        return (
          <g key={i}>
            <polygon
              points={ribbonPolygon(b, localEnd, maxW * widthScale, 48, t0)}
              fill={`url(#${id})`}
              opacity={0.9}
              style={glowCss ? { filter: glowCss } : undefined}
            />
            <path
              d={spinePath(b, t0, localEnd)} fill="none"
              stroke="rgba(250,247,241,0.5)" strokeWidth={0.9} strokeLinecap="round" opacity={0.6}
              strokeDasharray={trigger ? '3 9' : undefined}
              strokeDashoffset={trigger ? -f * 1.4 : 0}
            />
          </g>
        );
      })}
    </g>
  );
};

// 彗星光点：沿贝塞尔飞行，琥珀/青瓷光晕 + 6 帧拖尾
export const Comet: React.FC<{
  b: BezierPts; t: number; visible?: boolean; size?: number; tint?: 'amber' | 'celadon';
}> = ({ b, t, visible = true, size = 4, tint = 'amber' }) => {
  if (!visible || t < 0 || t > 1) return null;
  const pts: number[][] = [];
  for (let k = 0; k < 6; k++) {
    const tk = t - k * 0.012;
    if (tk >= 0) pts.push(bez(b.p0, b.p1, b.p2, b.p3, tk));
  }
  const head = bez(b.p0, b.p1, b.p2, b.p3, t);
  const glow = tint === 'celadon'
    ? 'drop-shadow(0 0 14px rgba(94,139,116,0.75)) drop-shadow(0 0 4px rgba(94,139,116,0.9))'
    : 'drop-shadow(0 0 16px rgba(224,142,44,0.7)) drop-shadow(0 0 4px rgba(224,142,44,0.9))';
  return (
    <g>
      {pts.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r={size * (1 - i / 7)} fill={C.ivory} opacity={0.35 * (1 - i / 6)} />
      ))}
      <circle cx={head[0]} cy={head[1]} r={size} fill={C.ivory} style={{ filter: glow }} />
    </g>
  );
};
