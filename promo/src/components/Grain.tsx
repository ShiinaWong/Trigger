import React from 'react';
import { useCurrentFrame } from 'remotion';

// 宣纸纸纹：feTurbulence，3 个 seed 轮换（每 2 帧），产生「活」颗粒
const mk = (seed: number) =>
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.78' numOctaves='4' stitchTiles='stitch' seed='${seed}'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23g)'/%3E%3C/svg%3E")`;
const LAYERS = [mk(7), mk(23), mk(51)];

export const Grain: React.FC<{ opacity?: number }> = ({ opacity = 0.035 }) => {
  const f = useCurrentFrame();
  const idx = Math.floor(f / 2) % 3;
  return (
    <div style={{
      position: 'absolute', inset: 0, zIndex: 90, pointerEvents: 'none',
      opacity, backgroundImage: LAYERS[idx], mixBlendMode: 'multiply',
    }} />
  );
};
