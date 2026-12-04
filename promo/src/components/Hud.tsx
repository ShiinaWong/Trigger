import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { C, FONT } from '../tokens';
import { SECTIONS } from '../timeline';

const mono: React.CSSProperties = { fontFamily: FONT.mono, fontSize: 12, letterSpacing: '0.14em' };

export const Hud: React.FC<{ dark?: boolean; opacity?: number }> = ({ dark = false, opacity = 0.4 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const color = dark ? C.nightText : C.ink;
  // 全局帧：Sequence 内 useCurrentFrame 是局部帧，这里近似用局部帧即可（预览版够用）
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
