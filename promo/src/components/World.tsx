import React from 'react';
import { useCurrentFrame } from 'remotion';

// 摄像机容器：对内容整体做 translate/scale/rotate，静止时叠 ±0.4% 呼吸
export const World: React.FC<{
  scale?: number; x?: number; y?: number;
  rotateX?: number; rotateY?: number;
  breathe?: boolean;
  children: React.ReactNode;
}> = ({ scale = 1, x = 0, y = 0, rotateX = 0, rotateY = 0, breathe = true, children }) => {
  const f = useCurrentFrame();
  const br = breathe ? 1 + 0.004 * Math.sin((f / 240) * Math.PI * 2) : 1;
  return (
    <div style={{ position: 'absolute', inset: 0, perspective: 1600 }}>
      <div style={{
        position: 'absolute', inset: 0,
        transform: `translate(${x}px, ${y}px) scale(${scale * br}) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`,
        transformStyle: 'preserve-3d',
      }}>
        {children}
      </div>
    </div>
  );
};
