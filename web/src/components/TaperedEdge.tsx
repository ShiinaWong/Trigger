import type { EdgeProps } from '@xyflow/react';
import { useMemo } from 'react';

// Tapered "light ribbon" edge: hair-thin at both ends, swelling to a rounded
// belly mid-curve, with a refracted highlight running along the spine.
// Built as a filled ribbon polygon (not a stroke) so width can vary along t.

function cubicBezier(p0: number[], p1: number[], p2: number[], p3: number[], t: number): number[] {
  const u = 1 - t;
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ];
}

export function TaperedEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  selected,
  data,
}: EdgeProps) {
  const id = useMemo(() => `tg${Math.random().toString(36).slice(2, 9)}`, []);
  const animated = (data as { animated?: boolean } | undefined)?.animated;

  const { ribbon, spine, center } = useMemo(() => {
    const dx = Math.max(Math.abs(targetX - sourceX) * 0.5, 40);
    const p0 = [sourceX, sourceY];
    const p1 = [sourceX + dx, sourceY];
    const p2 = [targetX - dx, targetY];
    const p3 = [targetX, targetY];
    const N = 28;
    const maxW = 2.8;
    const left: number[][] = [];
    const right: number[][] = [];
    const spinePts: number[][] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const c = cubicBezier(p0, p1, p2, p3, t);
      spinePts.push(c);
      // width profile: zero at both ends, fullest at t=0.5, slightly asymmetric sheen
      const w = maxW * Math.pow(Math.sin(Math.PI * t), 0.85);
      const ahead = cubicBezier(p0, p1, p2, p3, Math.min(t + 0.02, 1));
      const behind = cubicBezier(p0, p1, p2, p3, Math.max(t - 0.02, 0));
      const tx = ahead[0] - behind[0];
      const ty = ahead[1] - behind[1];
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      left.push([c[0] + nx * w, c[1] + ny * w]);
      right.push([c[0] - nx * w, c[1] - ny * w]);
    }
    const ribbonPts = [...left.map((p) => p.join(',')), ...right.reverse().map((p) => p.join(','))].join(' ');
    const spinePath = spinePts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
    const mid = cubicBezier(p0, p1, p2, p3, 0.5);
    return { ribbon: ribbonPts, spine: spinePath, center: mid };
  }, [sourceX, sourceY, targetX, targetY]);

  const glow = selected ? '#C45C1C' : animated ? '#E08E2C' : '#6B6157';

  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor={glow} stopOpacity="0.25" />
          <stop offset="45%" stopColor={glow} stopOpacity="0.95" />
          <stop offset="55%" stopColor={glow} stopOpacity="0.95" />
          <stop offset="100%" stopColor={glow} stopOpacity="0.25" />
        </linearGradient>
      </defs>
      {/* ribbon body — the tapered shape */}
      <polygon points={ribbon} fill={`url(#${id})`} opacity={selected ? 1 : 0.75} style={animated ? { filter: 'drop-shadow(0 0 4px rgba(224,142,44,0.4))' } : undefined} />
      {/* spine highlight — the refracted gloss along the top of the belly */}
      <path d={spine} fill="none" stroke="rgba(250,247,241,0.5)" strokeWidth="0.9" strokeLinecap="round" opacity={selected ? 0.9 : 0.5} strokeDasharray={animated ? '3 9' : undefined} style={animated ? { animation: 'edge-flow 0.7s linear infinite' } : undefined} />
      {/* invisible fat hitbox so the edge stays clickable */}
      <path d={spine} fill="none" stroke="transparent" strokeWidth="16" style={{ pointerEvents: 'stroke' }} />
      {(data as { label?: string } | undefined)?.label ? (
        <text x={center[0]} y={center[1] - 8} textAnchor="middle" fill="#575049" fontSize="10" style={{ pointerEvents: 'none' }}>
          {(data as { label?: string }).label}
        </text>
      ) : null}
    </g>
  );
}
