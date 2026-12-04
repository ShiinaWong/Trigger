import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { FONT } from '../tokens';
import { SECTIONS } from '../timeline';

const mono: React.CSSProperties = { fontFamily: FONT.mono, fontSize: 12, letterSpacing: '0.14em' };

function mixRgb(a: [number, number, number], b: [number, number, number], t: number): string {
  const c = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * c);
  const g = Math.round(a[1] + (b[1] - a[1]) * c);
  const bl = Math.round(a[2] + (b[2] - a[2]) * c);
  return `rgb(${r},${g},${bl})`;
}

// lightMix: 0 = 暗场象牙字 (#FAF7F1), 1 = 亮场墨色字 (#1C1917)
export const Hud: React.FC<{ lightMix?: number; opacity?: number }> = ({ lightMix = 1, opacity = 0.4 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const color = mixRgb([250, 247, 241], [28, 25, 23], lightMix);
  const sec = f / fps;
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = (sec % 60).toFixed(2).padStart(5, '0');
  const segIdx = Object.values(SECTIONS).findIndex(s => f >= s.from && f < s.from + s.bars * 120);
  const corner = (pos: React.CSSProperties) => (
    <div style={{ position: 'absolute', width: 6, height: 6, border: `1px solid ${color}`, ...pos }} />
  );
  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 80, pointerEvents: 'none', opacity, color }}>
      <div style={{ position: 'absolute', left: 40, top: 36, ...mono }}>TRIGGER // 多 AGENT 编排面板</div>
      <div style={{ position: 'absolute', right: 40, top: 36, ...mono, fontVariantNumeric: 'tabular-nums' }}>T+{mm}:{ss}</div>
      <div style={{ position: 'absolute', left: 40, bottom: 30, ...mono }}>{segIdx >= 0 ? `${String(segIdx).padStart(2, '0')} / 10` : ''}</div>
      <div style={{ position: 'absolute', right: 40, bottom: 30, ...mono }}>github.com/Yfimar/Trigger</div>
      {corner({ left: 24, top: 22, borderRight: 'none', borderBottom: 'none' })}
      {corner({ right: 24, top: 22, borderLeft: 'none', borderBottom: 'none' })}
      {corner({ left: 24, bottom: 18, borderRight: 'none', borderTop: 'none' })}
      {corner({ right: 24, bottom: 18, borderLeft: 'none', borderTop: 'none' })}
    </div>
  );
};
