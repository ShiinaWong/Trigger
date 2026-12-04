import React from 'react';
import { interpolate, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE, SPRING_POP } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { Toolbar, InputBar } from '../components/ui';
import { AgentNode } from '../components/AgentNode';
import { Ribbon, Comet, makeBezier, BezierPts } from '../components/Ribbon';
import { InkBleed, Typewriter } from '../components/text';
import { GRAPH_PAPER, STREAM_EDITOR } from '../data';

// S6 · 场景一 · 论文双审循环（绝对 f3840–4920 → 局部 0–1080）
const A = (abs: number) => abs - 3840;

const NODE_W = 200;
const pos = (id: string) => GRAPH_PAPER.nodes.find(n => n.id === id)!;

// 边贝塞尔缓存
function edgeBez(s: string, t: string, loopArc?: boolean): BezierPts {
  const a = pos(s), b = pos(t);
  if (loopArc) return makeBezier(a.x, a.y - 32, b.x, b.y - 32, true);
  return makeBezier(a.x + NODE_W / 2, a.y, b.x - NODE_W / 2, b.y);
}

// 每轮的相位驱动节点状态
const ROUNDS = [
  { start: A(4140), dur: 120 },
  { start: A(4260), dur: 60 },
  { start: A(4320), dur: 30 },
  { start: A(4350), dur: 30 },
];

export const S6: React.FC = () => {
  const f = useCurrentFrame();

  // ---------- 搭图（f0-240） ----------
  const nodeIn = (i: number) => spring({ frame: f - i * 6, fps: 60, config: SPRING_POP, durationInFrames: 30 });
  const edgeIn = (i: number) => interpolate(f - 60 - i * 10, [0, 18], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const typed = '写一篇关于多 agent 协作的短论文'.slice(0, Math.max(0, Math.floor((f - A(4080)) / 2)));
  const pressed = f >= A(4125);
  const running = f >= A(4130);

  // ---------- 循环轮次 ----------
  let roundIdx = -1, phase = 0;
  for (let i = 0; i < ROUNDS.length; i++) {
    const r = ROUNDS[i];
    if (f >= r.start && f < r.start + r.dur) { roundIdx = i; phase = (f - r.start) / r.dur; break; }
  }
  const roundsDone = ROUNDS.filter(r => f >= r.start + r.dur).length;
  const loopAlive = f < A(4740); // 断裂前

  const nodeStatus = (id: string): 'idle' | 'running' | 'done' => {
    if (!running) return 'idle';
    if (roundIdx < 0) {
      // 回合间隙：全部 done
      return roundsDone > 0 ? 'done' : 'idle';
    }
    if (id === 'A') return phase < 0.3 ? 'running' : 'done';
    if (id === 'B' || id === 'C') {
      if (phase < 0.4) return 'idle';
      const endAt = id === 'B' ? 0.62 : 0.7;
      return phase < endAt ? 'running' : 'done';
    }
    if (id === 'D') {
      if (phase < 0.7) return 'idle';
      return phase < 0.88 ? 'running' : 'done';
    }
    return 'idle';
  };

  const joinCount = (() => {
    if (roundIdx < 0 || phase < 0.4) return '0/2';
    if (phase < 0.62) return '0/2';
    if (phase < 0.7) return '1/2';
    return '2/2';
  })();

  const visits = 1 + roundsDone + (roundIdx >= 0 && phase < 0.3 ? 0 : 0);
  const aVisits = Math.max(1, roundsDone + (roundIdx >= 0 ? 1 : 0));

  // 彗星
  const comets: React.ReactNode[] = [];
  if (roundIdx >= 0) {
    const r = ROUNDS[roundIdx];
    const local = f - r.start;
    const cd = r.dur;
    if (phase >= 0.3 && phase < 0.45) {
      const t = (phase - 0.3) / 0.15;
      comets.push(<Comet key="cab" b={edgeBez('A', 'B')} t={t} />);
      comets.push(<Comet key="cac" b={edgeBez('A', 'C')} t={t} />);
    }
    if (phase >= 0.62 && phase < 0.7 && roundIdx === 0) {
      comets.push(<Comet key="cbd" b={edgeBez('B', 'D')} t={(phase - 0.62) / 0.08} />);
    }
    if (phase >= 0.7 && phase < 0.78) {
      comets.push(<Comet key="ccd" b={edgeBez('C', 'D')} t={(phase - 0.7) / 0.08} />);
    }
    if (phase >= 0.88 && loopAlive) {
      const t = Math.min(1, (phase - 0.88) / 0.12);
      comets.push(<Comet key="cda" b={edgeBez('D', 'A', true)} t={t} size={5} />);
    }
  }

  // ---------- 镜头 ----------
  // f4380-4440 推向 D；S6-3 保持 2.6；f4680-4740 拉回
  const pushIn = interpolate(f, [A(4380), A(4440)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const pullOut = interpolate(f, [A(4680), A(4740)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const zoom = pushIn * (1 - pullOut);
  const camScale = interpolate(zoom, [0, 1], [1.03, 2.6]);
  const D = pos('D');
  const camX = interpolate(zoom, [0, 1], [0, -(D.x - 960) * 2.6]);
  const camY = interpolate(zoom, [0, 1], [0, -(D.y - 540) * 2.6 + 40]);

  // ---------- 总编辑推理流 ----------
  const tailChars = Math.max(0, Math.floor((f - A(4500)) / 1.5));
  const breakTyped = f >= A(4580);
  // break 大字脱离
  const detach = spring({ frame: f - A(4610), fps: 60, config: SPRING_POP, durationInFrames: 22 });
  const dimBg = interpolate(f, [A(4610), A(4680)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
    * (1 - interpolate(f, [A(4680), A(4740)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));

  // ---------- 回环断裂 ----------
  const breakGap = interpolate(f, [A(4740), A(4780)], [0, 0.5], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const loopGhost = f >= A(4780) ? 0.2 : 1;
  // D→E 点亮
  const deLight = interpolate(f, [A(4750), A(4765)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const eRun = f >= A(4760) && f < A(4790) + 30;
  const eDone = f >= A(4790);

  const showUI = zoom < 0.4;

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      {showUI && <Toolbar runStatus={eDone ? 'done' : running ? 'running' : 'idle'} pressRun={f >= A(4125) && f < A(4133)} />}
      {showUI && <InputBar text={typed} focused={f >= A(4080) && f < A(4130)} cursor={f >= A(4080) && f < A(4130)} />}

      {/* KICKER */}
      <div style={{ position: 'absolute', left: 160, top: 130, ...TYPE.KICKER, color: C.maple, display: 'flex', alignItems: 'center', gap: 10, zIndex: 25, opacity: showUI ? 1 : 0 }}>
        04 <span style={{ width: 1, height: 12, background: C.hairlineStrong }} /> 场景一 · 论文双审循环
      </div>

      <World scale={camScale} x={camX} y={camY}>
        {/* 背景压暗层（S6-3） */}
        <div style={{
          position: 'absolute', inset: 0,
          filter: `blur(${dimBg * 12}px) brightness(${1 - dimBg * 0.3})`,
        }}>
          {/* 边 */}
          <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
            {GRAPH_PAPER.edges.map((e, i) => {
              const isLoop = !!e.loopArc;
              const isDE = e.s === 'D' && e.t === 'E';
              const b = edgeBez(e.s, e.t, e.loopArc);
              const trig = e.on.startsWith('trigger');
              let color: 'amber' | 'grey' | 'maple' = trig ? 'amber' : 'grey';
              let opacity = isLoop ? loopGhost : 0.85;
              if (isDE && deLight > 0) { color = 'amber'; opacity = 0.4 + deLight * 0.6; }
              if (isDE && deLight === 0) { color = 'grey'; opacity = 0.5; }
              return (
                <g key={i}>
                  <Ribbon b={b} progress={edgeIn(i)} maxW={2.8} color={color} trigger={trig && (!isLoop || loopAlive)}
                    gap={isLoop ? breakGap : 0} opacity={opacity} glow={trig || isDE} />
                  {/* 边标签 */}
                  {edgeIn(i) >= 1 && trig && (
                    <text x={(b.p0[0] + b.p3[0]) / 2} y={(b.p0[1] + b.p3[1]) / 2 + (isLoop ? -260 : -14)}
                      textAnchor="middle" fill={C.stone} fontSize={13} fontFamily={FONT.mono} opacity={isLoop ? loopGhost : 1}>
                      {e.on}
                    </text>
                  )}
                </g>
              );
            })}
            {comets}
            {deLight > 0 && f >= A(4750) && f < A(4790) && (
              <Comet b={edgeBez('D', 'E')} t={interpolate(f, [A(4750), A(4775)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
            )}
          </svg>

          {/* 节点 */}
          {GRAPH_PAPER.nodes.map((n, i) => {
            const st = n.id === 'E' ? (eDone ? 'done' : eRun ? 'running' : 'idle') : nodeStatus(n.id);
            const chip = n.id === 'D' && roundIdx >= 0 && phase >= 0.88 && loopAlive ? '⚡needs-revision' : undefined;
            return (
              <AgentNode key={n.id} x={n.x} y={n.y} label={n.label} vendor={n.vendor}
                start={n.start} join={!!n.join} joinCount={n.join ? joinCount : undefined}
                status={st} chip={chip}
                visits={n.id === 'A' ? aVisits : undefined}
                scale={nodeIn(i)} opacity={nodeIn(i)}
                tail={n.id === 'D' && zoom > 0.5 ? STREAM_EDITOR : undefined}
                tailChars={tailChars}
                tailHeight={n.id === 'D' && zoom > 0.5 ? interpolate(zoom, [0.5, 1], [0, 150], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 0}
              />
            );
          })}
        </div>

        {/* H2 底部说明（第 1 轮时） */}
        {f >= A(4140) && f < A(4440) && zoom < 0.5 && (
          <InkBleed text="B、C 并行审 → D 等两人到齐再裁决 → 有料就打回重写" at={A(4140)} stagger={1}
            style={{ position: 'absolute', left: 0, right: 0, top: 930, textAlign: 'center', ...TYPE.H2, fontSize: 28, color: C.stone }} />
        )}
      </World>

      {/* 大字轮次 */}
      {[
        { at: A(4140), t: '一轮。', left: true },
        { at: A(4260), t: '两轮。', left: false },
        { at: A(4320), t: '三轮。', left: true },
      ].map((w, i) => {
        const age = f - w.at;
        if (age < 0 || age > 90) return null;
        return (
          <div key={i} style={{
            position: 'absolute', top: 200, ...(w.left ? { left: 140 } : { right: 140 }),
            ...TYPE.H0, fontSize: 110, color: C.ink,
            opacity: interpolate(age, [0, 8, 70, 90], [0, 1, 1, 0], { extrapolateRight: 'clamp' }),
            transform: `scale(${interpolate(age, [0, 10], [1.12, 1], { easing: EASE_OUT, extrapolateRight: 'clamp' })})`,
          }}>{w.t}</div>
        );
      })}

      {/* H1 引子 */}
      {f >= A(3860) && f < A(4080) && (
        <InkBleed text="让 agent 互相挑刺——" at={A(3860)} accent="互相挑刺"
          style={{ position: 'absolute', left: 0, right: 0, top: 930, textAlign: 'center', ...TYPE.H1, fontSize: 56, color: C.ink }} />
      )}

      {/* [[trigger:break]] 脱离大字 */}
      {f >= A(4610) && f < A(4740) && (
        <div style={{
          position: 'absolute', left: 0, right: 0, top: 420, textAlign: 'center',
          transform: `scale(${1.4 - 0.4 * detach})`, opacity: detach,
        }}>
          <span style={{
            fontFamily: FONT.mono, fontWeight: 600, fontSize: 96, color: C.maple,
            textShadow: f - A(4610) < 6
              ? '2px 0 0 rgba(255,0,0,0.5), -2px 0 0 rgba(0,120,255,0.5), 0 0 12px rgba(224,142,44,0.6)'
              : '0 0 12px rgba(224,142,44,0.6)',
          }}>[[trigger:break]]</span>
          {f >= A(4630) && (
            <InkBleed text="处在循环里的节点，会被自动教会这个词。" at={A(4630)}
              style={{ marginTop: 36, ...TYPE.H2, fontSize: 30, color: C.stone }} />
          )}
        </div>
      )}

      {/* S6-4 收尾文案 */}
      {f >= A(4760) && (
        <InkBleed text="不用写终止条件。" at={A(4760)}
          style={{ position: 'absolute', left: 0, right: 0, top: 210, textAlign: 'center', ...TYPE.H0, fontSize: 96, color: C.ink }} />
      )}
      {f >= A(4830) && (
        <InkBleed text="它们觉得已经磨不出新东西了，就自己跳出循环。" at={A(4830)}
          style={{ position: 'absolute', left: 0, right: 0, top: 940, textAlign: 'center', ...TYPE.H2, fontSize: 30, color: C.stone }} />
      )}
    </div>
  );
};
