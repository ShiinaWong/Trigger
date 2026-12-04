import React from 'react';
import { interpolate, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE, SPRING_SOFT, SPRING_POP } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { Toolbar, InputBar, Sidebar, DesktopWindow } from '../components/ui';
import { AgentNode } from '../components/AgentNode';
import { InkBleed, Typewriter } from '../components/text';
import { Ribbon, Comet, makeBezier } from '../components/Ribbon';
import { STREAM_PAYMENT } from '../data';

// S5 · 同一个会话，两个窗口（绝对 f3240–3840 → 局部 0–600）
const A = (abs: number) => abs - 3240;

const CARD_TITLE = '重构支付模块的重试逻辑';

export const S5: React.FC = () => {
  const f = useCurrentFrame();

  // ---------- S5-1：拖进画布 ----------
  // 镜头：开场 1.7 倍对准侧栏 → f60-120 拉回 1.0
  const camScale = interpolate(f, [A(3300), A(3360)], [1.7, 1.0], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const camX = interpolate(camScale, [1, 1.7], [0, 420], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const camY = interpolate(camScale, [1, 1.7], [0, -160], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const hovering = f >= A(3240) && f < A(3280);
  const lifting = f >= A(3280) && f < A(3300);
  const flyT = interpolate(f, [A(3300), A(3360)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const morphT = interpolate(f, [A(3360), A(3390)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const settle = spring({ frame: f - A(3390), fps: 60, config: SPRING_SOFT, durationInFrames: 30 });

  // 卡片位置：侧栏 (135, 210) → 画布 (900, 470)，考虑镜头缩放后视觉近似即可
  const cardX = interpolate(flyT, [0, 1], [200, 900]);
  const cardY = interpolate(flyT, [0, 1], [210, 470]) - Math.sin(Math.PI * flyT) * 160;
  const dragging = flyT > 0 && flyT < 1;

  // ---------- S5-2：分屏 ----------
  const splitIn = interpolate(f, [A(3480), A(3500)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const streamChars = Math.floor(Math.max(0, f - A(3520)) / 2);
  const cometB = makeBezier(760, 700, 1160, 700);
  const cometCycle = ((f - A(3520)) % 90) / 90;

  // ---------- S5-3：不是 hack ----------
  const ph3 = f >= A(3720);
  const strike = (at: number) => interpolate(f - at, [8, 20], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const lines3 = [
    { t: '不是截图识别', at: A(3720) },
    { t: '不是剪贴板 hack', at: A(3750) },
    { t: '不是平行宇宙的会话副本', at: A(3780) },
  ];
  const finalIn = interpolate(f - A(3810), [0, 20], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const inPh1 = f < A(3480);

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <CanvasBg />
      {/* -------- 阶段一：完整 UI -------- */}
      {inPh1 && (
        <>
          <Toolbar />
          <InputBar />
          <Sidebar highlight={hovering || lifting || dragging ? CARD_TITLE : undefined} borrowed={morphT > 0 ? CARD_TITLE : undefined} />
        </>
      )}

      <World scale={inPh1 ? camScale : 1} x={inPh1 ? camX : 0} y={inPh1 ? camY : 0}>
        {/* 拖拽中的卡片 / 变形中的节点 */}
        {inPh1 && (lifting || dragging || morphT > 0) && morphT < 1 && (
          <div style={{
            position: 'absolute', left: cardX, top: cardY,
            transform: `translate(-50%,-50%) rotate(${dragging ? -1.5 : 0}deg) scale(${lifting || dragging ? 1.04 : 1})`,
            width: interpolate(morphT, [0, 1], [232, 200]),
            background: C.card, border: `1px solid ${C.nodeLine}`, borderRadius: 2,
            boxShadow: dragging ? '0 12px 32px rgba(42,31,18,0.12)' : '0 6px 24px rgba(42,31,18,0.055)',
            padding: '8px 10px', zIndex: 30,
          }}>
            <span style={{
              fontSize: 12.5, color: C.ink, display: 'block',
              fontFamily: morphT > 0.5 ? FONT.serif : FONT.sans, fontWeight: morphT > 0.5 ? 600 : 400,
            }}>{CARD_TITLE}</span>
            {morphT < 0.5 && <span style={{ fontFamily: FONT.mono, fontSize: 9.5, color: C.ash }}>2小时前</span>}
            {morphT > 0.3 && (
              <div style={{ display: 'flex', gap: 5, marginTop: 4, opacity: morphT }}>
                <span style={{ fontFamily: FONT.mono, fontSize: 8.5, color: C.ash, border: `1px solid ${C.hairline}`, borderRadius: 1, padding: '1px 4px' }}>DEVIN</span>
              </div>
            )}
          </div>
        )}
        {/* 落定后的节点 */}
        {inPh1 && morphT >= 1 && (
          <AgentNode x={900} y={470 - 4 + 4 * settle} label={CARD_TITLE} vendor="devin" status="idle" />
        )}

        {/* S5-1 文案 */}
        {f >= A(3300) && f < A(3480) && (
          <>
            <InkBleed text="你亲手养的会话，拖进画布就能编排。" at={A(3300)} accent="拖进画布"
              style={{ position: 'absolute', right: 120, top: 180, textAlign: 'right', ...TYPE.H1, fontSize: 52, color: C.ink, width: 900 }} />
            <InkBleed text="上下文、记忆，全部继承。" at={A(3380)}
              style={{ position: 'absolute', right: 120, top: 260, textAlign: 'right', ...TYPE.H2, fontSize: 28, color: C.ash }} />
          </>
        )}
      </World>

      {/* -------- 阶段二：分屏双窗 -------- */}
      {f >= A(3480) && !ph3 && (
        <div style={{ position: 'absolute', inset: 0 }}>
          {/* 分割线 */}
          <div style={{
            position: 'absolute', left: 960, top: 0, width: 1,
            height: `${splitIn * 100}%`, background: C.hairlineStrong,
          }} />
          {/* 左：Trigger 节点运行态 */}
          <div style={{ position: 'absolute', left: 0, top: 0, width: 960, bottom: 0, overflow: 'hidden' }}>
            <div style={{ transform: 'scale(1.4) translate(140px, 100px)' }}>
              <AgentNode x={300} y={320} label={CARD_TITLE} vendor="devin" status="running"
                tail={STREAM_PAYMENT} tailChars={streamChars} tailHeight={150} width={240} />
            </div>
          </div>
          {/* 右：桌面版窗口 */}
          <DesktopWindow x={1440} y={590} w={820} h={720} title="devin · 桌面版" vendor="devin">
            <div style={{ display: 'flex', height: '100%' }}>
              {/* 会话列表 */}
              <div style={{ width: 230, borderRight: `1px solid ${C.hairline}`, padding: 10 }}>
                {/* 新会话滑入 */}
                {f >= A(3620) && (
                  <div style={{
                    transform: `translateY(${interpolate(f - A(3620), [0, 20], [-20, 0], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}px)`,
                    opacity: interpolate(f - A(3620), [0, 20], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
                    background: 'rgba(224,142,44,0.1)', borderRadius: 2, padding: '7px 9px', marginBottom: 6,
                  }}>
                    <div style={{ fontSize: 12, color: C.ink }}>Trigger 创建 · 落地页文案迭代</div>
                    <div style={{ fontFamily: FONT.mono, fontSize: 9, color: C.ash, marginTop: 2 }}>刚刚</div>
                  </div>
                )}
                <div style={{ background: C.inset, boxShadow: `inset 2px 0 0 ${C.maple}`, borderRadius: 2, padding: '7px 9px' }}>
                  <div style={{ fontSize: 12, color: C.ink }}>{CARD_TITLE}</div>
                  <div style={{ fontFamily: FONT.mono, fontSize: 9, color: C.ash, marginTop: 2 }}>2小时前</div>
                </div>
              </div>
              {/* 对话区：同步流式 */}
              <div style={{ flex: 1, padding: 16, fontFamily: FONT.mono, fontSize: 12.5, lineHeight: 1.8, color: C.stone, whiteSpace: 'pre-wrap' }}>
                {STREAM_PAYMENT.slice(0, streamChars)}
                <span style={{ display: 'inline-block', width: 2, height: 13, background: C.amber, verticalAlign: -2, opacity: Math.floor(f / 15) % 2 ? 1 : 0.2 }} />
              </div>
            </div>
          </DesktopWindow>
          {/* 同步彗星 */}
          {f >= A(3520) && (
            <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
              <Ribbon b={cometB} progress={1} maxW={1.6} opacity={0.5} />
              <Comet b={cometB} t={cometCycle} size={3.5} />
            </svg>
          )}
          {/* 文案 */}
          {f >= A(3500) && (
            <InkBleed text="同一个会话，两个窗口。" at={A(3500)} accent="两个窗口"
              style={{ position: 'absolute', left: 0, right: 0, top: 80, textAlign: 'center', ...TYPE.H0, fontSize: 84, color: C.ink }} />
          )}
          {f >= A(3630) && (
            <InkBleed text="Trigger 创建的会话，下一秒就出现在桌面版列表里。" at={A(3630)}
              style={{ position: 'absolute', left: 0, right: 0, bottom: 60, textAlign: 'center', ...TYPE.H2, fontSize: 28, color: C.stone }} />
          )}
        </div>
      )}

      {/* -------- 阶段三：不是 hack -------- */}
      {ph3 && (
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(250,247,241,0.6)' }}>
          {lines3.map((l, i) => {
            const s = strike(l.at);
            const vis = interpolate(f - l.at, [0, 6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
            const gone = finalIn;
            return (
              <div key={i} style={{
                position: 'absolute', left: 0, right: 0, top: 380 + i * 90, textAlign: 'center',
                opacity: vis * (1 - gone),
                transform: `translateY(${-30 * gone}px)`,
              }}>
                <span style={{ ...TYPE.H1, fontSize: 58, color: C.stone, position: 'relative', display: 'inline-block' }}>
                  {l.t}
                  <span style={{
                    position: 'absolute', left: 0, top: '55%', height: 3, width: `${s * 100}%`,
                    background: C.maple,
                  }} />
                </span>
              </div>
            );
          })}
          {finalIn > 0 && (
            <div style={{
              position: 'absolute', left: 0, right: 0, top: 500, textAlign: 'center',
              fontFamily: FONT.mono, fontWeight: 600, fontSize: 64, color: C.ink,
              opacity: finalIn, transform: `scale(${0.9 + 0.1 * finalIn})`,
            }}>
              借用 <span style={{ color: C.maple }}>→</span> 编排 <span style={{ color: C.maple }}>→</span> 归还
            </div>
          )}
        </div>
      )}
    </div>
  );
};
