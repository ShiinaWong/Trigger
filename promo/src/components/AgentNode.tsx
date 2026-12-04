import React from 'react';
import { useCurrentFrame } from 'remotion';
import { C, FONT } from '../tokens';

// 视频版 Agent 节点：忠于 UI 的样式 + 厂商徽章/色标 + 运行态扫光（帧驱动）
export const AgentNode: React.FC<{
  x: number; y: number;                 // 中心坐标
  label: string; vendor: string;
  start?: boolean; join?: boolean;
  status?: 'idle' | 'queued' | 'running' | 'done' | 'failed';
  width?: number;
  visits?: number;                      // ×N 到访计数
  joinCount?: string;                   // 「1/2」到齐计数
  chip?: string;                        // 触发芯片 ⚡needs-revision
  tail?: string;                        // 推理流尾巴文本
  tailChars?: number;                   // 可见字符数（-1 = 全部）
  tailHeight?: number;
  scale?: number; opacity?: number;
  ports?: boolean;
  emphasis?: boolean;                   // 用于 ghost 吸入等
}> = ({
  x, y, label, vendor, start, join, status = 'idle', width = 200,
  visits, joinCount, chip, tail, tailChars = -1, tailHeight = 140,
  scale = 1, opacity = 1, ports = true,
}) => {
  const f = useCurrentFrame();
  const running = status === 'running';
  // ambersweep：周期 75 帧（1.25s），-48% → 220%
  const sp = ((f % 75) / 75);
  const sweepX = -48 + (220 + 48) * sp;
  const breathe = running ? 1 + 0.15 * Math.sin((f / 30) * Math.PI * 2) * 0.5 : 1;
  const vendorColor = C.vendor[vendor] || C.ash;
  const statusColor = C.status[status] || C.status.idle;

  return (
    <div style={{
      position: 'absolute', left: x, top: y,
      transform: `translate(-50%, -50%) scale(${scale})`,
      opacity, width,
    }}>
      <div style={{
        position: 'relative',
        background: C.card,
        border: `1px solid ${running ? C.amber : C.nodeLine}`,
        borderRadius: 2,
        boxShadow: running
          ? `0 0 0 1px rgba(224,142,44,${0.4 * breathe}), 0 0 28px rgba(224,142,44,${0.18 * breathe}), 0 10px 28px rgba(42,31,18,0.08)`
          : '0 6px 24px rgba(42,31,18,0.055)',
        padding: '9px 11px 11px',
        fontSize: 12, color: C.stone,
        overflow: 'hidden',
      }}>
        {/* 厂商色标 2px 竖线 */}
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 2, background: vendorColor }} />
        {/* header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
          <span style={{
            fontFamily: FONT.mono, fontSize: 8.5, letterSpacing: '0.08em',
            color: C.ash, textTransform: 'uppercase',
            border: `1px solid ${C.hairline}`, borderRadius: 1, padding: '1px 4px',
          }}>{vendor}</span>
          {start && <span style={{
            fontFamily: FONT.mono, fontSize: 8.5, letterSpacing: '0.06em', borderRadius: 1, padding: '1px 4px',
            background: 'rgba(224,142,44,0.16)', color: C.ochre,
          }}>START</span>}
          {join && <span style={{
            fontFamily: FONT.mono, fontSize: 8.5, letterSpacing: '0.06em', borderRadius: 1, padding: '1px 4px',
            background: 'rgba(94,139,116,0.14)', color: C.celadon,
          }}>JOIN{joinCount ? ` ${joinCount}` : ''}</span>}
          <span style={{
            marginLeft: 'auto', width: 6, height: 6, borderRadius: 9999,
            background: statusColor,
            boxShadow: running ? `0 0 6px ${C.amber}` : undefined,
          }} />
        </div>
        {/* label */}
        <div style={{
          fontFamily: FONT.serif, fontSize: 13, fontWeight: 600, color: C.ink, lineHeight: 1.3,
        }}>{label}</div>
        {/* meta */}
        {(chip || visits) ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 5, color: C.ash, fontSize: 10 }}>
            {chip && <span style={{
              fontFamily: FONT.mono, fontSize: 9,
              background: C.parchment, color: '#4A3A28',
              border: '1px solid rgba(74,58,40,0.14)', borderRadius: 1, padding: '0 3px',
            }}>{chip}</span>}
            {visits !== undefined && visits > 1 && <span style={{ fontFamily: FONT.mono, fontSize: 9 }}>×{visits}</span>}
          </div>
        ) : null}
        {/* running sweep */}
        {running && (
          <div style={{
            position: 'absolute', left: 0, right: 0, bottom: 0, height: 2,
            background: `linear-gradient(90deg, transparent, ${C.amber}, ${C.maple}, transparent)`,
            backgroundSize: '48% 100%', backgroundRepeat: 'no-repeat',
            backgroundPosition: `${sweepX}% 0`,
          }} />
        )}
        {/* ports */}
        {ports && (
          <>
            <div style={{
              position: 'absolute', left: -5, top: '50%', marginTop: -5, width: 10, height: 10,
              background: C.card, border: '1.5px solid #4A433C', borderRadius: 9999,
            }} />
            <div style={{
              position: 'absolute', right: -5, top: '50%', marginTop: -5, width: 10, height: 10,
              background: C.card, border: '1.5px solid #4A433C', borderRadius: 9999,
            }} />
          </>
        )}
      </div>
      {/* 推理流尾巴 */}
      {tail !== undefined && tailHeight > 0 && (
        <div style={{
          marginTop: 8, width: '100%', minWidth: 280, height: tailHeight, overflow: 'hidden',
          background: C.inset, border: `1px solid ${C.hairline}`, borderRadius: 2,
          padding: '8px 10px',
          fontFamily: FONT.mono, fontSize: 10.5, lineHeight: 1.55, color: C.stone,
          whiteSpace: 'pre-wrap', wordBreak: 'break-all',
        }}>
          {tailChars < 0 ? tail : tail.slice(0, Math.max(0, tailChars))}
        </div>
      )}
    </div>
  );
};
