import React from 'react';
import { interpolate, random, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE, SPRING_POP } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { AgentNode } from '../components/AgentNode';
import { Ribbon, makeBezier } from '../components/Ribbon';
import { TrackIn } from '../components/text';

// S9 · 细节里的魔鬼 · 快切（v2 · 卡⑥ 加入 antigravity 强度档位对比，绝对 f6120–6600 → 局部 0–480）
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

const CardBody: React.FC<{ idx: number; local: number }> = ({ idx, local }) => {
  if (idx === 0) {
    // ① 右键删除：3 倍微距光带 + 右键菜单 ctxpop + 点击高亮 + 粒子溶解
    const b = makeBezier(540, 485, 1380, 545);
    const menuIn = spring({ frame: local - 10, fps: 60, config: SPRING_POP, durationInFrames: 16 });
    const clickDel = local >= 26 && local < 34;
    const dissolve = interpolate(local, [34, 54], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (
      <>
        <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
          {dissolve < 1 && <Ribbon b={b} maxW={8} opacity={1 - dissolve} />}
          {dissolve > 0 && Array.from({ length: 34 }).map((_, i) => {
            const t = (i + 0.5) / 34;
            const cx = 540 + 840 * t;
            const cy = 485 + 60 * Math.sin(Math.PI * t);
            return (
              <circle key={i} cx={cx + (random(`dx${i}`) - 0.5) * 130 * dissolve} cy={cy - dissolve * 70 * random(`dy${i}`)}
                r={3.2} fill={C.amber} opacity={(1 - dissolve) * 0.85} />
            );
          })}
        </svg>
        {menuIn > 0 && dissolve === 0 && (
          <div style={{
            position: 'absolute', left: 1005, top: 475,
            transform: `scale(${menuIn}) translateY(${(1 - menuIn) * 4}px)`, transformOrigin: 'top left',
            background: 'rgba(252,249,243,0.97)', border: '1px solid rgba(34,29,24,0.13)', borderRadius: 2,
            boxShadow: '0 14px 36px rgba(42,31,18,0.09)', padding: 4, minWidth: 162,
          }}>
            <div style={{ padding: '7px 12px', fontSize: 13, color: C.stone, fontFamily: FONT.sans }}>编辑触发词</div>
            <div style={{
              padding: '7px 12px', fontSize: 13, fontFamily: FONT.sans, fontWeight: 600,
              color: clickDel ? C.ivory : C.maple,
              background: clickDel ? C.maple : 'rgba(196,92,28,0.08)', borderRadius: 1,
            }}>删除箭头</div>
          </div>
        )}
      </>
    );
  }
  if (idx === 1) {
    // ② 循环保温计数器
    const v1 = interpolate(local, [4, 34], [0, 2.0], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const v2 = interpolate(local, [8, 38], [0, 1.2], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const b = makeBezier(440, 685, 1480, 685);
    return (
      <>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 315, display: 'flex', justifyContent: 'center', gap: 140 }}>
          {[['codex · 热态', v1], ['dsh · 热态', v2]].map(([v, val]) => (
            <div key={v as string} style={{ textAlign: 'center' }}>
              <div style={{ fontFamily: FONT.mono, fontSize: 20, color: C.ash, letterSpacing: '0.1em', marginBottom: 8 }}>{v}</div>
              <div style={{ fontFamily: FONT.mono, fontWeight: 600, fontSize: 116, color: C.ink, fontVariantNumeric: 'tabular-nums' }}>
                {(val as number).toFixed(1)}<span style={{ fontSize: 44, color: C.ash }}>s / 回合</span>
              </div>
            </div>
          ))}
        </div>
        <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
          <Ribbon b={b} progress={interpolate(local, [0, 40], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} maxW={3.6} trigger />
        </svg>
      </>
    );
  }
  if (idx === 2) {
    // ③ 推理流滚动
    const lines = ['▸ 审读第 4 节论据……', '▸ 对比前两轮意见', '… thinking', '▸ 检查引用一致性', '▸ 归纳新增建议 0 条', '… thinking', '▸ 准备结论'];
    const off = Math.floor(local / 2);
    const vis = Array.from({ length: 6 }).map((_, i) => lines[(off + i) % lines.length]);
    return (
      <div style={{ position: 'absolute', left: 600, top: 285, width: 720 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginBottom: 10, alignItems: 'center' }}>
          <span style={{ fontFamily: FONT.mono, fontSize: 15, color: C.amber, fontVariantNumeric: 'tabular-nums' }}>
            思考中 · 03:{String(12 + Math.floor(local / 20)).padStart(2, '0')}
          </span>
          <span style={{ fontFamily: FONT.mono, fontSize: 11, background: C.ink, color: C.ivory, padding: '2px 8px', borderRadius: 1 }}>MAX</span>
        </div>
        <div style={{
          background: C.inset, border: `1px solid ${C.hairline}`, borderRadius: 2, padding: '18px 22px',
          fontFamily: FONT.mono, fontSize: 16, lineHeight: 2.05, color: C.stone, height: 265, overflow: 'hidden',
          boxShadow: '0 12px 32px rgba(42,31,18,0.06)',
        }}>
          {vis.map((l, i) => <div key={i} style={{ opacity: 0.4 + i * 0.1 }}>{l}</div>)}
        </div>
      </div>
    );
  }
  if (idx === 3) {
    // ④ 写者锁快速失败（严格居中）
    const fail = interpolate(local, [6, 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const shake = local >= 18 && local < 34 ? Math.sin(local * 2.2) * 3.5 * (1 - (local - 18) / 16) : 0;
    return (
      <div style={{ position: 'absolute', inset: 0, transform: `translateX(${shake}px)` }}>
        <AgentNode x={960} y={425} label="接口文档自动生成 · demo" vendor="dsh" status={fail > 0.5 ? 'failed' : 'queued'} width={320} ports={false} scale={1.15} />
        {fail > 0.5 && (
          <div style={{
            position: 'absolute', left: '50%', top: 525, transform: 'translateX(-50%)',
            width: 470, background: 'rgba(196,92,28,0.09)', border: '1px solid rgba(196,92,28,0.38)', borderRadius: 2,
            padding: '13px 18px', display: 'flex', gap: 12, alignItems: 'center', justifyContent: 'center',
            opacity: fail,
          }}>
            <span style={{ fontFamily: FONT.mono, fontSize: 14, fontWeight: 700, color: C.maple, border: `1px solid ${C.maple}`, padding: '1px 6px', borderRadius: 2 }}>LOCK</span>
            <span style={{ fontFamily: FONT.sans, fontSize: 16.5, color: C.maple, fontWeight: 500 }}>该会话正在桌面版中打开——已快速失败</span>
          </div>
        )}
      </div>
    );
  }
  if (idx === 4) {
    // ⑤ 无人值守自动批准
    const stampIn = spring({ frame: local - 16, fps: 60, config: SPRING_POP, durationInFrames: 20 });
    return (
      <div style={{ position: 'absolute', left: '50%', top: 345, transform: 'translateX(-50%)' }}>
        <div style={{
          width: 620, background: C.card, border: `1px solid ${C.hairline}`, borderRadius: 2,
          boxShadow: '0 14px 36px rgba(42,31,18,0.09)', padding: '26px 30px', position: 'relative',
        }}>
          <div style={{ fontFamily: FONT.sans, fontSize: 20, color: C.ink, marginBottom: 18 }}>
            允许执行 <code style={{ fontFamily: FONT.mono, background: C.parchment, padding: '2px 8px', borderRadius: 2 }}>npm test</code>？
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <span style={{ border: `1px solid ${C.hairlineStrong}`, borderRadius: 2, padding: '7px 18px', fontSize: 14.5, color: C.stone }}>允许</span>
            <span style={{ border: `1px solid ${C.hairlineStrong}`, borderRadius: 2, padding: '7px 18px', fontSize: 14.5, color: C.stone }}>拒绝</span>
          </div>
          {stampIn > 0 && (
            <div style={{
              position: 'absolute', right: 26, top: 32, padding: '8px 20px',
              border: `3px solid ${C.maple}`, borderRadius: 4, color: C.maple,
              fontFamily: FONT.serif, fontWeight: 700, fontSize: 30, letterSpacing: '0.1em',
              transform: `scale(${1.3 - 0.3 * stampIn}) rotate(${-4 * stampIn}deg)`, opacity: stampIn,
            }}>自动批准</div>
          )}
        </div>
      </div>
    );
  }
  // ⑥ 按节点设推理档位（左 codex · medium 轻快扫光 vs 右 antigravity · max 强光晕慢扫光）
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 315, display: 'flex', justifyContent: 'center', gap: 220 }}>
      {[
        { label: '循环审阅节点', vendor: 'codex',       effort: 'effort: medium', strong: false, sweep: 52,  boost: 0.85 },
        { label: '重任务架构节点', vendor: 'antigravity', effort: 'strength: max',  strong: true,  sweep: 118, boost: 1.65 },
      ].map((n, i) => (
        <div key={i} style={{ textAlign: 'center' }}>
          <div style={{ position: 'relative', width: 280, height: 130 }}>
            <AgentNode x={140} y={65} label={n.label} vendor={n.vendor} status="running"
              width={255} ports={false} sweepPeriod={n.sweep} glowBoost={n.boost} scale={1.1} />
          </div>
          <div style={{
            marginTop: 22, display: 'inline-block',
            fontFamily: FONT.mono, fontSize: 19, fontWeight: n.strong ? 600 : 500,
            color: n.strong ? C.amber : C.ash,
            background: n.strong ? 'rgba(224,142,44,0.08)' : 'transparent',
            border: `1px solid ${n.strong ? C.amber : C.hairlineStrong}`, borderRadius: 2, padding: '6px 18px',
          }}>{n.effort}</div>
        </div>
      ))}
    </div>
  );
};

export const S9: React.FC = () => {
  const f = useCurrentFrame();

  if (f < A(6180)) {
    return (
      <div style={{ position: 'absolute', inset: 0 }}>
        <CanvasBg />
        <div style={{ position: 'absolute', left: 160, top: 96, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10 }}>
          07 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> DETAILS
        </div>
        <TrackIn at={0} dur={30} from={0.4} to={0.06}
          style={{ position: 'absolute', left: 0, right: 0, top: 430, textAlign: 'center', ...TYPE.H0, fontSize: 120, color: C.ink }}>
          细节里的魔鬼。
        </TrackIn>
      </div>
    );
  }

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
              width: 132, height: 74, background: C.card, border: `1px solid ${C.hairline}`, borderRadius: 2,
              boxShadow: '0 6px 24px rgba(42,31,18,0.055)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: FONT.mono, fontSize: 10, color: C.ash, padding: 6, textAlign: 'center',
            }}>{KICKS[i]}</div>
          ))}
        </div>
      </div>
    );
  }

  const cardIdx = CARD_STARTS.findIndex((s) => f >= s && f < s + CARD_DUR);
  if (cardIdx < 0) return <div style={{ position: 'absolute', inset: 0 }}><CanvasBg /></div>;
  const local = f - CARD_STARTS[cardIdx];
  const [dx, dy] = DIRS[cardIdx];
  const slideT = interpolate(local, [0, 12], [1, 0], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const tx = slideT * -dx * 1920, ty = slideT * -dy * 1080;

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      <div style={{ position: 'absolute', inset: 0, transform: `translate(${tx}px, ${ty}px)` }}>
        <CardBody idx={cardIdx} local={local} />
        <div style={{ position: 'absolute', left: 0, right: 0, top: 800, textAlign: 'center' }}>
          <div style={{ ...TYPE.H1, fontSize: 54, color: C.ink }}>{TITLES[cardIdx]}</div>
        </div>
        <div style={{ position: 'absolute', left: 160, top: 96, ...TYPE.KICKER, color: C.amber }}>
          {String(cardIdx + 1).padStart(2, '0')} // {KICKS[cardIdx]}
        </div>
      </div>
      {local < 2 && <div style={{ position: 'absolute', inset: 0, background: C.ivory, opacity: 0.1 }} />}
    </div>
  );
};
