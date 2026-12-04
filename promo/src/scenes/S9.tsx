import React from 'react';
import { interpolate, random, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE, SPRING_POP } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { AgentNode } from '../components/AgentNode';
import { Ribbon, makeBezier } from '../components/Ribbon';
import { InkBleed, TrackIn } from '../components/text';

// S9 · 细节里的魔鬼 · 快切（绝对 f6120–6600 → 局部 0–480）
const A = (abs: number) => abs - 6120;

const CARD_DUR = 60;
const CARD_STARTS = [A(6180), A(6240), A(6300), A(6360), A(6420), A(6480)];
const DIRS: [number, number][] = [[-1, 0], [0, -1], [1, 0], [0, 1], [-1, 0], [0, -1]];

const TITLES = [
  '右键箭头，直接删。',
  '循环保温：复用同一条协议连接。',
  '推理流实时滚进节点，不装死。',
  '写者锁：快速失败 ＋ 明确提示。',
  '无人值守：批准请求自动应答。',
  '按节点设推理档位。',
];
const KICKS = ['RIGHT-CLICK', 'WARM LOOP', 'THINKING', 'WRITER LOCK', 'UNATTENDED', 'PER-NODE EFFORT'];

// 卡片内容微场景
const CardBody: React.FC<{ idx: number; local: number }> = ({ idx, local }) => {
  if (idx === 0) {
    // 右键删除：3 倍光带 + 右键菜单 + 溶解
    const b = makeBezier(560, 500, 1360, 560);
    const menuIn = spring({ frame: local - 10, fps: 60, config: SPRING_POP, durationInFrames: 16 });
    const dissolve = interpolate(local, [34, 54], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (
      <>
        <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
          {dissolve < 1 && <Ribbon b={b} maxW={8} opacity={1 - dissolve} />}
          {dissolve > 0 && Array.from({ length: 30 }).map((_, i) => {
            const t = (i + 0.5) / 30;
            const cx = 560 + 800 * t;
            const cy = 500 + 60 * Math.sin(Math.PI * t);
            return (
              <circle key={i} cx={cx + (random(`dx${i}`) - 0.5) * 120 * dissolve} cy={cy - dissolve * 60 * random(`dy${i}`)}
                r={3} fill={C.amber} opacity={(1 - dissolve) * 0.8} />
            );
          })}
        </svg>
        {menuIn > 0 && dissolve === 0 && (
          <div style={{
            position: 'absolute', left: 1010, top: 480, transform: `scale(${menuIn})`, transformOrigin: 'top left',
            background: 'rgba(252,249,243,0.97)', border: '1px solid rgba(34,29,24,0.13)', borderRadius: 2,
            boxShadow: '0 14px 36px rgba(42,31,18,0.09)', padding: 4, minWidth: 150,
          }}>
            <div style={{ padding: '7px 10px', fontSize: 12.5, color: C.stone, fontFamily: FONT.sans }}>编辑触发词</div>
            <div style={{ padding: '7px 10px', fontSize: 12.5, color: C.maple, fontFamily: FONT.sans, background: 'rgba(196,92,28,0.07)' }}>删除</div>
          </div>
        )}
      </>
    );
  }
  if (idx === 1) {
    // 循环保温计数器
    const v1 = interpolate(local, [4, 34], [0, 2.0], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const v2 = interpolate(local, [8, 38], [0, 1.2], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const b = makeBezier(460, 720, 1460, 720);
    return (
      <>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 330, display: 'flex', justifyContent: 'center', gap: 130 }}>
          {[['codex', v1], ['dsh', v2]].map(([v, val]) => (
            <div key={v as string} style={{ textAlign: 'center' }}>
              <div style={{ fontFamily: FONT.mono, fontSize: 20, color: C.ash, letterSpacing: '0.1em', marginBottom: 8 }}>{v}</div>
              <div style={{ fontFamily: FONT.mono, fontWeight: 600, fontSize: 120, color: C.ink, fontVariantNumeric: 'tabular-nums' }}>
                {(val as number).toFixed(1)}<span style={{ fontSize: 48, color: C.ash }}>s / 回合</span>
              </div>
            </div>
          ))}
        </div>
        <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
          <Ribbon b={b} progress={interpolate(local, [0, 40], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} maxW={3.4} trigger />
        </svg>
      </>
    );
  }
  if (idx === 2) {
    // 推理流滚动
    const lines = ['▸ 审读第 4 节论据……', '▸ 对比前两轮意见', '… thinking', '▸ 检查引用一致性', '▸ 归纳新增建议 0 条', '… thinking', '▸ 准备结论'];
    const off = Math.floor(local / 2);
    const vis = Array.from({ length: 6 }).map((_, i) => lines[(off + i) % lines.length]);
    return (
      <div style={{ position: 'absolute', left: 610, top: 300, width: 700 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginBottom: 10 }}>
          <span style={{ fontFamily: FONT.mono, fontSize: 15, color: C.amber }}>思考中 · 03:{String(12 + Math.floor(local / 60)).padStart(2, '0')}</span>
          <span style={{ fontFamily: FONT.mono, fontSize: 11, background: C.ink, color: C.ivory, padding: '2px 8px', borderRadius: 1 }}>MAX</span>
        </div>
        <div style={{
          background: C.inset, border: `1px solid ${C.hairline}`, borderRadius: 2, padding: '16px 20px',
          fontFamily: FONT.mono, fontSize: 16, lineHeight: 2, color: C.stone, height: 240, overflow: 'hidden',
        }}>
          {vis.map((l, i) => <div key={i} style={{ opacity: 0.4 + i * 0.1 }}>{l}</div>)}
        </div>
      </div>
    );
  }
  if (idx === 3) {
    // 写者锁
    const fail = interpolate(local, [6, 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const shake = local >= 18 && local < 34 ? Math.sin(local * 2.2) * 3 * (1 - (local - 18) / 16) : 0;
    return (
      <div style={{ position: 'absolute', left: 710, top: 330, transform: `translateX(${shake}px)` }}>
        <div style={{ opacity: 1, filter: `saturate(${1 + fail * 0.2})` }}>
          <AgentNode x={250} y={140} label="接口文档自动生成 · demo" vendor="dsh" status={fail > 0.5 ? 'failed' : 'queued'} width={300} ports={false} />
        </div>
        {fail > 0.5 && (
          <div style={{
            position: 'absolute', left: 60, top: 220, width: 420,
            background: 'rgba(196,92,28,0.08)', border: '1px solid rgba(196,92,28,0.35)', borderRadius: 2,
            padding: '12px 16px', display: 'flex', gap: 12, alignItems: 'center',
            opacity: fail,
          }}>
            <span style={{ fontSize: 22 }}>🔒</span>
            <span style={{ fontFamily: FONT.sans, fontSize: 16, color: C.maple }}>该会话正在桌面版中打开——已快速失败</span>
          </div>
        )}
      </div>
    );
  }
  if (idx === 4) {
    // 自动批准盖章
    const stampIn = spring({ frame: local - 16, fps: 60, config: SPRING_POP, durationInFrames: 20 });
    return (
      <div style={{ position: 'absolute', left: 660, top: 320 }}>
        <div style={{
          width: 600, background: C.card, border: `1px solid ${C.hairline}`, borderRadius: 2,
          boxShadow: '0 14px 36px rgba(42,31,18,0.09)', padding: '22px 26px',
        }}>
          <div style={{ fontFamily: FONT.sans, fontSize: 18, color: C.ink, marginBottom: 14 }}>允许执行 <code style={{ fontFamily: FONT.mono, background: C.parchment, padding: '1px 6px', borderRadius: 2 }}>npm test</code>？</div>
          <div style={{ display: 'flex', gap: 10 }}>
            <span style={{ border: `1px solid ${C.hairlineStrong}`, borderRadius: 2, padding: '6px 16px', fontSize: 14, color: C.stone }}>允许</span>
            <span style={{ border: `1px solid ${C.hairlineStrong}`, borderRadius: 2, padding: '6px 16px', fontSize: 14, color: C.stone }}>拒绝</span>
          </div>
          {stampIn > 0 && (
            <div style={{
              position: 'absolute', right: 24, top: 30, padding: '8px 18px',
              border: `3px solid ${C.maple}`, borderRadius: 4, color: C.maple,
              fontFamily: FONT.serif, fontWeight: 700, fontSize: 30, letterSpacing: '0.1em',
              transform: `scale(${1.3 - 0.3 * stampIn}) rotate(${-4 * stampIn}deg)`, opacity: stampIn,
            }}>自动批准</div>
          )}
        </div>
      </div>
    );
  }
  // idx 5：推理档位
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 300, display: 'flex', justifyContent: 'center', gap: 200 }}>
      {[
        { label: '循环节点', effort: 'medium', strong: false },
        { label: '重任务节点', effort: 'max', strong: true },
      ].map((n, i) => (
        <div key={i} style={{ textAlign: 'center' }}>
          <div style={{ position: 'relative', width: 260, height: 120 }}>
            <AgentNode x={130} y={60} label={n.label} vendor={i ? 'codex' : 'dsh'} status="running" width={240} ports={false} />
          </div>
          <div style={{
            marginTop: 18, display: 'inline-block',
            fontFamily: FONT.mono, fontSize: 20, color: n.strong ? C.amber : C.ash,
            border: `1px solid ${n.strong ? C.amber : C.hairlineStrong}`, borderRadius: 2, padding: '6px 18px',
          }}>{n.effort}</div>
        </div>
      ))}
    </div>
  );
};

export const S9: React.FC = () => {
  const f = useCurrentFrame();

  // 标题段 f0-60
  if (f < A(6180)) {
    const p = interpolate(f, [0, 30], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (
      <div style={{ position: 'absolute', inset: 0 }}>
        <CanvasBg />
        <div style={{ position: 'absolute', left: 160, top: 100, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10 }}>
          07 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> DETAILS
        </div>
        <div style={{
          position: 'absolute', left: 0, right: 0, top: 430, textAlign: 'center',
          ...TYPE.H0, fontSize: 120, color: C.ink,
          letterSpacing: `${interpolate(p, [0, 1], [0.4, 0.06])}em`,
          opacity: p, filter: `blur(${(1 - p) * 10}px)`,
        }}>细节里的魔鬼。</div>
      </div>
    );
  }

  // 收束 f6540-6600
  if (f >= A(6540)) {
    const rise = interpolate(f, [A(6540), A(6600)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (
      <div style={{ position: 'absolute', inset: 0 }}>
        <CanvasBg />
        <div style={{
          position: 'absolute', left: 0, right: 0, top: 480 - rise * 700,
          display: 'flex', justifyContent: 'center', gap: 18, opacity: 1 - rise,
        }}>
          {TITLES.map((t, i) => (
            <div key={i} style={{
              width: 120, height: 68, background: C.card, border: `1px solid ${C.hairline}`, borderRadius: 2,
              boxShadow: '0 6px 24px rgba(42,31,18,0.055)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: FONT.mono, fontSize: 9, color: C.ash, padding: 4, textAlign: 'center',
            }}>{KICKS[i]}</div>
          ))}
        </div>
      </div>
    );
  }

  // 快切卡片
  const cardIdx = CARD_STARTS.findIndex((s, i) => f >= s && f < s + CARD_DUR);
  if (cardIdx < 0) return <div style={{ position: 'absolute', inset: 0 }}><CanvasBg /></div>;
  const local = f - CARD_STARTS[cardIdx];
  const [dx, dy] = DIRS[cardIdx];
  // 推移：前 12 帧从反方向进入
  const slideT = interpolate(local, [0, 12], [1, 0], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const tx = slideT * -dx * 1920, ty = slideT * -dy * 1080;

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      <div style={{ position: 'absolute', inset: 0, transform: `translate(${tx}px, ${ty}px)` }}>
        <CardBody idx={cardIdx} local={local} />
        {/* 文案 */}
        <div style={{ position: 'absolute', left: 0, right: 0, top: 800, textAlign: 'center' }}>
          <div style={{ ...TYPE.H1, fontSize: 54, color: C.ink }}>{TITLES[cardIdx]}</div>
        </div>
        <div style={{ position: 'absolute', left: 160, top: 100, ...TYPE.KICKER, color: C.amber }}>
          {String(cardIdx + 1).padStart(2, '0')} // {KICKS[cardIdx]}
        </div>
      </div>
      {/* 转场闪白 */}
      {local < 2 && <div style={{ position: 'absolute', inset: 0, background: C.ivory, opacity: 0.1 }} />}
    </div>
  );
};
