import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { AgentNode } from '../components/AgentNode';
import { Ribbon, makeBezier, BezierPts, bez } from '../components/Ribbon';
import { EventLog } from '../components/ui';
import { InkBleed } from '../components/text';
import { GRAPH_RESEARCH, EVENTS_S8, STREAM_REVIEW_R6 } from '../data';

// S8 · 场景三 · 第 6 轮，它自己停了（绝对 f5640–6120 → 局部 0–480）
const A = (abs: number) => abs - 5640;

const NODE_W = 200;
const pos = (id: string) => GRAPH_RESEARCH.nodes.find(n => n.id === id)!;
const OX = 70, OY = 55;
function edgeBez(s: string, t: string, loopArc?: boolean): BezierPts {
  const a = pos(s), b = pos(t);
  if (loopArc) return makeBezier(a.x + OX, a.y + OY - 32, b.x + OX, b.y + OY - 32, true);
  return makeBezier(a.x + OX + NODE_W / 2, a.y + OY, b.x + OX - NODE_W / 2, b.y + OY);
}

export const S8: React.FC = () => {
  const f = useCurrentFrame();

  // 到访计数 ×1→×6，每 30 帧跳一次
  const visits = Math.min(6, 1 + Math.floor(f / 30));
  const jump = 1 + 0.22 * Math.max(0, 1 - (f % 30) / 8);

  // 事件日志行数：每 10 帧推入一行，f5985 推入 break 及后续终态行
  const maxRows = f >= A(5985) ? 15 : 11;
  const rowCount = Math.min(maxRows, 1 + Math.floor(f / 10));
  const rows = EVENTS_S8.slice(0, rowCount);

  // 压暗与去饱和（f5760-5880 低通扫频感）
  const sweep = interpolate(f, [A(5760), A(5880)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const dim = interpolate(f, [A(5880), A(5900)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // 镜头推向审阅节点（f5880..5980）
  const push = interpolate(f, [A(5880), A(5980)], [1, 1.72], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const V = pos('V');
  const vx = V.x + OX, vy = V.y + OY;
  const camX = -(vx - 620) * (push - 1);
  const camY = -(vy - 500) * (push - 1);

  // 那句话逐字流出（每字 3 帧，营造郑重感）
  const chars = Math.max(0, Math.floor((f - A(5880)) / 3));

  // 回环断裂（慢 2 倍）
  const breakGap = interpolate(f, [A(6000), A(6080)], [0, 0.5], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const broken = f >= A(6000);
  const climaxScrim = interpolate(f, [A(6005), A(6025)], [0, 0.78], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const loopB = edgeBez('V', 'R', true);
  const loopApex = bez(loopB.p0, loopB.p1, loopB.p2, loopB.p3, 0.5);

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      {/* KICKER */}
      <div style={{ position: 'absolute', left: 160, top: 94, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10, zIndex: 25, opacity: 1 - dim }}>
        06 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> 作者自用实况
      </div>

      <World scale={push} x={camX} y={camY}>
        <div style={{ position: 'absolute', inset: 0, filter: `saturate(${1 - sweep * 0.4})` }}>
          {/* 边 */}
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, opacity: 1 - dim * 0.75 }}>
            <Ribbon b={edgeBez('R', 'V')} maxW={2.8} color="grey" opacity={0.85} />
            <Ribbon b={loopB} maxW={2.8} trigger={!broken} gap={breakGap} opacity={broken ? 0.3 : 1} />
            <Ribbon b={edgeBez('V', 'O')} maxW={2.8} color={broken ? 'amber' : 'grey'} opacity={broken ? 1 : 0.5} />
            <text x={loopApex[0] - 16} y={loopApex[1] - 24} textAnchor="middle"
              fill={C.stone} fontSize={13} fontFamily={FONT.mono}>trigger:revise</text>
          </svg>

          {/* 节点 */}
          {GRAPH_RESEARCH.nodes.map(n => {
            const isV = n.id === 'V';
            const st = isV
              ? (broken ? 'done' : 'running')
              : n.id === 'O'
                ? (f >= A(6060) ? 'done' : broken ? 'running' : 'idle')
                : 'done';
            return (
              <div key={n.id} style={{ opacity: isV ? 1 : 1 - dim * 0.75 }}>
                <AgentNode x={n.x + OX} y={n.y + OY} label={n.label} vendor={n.vendor}
                  start={n.start} status={st as any}
                  tail={isV && f >= A(5880) ? STREAM_REVIEW_R6 : undefined}
                  tailChars={isV ? chars : -1}
                  tailHeight={isV && f >= A(5880) ? 105 : 0}
                  scale={isV ? interpolate(push, [1, 1.72], [1, 0.92], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1}
                />
              </div>
            );
          })}

          {/* 审阅到访计数（位于审阅节点左下外侧，绝不撞 V→O 边） */}
          <div style={{
            position: 'absolute', left: vx - 140, top: vy + 38,
            fontFamily: FONT.mono, fontWeight: 600, fontSize: 42, color: C.ochre,
            transform: `scale(${jump})`, transformOrigin: 'top right',
            opacity: 1 - dim * 0.55,
          }}>×{visits}</div>
        </div>
      </World>

      {/* 事件日志（单层清晰排版 + 自动滚底，y=145..825，绝不压底部文案） */}
      <div style={{ opacity: f >= A(5985) ? 0.95 : 1 - dim * 0.55 }}>
        <EventLog rows={rows} x={1130} y={145} width={690} height={680} fontSize={16} />
      </div>

      {/* S8-1 底部说明（严守安全区且零重叠） */}
      {f >= A(5660) && f < A(5880) && (
        <InkBleed text="调研 → 审阅 → 输出，循环打磨。一轮，又一轮。" at={A(5660)} stagger={1}
          style={{ position: 'absolute', left: 0, right: 0, top: 882, textAlign: 'center', ...TYPE.H2, fontSize: 29, color: C.stone, opacity: 1 - dim }} />
      )}

      {/* S8-3 柔和宣纸衬底 + 电影级高光大字 */}
      {climaxScrim > 0 && (
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          background: `radial-gradient(ellipse 80% 50% at 50% 48%, rgba(243,238,228,${climaxScrim * 1.15}) 0%, rgba(243,238,228,${climaxScrim * 0.8}) 55%, rgba(243,238,228,0) 100%)`,
        }} />
      )}
      {f >= A(6010) && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 385, textAlign: 'center' }}>
          <InkBleed text="第 6 轮。" at={A(6010)}
            style={{ ...TYPE.H0, fontSize: 110, color: C.ink, display: 'inline-block' }} />
          {f >= A(6030) && (
            <InkBleed text="它自己停了。" at={A(6030)} accent="自己停"
              style={{ ...TYPE.H0, fontSize: 110, color: C.ink, display: 'inline-block', marginLeft: 24 }} />
          )}
        </div>
      )}
      {f >= A(6060) && (
        <InkBleed text="语义收敛，不是撞上限硬停。" at={A(6060)}
          style={{ position: 'absolute', left: 0, right: 0, top: 560, textAlign: 'center', ...TYPE.H2, fontSize: 32, color: C.stone }} />
      )}
    </div>
  );
};
