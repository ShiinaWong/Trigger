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

// S8 · 场景三 · 第 6 轮，它自己停了（v2.1：暖墨压暗幕代替亮底洗白 + S8-3 强遮罩彻底消除日志透字）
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

  // 低通扫频感（f5760-5880）与 S8-2 压暗幕（f5880起：用暖墨半透幕压暗背景，绝不洗白！）
  const sweep = interpolate(f, [A(5760), A(5880)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const dim = interpolate(f, [A(5880), A(5900)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  // 镜头推向审阅节点（f5880..5980）
  const push = interpolate(f, [A(5880), A(5980)], [1, 1.72], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const V = pos('V');
  const vx = V.x + OX, vy = V.y + OY;
  const camX = -(vx - 620) * (push - 1);
  const camY = -(vy - 500) * (push - 1);

  // 那句话逐字流出（每字 3 帧）
  const chars = Math.max(0, Math.floor((f - A(5880)) / 3));

  // 回环断裂与 S8-3 终局大字退让（f6000 起日志大幅虚化淡出 + 高不透明度宣纸衬底彻底杜绝透字）
  const breakGap = interpolate(f, [A(6000), A(6080)], [0, 0.5], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const broken = f >= A(6000);
  const climax = interpolate(f, [A(6002), A(6022)], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const loopB = edgeBez('V', 'R', true);
  const loopApex = bez(loopB.p0, loopB.p1, loopB.p2, loopB.p3, 0.5);

  // EventLog 在 S8-2 随压暗幕退后，f5985 break 触发时短暂亮起，f6002 S8-3 大字出现后虚化退隐
  const logOpacity = f >= A(6002)
    ? interpolate(climax, [0, 1], [0.95, 0.1])
    : f >= A(5985)
      ? 0.98
      : interpolate(dim, [0, 1], [1, 0.52]);

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      {/* KICKER */}
      <div style={{ position: 'absolute', left: 160, top: 94, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10, zIndex: 25, opacity: 1 - dim }}>
        06 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> 作者自用实况
      </div>

      {/* 底层：背景图（边 + R / O 节点）保持实色墨度，靠暖墨幕压暗而不洗白 */}
      <World scale={push} x={camX} y={camY}>
        <div style={{ position: 'absolute', inset: 0, filter: `saturate(${1 - sweep * 0.35})` }}>
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
            <Ribbon b={edgeBez('R', 'V')} maxW={2.8} color="grey" opacity={0.85} />
            <Ribbon b={loopB} maxW={2.8} trigger={!broken} gap={breakGap} opacity={broken ? 0.35 : 1} />
            <Ribbon b={edgeBez('V', 'O')} maxW={2.8} color={broken ? 'amber' : 'grey'} opacity={broken ? 1 : 0.55} />
            <text x={loopApex[0] - 16} y={loopApex[1] - 24} textAnchor="middle"
              fill={C.stone} fontSize={13} fontFamily={FONT.mono}>trigger:revise</text>
          </svg>

          {GRAPH_RESEARCH.nodes.filter(n => n.id !== 'V').map(n => {
            const st = n.id === 'O' ? (f >= A(6060) ? 'done' : broken ? 'running' : 'idle') : 'done';
            return (
              <AgentNode key={n.id} x={n.x + OX} y={n.y + OY} label={n.label} vendor={n.vendor}
                start={n.start} status={st as any} />
            );
          })}

          {/* 审阅到访计数 */}
          <div style={{
            position: 'absolute', left: vx - 140, top: vy + 38,
            fontFamily: FONT.mono, fontWeight: 600, fontSize: 42, color: C.ochre,
            transform: `scale(${jump})`, transformOrigin: 'top right',
          }}>×{visits}</div>
        </div>
      </World>

      {/* S8-2 暖墨压暗幕（真正「压暗」而非亮底洗白，同时保留暖墨电影感） */}
      {dim > 0 && (
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          background: `radial-gradient(ellipse 68% 64% at 34% 52%, rgba(20,17,15,${0.26 * dim * (1 - climax * 0.6)}) 0%, rgba(16,14,12,${0.54 * dim * (1 - climax * 0.6)}) 100%)`,
          zIndex: 10,
        }} />
      )}

      {/* 聚焦主体：审阅节点（浮于暖墨压暗幕之上，清晰通透 + 琥珀聚光） */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 15, pointerEvents: 'none', opacity: 1 - climax * 0.72 }}>
        <World scale={push} x={camX} y={camY}>
          <AgentNode x={vx} y={vy} label={V.label} vendor={V.vendor}
            status={broken ? 'done' : 'running'} glowBoost={dim > 0.3 ? 1.45 : 1}
            tail={f >= A(5880) ? STREAM_REVIEW_R6 : undefined}
            tailChars={chars}
            tailHeight={f >= A(5880) ? 105 : 0}
            scale={interpolate(push, [1, 1.72], [1, 0.92], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}
          />
        </World>
      </div>

      {/* 事件日志（f5985 亮起 break 行，f6002 起虚化淡隐防透字） */}
      <div style={{
        position: 'absolute', inset: 0, zIndex: f >= A(5985) && f < A(6002) ? 18 : 8,
        opacity: logOpacity,
        filter: climax > 0 ? `blur(${climax * 10}px)` : undefined,
        pointerEvents: 'none',
      }}>
        <EventLog rows={rows} x={1130} y={145} width={690} height={680} fontSize={16} />
      </div>

      {/* S8-1 底部说明 */}
      {f >= A(5660) && f < A(5880) && (
        <InkBleed text="调研 → 审阅 → 输出，循环打磨。一轮，又一轮。" at={A(5660)} stagger={1}
          style={{ position: 'absolute', left: 0, right: 0, top: 882, textAlign: 'center', ...TYPE.H2, fontSize: 29, color: C.stone, opacity: 1 - dim, zIndex: 20 }} />
      )}

      {/* S8-3 终局高光：高不透明度宣纸衬底 + 绝对清晰大字（零透字） */}
      {climax > 0 && (
        <div style={{
          position: 'absolute', inset: 0, zIndex: 28, pointerEvents: 'none',
          background: `radial-gradient(ellipse 85% 60% at 50% 48%, rgba(243,238,228,${0.97 * climax}) 0%, rgba(243,238,228,${0.92 * climax}) 58%, rgba(243,238,228,${0.65 * climax}) 100%)`,
        }} />
      )}
      {f >= A(6010) && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: 385, textAlign: 'center', zIndex: 32 }}>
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
          style={{ position: 'absolute', left: 0, right: 0, top: 560, textAlign: 'center', ...TYPE.H2, fontSize: 32, color: C.stone, zIndex: 32 }} />
      )}
    </div>
  );
};
