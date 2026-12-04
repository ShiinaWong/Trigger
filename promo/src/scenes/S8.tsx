import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { AgentNode } from '../components/AgentNode';
import { Ribbon, makeBezier, BezierPts, Comet } from '../components/Ribbon';
import { EventLog } from '../components/ui';
import { InkBleed, Typewriter } from '../components/text';
import { GRAPH_RESEARCH, EVENTS_S8, STREAM_REVIEW_R6 } from '../data';

// S8 · 场景三 · 第 6 轮，它自己停了（绝对 f5640–6120 → 局部 0–480）
const A = (abs: number) => abs - 5640;

const NODE_W = 200;
const pos = (id: string) => GRAPH_RESEARCH.nodes.find(n => n.id === id)!;
// 图左移居中到 60% 区域：整体偏移 +120
const OX = 60, OY = 60;
function edgeBez(s: string, t: string, loopArc?: boolean): BezierPts {
  const a = pos(s), b = pos(t);
  if (loopArc) return makeBezier(a.x + OX, a.y + OY - 32, b.x + OX, b.y + OY - 32, true);
  return makeBezier(a.x + OX + NODE_W / 2, a.y + OY, b.x + OX - NODE_W / 2, b.y + OY);
}

export const S8: React.FC = () => {
  const f = useCurrentFrame();

  // 到访计数 ×1→×6，每 30 帧跳一次
  const visits = Math.min(6, 1 + Math.floor(f / 30));
  const jump = 1 + 0.25 * Math.max(0, 1 - (f % 30) / 8);

  // 事件日志行数：每 10 帧一行，S8-2 前最多 11 行
  const maxRows = f >= A(5985) ? 15 : 11;
  const rowCount = Math.min(maxRows, 1 + Math.floor(f / 10));
  const rows = EVENTS_S8.slice(0, rowCount);

  // 压暗与去饱和（f5760-5880 低通扫频感）
  const sweep = interpolate(f, [A(5760), A(5880)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  // S8-2 除审阅外全部压暗到 25%
  const dim = interpolate(f, [A(5880), A(5900)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // 镜头推向审阅节点
  const push = interpolate(f, [A(5880), A(5980)], [1, 1.8], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const V = pos('V');
  const vx = V.x + OX, vy = V.y + OY;
  const camX = -(vx - 700) * (push - 1);
  const camY = -(vy - 540) * (push - 1);

  // 那句话逐字流出（每字 3 帧）
  const chars = Math.max(0, Math.floor((f - A(5880)) / 3));

  // 回环断裂（慢 2 倍）
  const breakGap = interpolate(f, [A(6000), A(6080)], [0, 0.5], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const broken = f >= A(6000);

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      {/* KICKER */}
      <div style={{ position: 'absolute', left: 160, top: 100, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10, zIndex: 25, opacity: 1 - dim }}>
        06 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> 作者自用实况
      </div>

      <World scale={push} x={camX} y={camY}>
        <div style={{ position: 'absolute', inset: 0, filter: `saturate(${1 - sweep * 0.4})` }}>
          {/* 边 */}
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, opacity: 1 - dim * 0.75 }}>
            <Ribbon b={edgeBez('R', 'V')} maxW={2.8} color="grey" opacity={0.85} />
            <Ribbon b={edgeBez('V', 'R', true)} maxW={2.8} trigger gap={breakGap} opacity={broken ? 0.3 : 1} />
            <Ribbon b={edgeBez('V', 'O')} maxW={2.8} color={broken ? 'amber' : 'grey'} opacity={broken ? 1 : 0.5} />
            <text x={(pos('V').x + pos('R').x) / 2 + OX} y={pos('R').y + OY - 290} textAnchor="middle"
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
                  tailChars={isV ? Math.floor(chars / 1) : -1}
                  tailHeight={isV && f >= A(5880) ? 120 : 0}
                  scale={isV ? jump * interpolate(push, [1, 1.8], [1, 0.9], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1}
              />
              </div>
            );
          })}

          {/* 审阅到访计数 */}
          <div style={{
            position: 'absolute', left: vx + 120, top: vy - 110,
            fontFamily: FONT.mono, fontWeight: 600, fontSize: 44, color: C.ochre,
            transform: `scale(${jump})`, transformOrigin: 'bottom left',
            opacity: 1 - dim * 0.5,
          }}>×{visits}</div>
        </div>
      </World>

      {/* 事件日志（右侧 40%，2 倍） */}
      <div style={{ opacity: 1 - dim * 0.6 }}>
        <EventLog rows={rows} x={1160} y={150} width={400} height={500} scale={1.7} />
      </div>

      {/* 文案 */}
      {f >= A(5660) && f < A(5880) && (
        <InkBleed text="调研 → 审阅 → 输出，循环打磨。一轮，又一轮。" at={A(5660)} stagger={1}
          style={{ position: 'absolute', left: 0, right: 0, top: 940, textAlign: 'center', ...TYPE.H2, fontSize: 30, color: C.stone, opacity: 1 - dim }} />
      )}

      {/* S8-3 大字 */}
      {f >= A(6010) && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 380, textAlign: 'center' }}>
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
          style={{ position: 'absolute', left: 0, right: 0, top: 560, textAlign: 'center', ...TYPE.H2, fontSize: 32, color: C.ash }} />
      )}
    </div>
  );
};
