import React from 'react';
import { C } from '../tokens';

// 亮场 · 水墨秋意宣纸画布（与 styles.css .canvas 一致）
export const CanvasBg: React.FC = () => (
  <div style={{
    position: 'absolute', inset: 0,
    backgroundColor: C.mist,
    backgroundImage:
      'radial-gradient(ellipse 62% 54% at 88% 8%, rgba(224,146,52,0.15) 0%, rgba(224,146,52,0.04) 48%, transparent 75%),' +
      'radial-gradient(ellipse 52% 48% at 14% 86%, rgba(116,148,130,0.095) 0%, rgba(116,148,130,0.02) 55%, transparent 78%),' +
      'radial-gradient(rgba(42,34,26,0.11) 0.75px, transparent 0.75px)',
    backgroundSize: '100% 100%, 100% 100%, 28px 28px',
  }}>
    <div style={{
      position: 'absolute', inset: 0,
      backgroundImage:
        'linear-gradient(rgba(36,31,27,0.05) 0.6px, transparent 0.6px),' +
        'linear-gradient(90deg, rgba(36,31,27,0.05) 0.6px, transparent 0.6px),' +
        'linear-gradient(155deg, transparent 62%, rgba(140,75,27,0.045) 78%, rgba(26,23,21,0.05) 88%, transparent 96%)',
      backgroundSize: '100% 33.3vh, 33.3vw 100%, 100% 100%',
    }} />
  </div>
);

// 暗场 · 墨夜
export const NightBg: React.FC<{ grid?: boolean }> = ({ grid = true }) => (
  <div style={{ position: 'absolute', inset: 0, background: C.night }}>
    {grid && <div style={{
      position: 'absolute', inset: 0,
      backgroundImage: 'radial-gradient(rgba(250,247,241,0.05) 0.75px, transparent 0.75px)',
      backgroundSize: '28px 28px',
    }} />}
    <div style={{
      position: 'absolute', inset: 0,
      background: 'radial-gradient(ellipse 120% 90% at 50% 45%, transparent 55%, rgba(0,0,0,0.35) 100%)',
    }} />
  </div>
);
