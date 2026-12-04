import React from 'react';
import { C, FONT, TYPE } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { Grain } from '../components/Grain';
import { AgentNode } from '../components/AgentNode';
import { Ribbon, Comet, makeBezier } from '../components/Ribbon';

// 封面母版 1920×1200 (16:10) — 关键元素同时落于 16:9 (y 60..1140) 与 4:3 (x 160..1760) 安全区内
export const Cover: React.FC = () => {
  const nA = { x: 335, y: 525 }; // ANTIGRAVITY
  const nB = { x: 675, y: 405 }; // DEVIN
  const nC = { x: 675, y: 655 }; // CODEX
  const nD = { x: 465, y: 875 }; // DSH

  const bAB = makeBezier(nA.x + 110, nA.y, nB.x - 110, nB.y);
  const bAC = makeBezier(nA.x + 110, nA.y, nC.x - 110, nC.y);
  const bCD = makeBezier(nC.x, nC.y + 42, nD.x + 110, nD.y);
  // 控制弧顶在 y≈225，与左上 OPEN SOURCE 角标 (y=115) 保持充足留白
  const bLoop = { p0: [nB.x, nB.y - 38], p1: [nB.x, nB.y - 220], p2: [nA.x, nA.y - 245], p3: [nA.x, nA.y - 38] };
  const underline = makeBezier(1405, 1020, 1745, 1020);

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', fontFamily: FONT.sans }}>
      <CanvasBg />

      {/* 左上开源角标（4:3 & 16:9 双安全区内） */}
      <div style={{
        position: 'absolute', left: 190, top: 112,
        ...TYPE.KICKER, fontSize: 22, color: C.maple,
        display: 'flex', alignItems: 'center', gap: 14,
      }}>
        <span>OPEN SOURCE</span>
        <span style={{ width: 1.5, height: 16, background: C.hairlineStrong }} />
        <span>MIT</span>
        <span style={{ width: 1.5, height: 16, background: C.hairlineStrong }} />
        <span style={{ color: C.trust }}>4 VENDORS</span>
      </div>

      {/* 左侧 45%：四厂商真实会话节点 + 棱镜光带回环 */}
      <svg width={1920} height={1200} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        <Ribbon b={bAB} maxW={4.4} color="amber" trigger />
        <Ribbon b={bAC} maxW={4.2} color="celadon" trigger />
        <Ribbon b={bCD} maxW={3.8} color="amber" />
        <Ribbon b={bLoop} maxW={4.6} color="amber" trigger />
        <Comet b={bLoop} t={0.44} size={6} />
        <Comet b={bAB} t={0.62} size={5} />
        <Comet b={bAC} t={0.55} size={5} tint="celadon" />
        <Ribbon b={underline} maxW={4} color="amber" />
      </svg>

      <AgentNode x={nA.x} y={nA.y} label="架构规划" vendor="antigravity" start status="running" width={225} scale={1.15} />
      <AgentNode x={nB.x} y={nB.y} label="前端实现" vendor="devin" status="running" width={220} scale={1.15} />
      <AgentNode x={nC.x} y={nC.y} label="双审裁决" vendor="codex" join status="done" width={220} scale={1.15} />
      <AgentNode x={nD.x} y={nD.y} label="后端归档" vendor="dsh" status="done" width={220} scale={1.15} />

      {/* 右侧大字标题（严格两行不折行，高度占画面 >1/3，与右下 Trigger 字标零重叠） */}
      <div style={{ position: 'absolute', left: 860, right: 175, top: 270, textAlign: 'right' }}>
        <div style={{
          fontFamily: FONT.serif, fontWeight: 900, fontSize: 122,
          lineHeight: 1.24, letterSpacing: '0.03em', color: C.ink,
          whiteSpace: 'nowrap',
        }}>
          <div>它们还不知道</div>
          <div>
            自己<span style={{ color: C.maple }}>被编排了</span>
          </div>
        </div>
        <div style={{
          marginTop: 34, fontFamily: FONT.mono, fontSize: 21,
          letterSpacing: '0.13em', color: C.stone,
        }}>
          DEVIN · CODEX · DEEPSEEK · ANTIGRAVITY
        </div>
      </div>

      {/* 右下 Trigger 字标 + 棱镜下划线 */}
      <div style={{ position: 'absolute', right: 175, top: 890, textAlign: 'right' }}>
        <div style={{ fontFamily: FONT.serif, fontWeight: 700, fontSize: 94, letterSpacing: '0.06em', color: C.ink, lineHeight: 1.02 }}>
          Trigger
        </div>
      </div>
      <div style={{
        position: 'absolute', right: 175, top: 1052,
        fontFamily: FONT.mono, fontSize: 20, letterSpacing: '0.08em', color: C.ash,
      }}>
        github.com/Yfimar/Trigger
      </div>

      <Grain />
    </div>
  );
};
