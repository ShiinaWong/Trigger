import React from 'react';
import { interpolate, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE, SPRING_SOFT } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { World } from '../components/World';
import { Toolbar, InputBar, Sidebar, MiniMap, DesktopWindow } from '../components/ui';
import { AgentNode } from '../components/AgentNode';
import { InkBleed } from '../components/text';
import { Ribbon, Comet, makeBezier } from '../components/Ribbon';
import { STREAM_PAYMENT } from '../data';

// S5 · 同一个会话，两个窗口（绝对 f3240–3840 → 局部 0–600）
const A = (abs: number) => abs - 3240;

const CARD_TITLE = '重构支付模块的重试逻辑';

export const S5: React.FC = () => {
  const f = useCurrentFrame();

  // ---------- S5-1：拖进画布 ----------
  const camScale = interpolate(f, [A(3300), A(3360)], [1.65, 1.0], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const camX = interpolate(camScale, [1, 1.65], [0, 390], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const camY = interpolate(camScale, [1, 1.65], [0, -140], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const hovering = f >= A(3240) && f < A(3280);
  const lifting = f >= A(3280) && f < A(3300);
  const flyT = interpolate(f, [A(3300), A(3360)], [0, 1], { easing: EASE_INOUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const morphT = interpolate(f, [A(3360), A(3390)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const settle = spring({ frame: f - A(3390), fps: 60, config: SPRING_SOFT, durationInFrames: 30 });

  const cardX = interpolate(flyT, [0, 1], [155, 900]);
  const cardY = interpolate(flyT, [0, 1], [190, 470]) - Math.sin(Math.PI * flyT) * 150;
  const dragging = flyT > 0 && flyT < 1;

  // ---------- S5-2：分屏 ----------
  const splitIn = interpolate(f, [A(3480), A(3500)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const streamChars = Math.floor(Math.max(0, f - A(3520)) / 2);
  const cometB = makeBezier(645, 495, 1045, 495);
  const cometCycle = ((f - A(3520)) % 75) / 75;

  // ---------- S5-3：不是 hack ----------
  const ph3 = f >= A(3720);
  const strike = (at: number) => interpolate(f - at, [8, 20], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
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
      {/* -------- 阶段一：完整 1:1 Trigger UI（含四厂商侧栏 + 右下小地图） -------- */}
      {inPh1 && (
        <>
          <Toolbar />
          <InputBar />
          <Sidebar highlight={hovering || lifting || dragging ? CARD_TITLE : undefined} borrowed={morphT > 0 ? CARD_TITLE : undefined} />
          <MiniMap nodes={morphT >= 0.5 ? [{ x: 0.48, y: 0.46, active: true }] : []} />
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
      </World>

      {/* S5-1 文案置于 World 之外（屏幕空间固定定位，不受镜头 1.65× 缩放与平移影响，绝不撞顶栏/越界） */}
      {inPh1 && f >= A(3300) && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 25, pointerEvents: 'none' }}>
          <InkBleed text="你亲手养的会话，拖进画布就能编排。" at={A(3300)} accent="拖进画布"
            style={{ position: 'absolute', right: 110, top: 175, textAlign: 'right', ...TYPE.H1, fontSize: 52, color: C.ink, width: 980 }} />
          <InkBleed text="上下文、记忆，全部继承。" at={A(3380)}
            style={{ position: 'absolute', right: 110, top: 258, textAlign: 'right', ...TYPE.H2, fontSize: 28, color: C.ash }} />
        </div>
      )}

      {/* -------- 阶段二：分屏双窗（严格标题/内容/底栏三段分离，零遮挡） -------- */}
      {f >= A(3480) && !ph3 && (
        <div style={{ position: 'absolute', inset: 0 }}>
          {/* 竖向分割线（从标题带下方起始，保持顶部标题干净） */}
          <div style={{
            position: 'absolute', left: 960, top: 210, width: 1,
            height: `${splitIn * 635}px`, background: C.hairlineStrong,
          }} />

          {/* 左：Trigger 运行态节点 + 推理流尾巴（精确居中左半屏 y=515） */}
          <div style={{ position: 'absolute', left: 0, top: 210, width: 960, height: 635, overflow: 'hidden' }}>
            <div style={{
              position: 'absolute', left: 465, top: 295,
              transform: 'scale(1.32)', transformOrigin: 'center center',
            }}>
              <AgentNode x={0} y={0} label={CARD_TITLE} vendor="devin" status="running"
                tail={STREAM_PAYMENT} tailChars={streamChars} tailHeight={165} width={250} />
            </div>
          </div>

          {/* 右：通用「桌面版」窗口（y = 250..820，完全低于顶部 H0 且高于底部 H2） */}
          <DesktopWindow x={1440} y={535} w={790} h={570} title="devin · 桌面版" vendor="devin">
            <div style={{ display: 'flex', height: '100%' }}>
              {/* 左侧会话列表 */}
              <div style={{ width: 235, borderRight: `1px solid ${C.hairline}`, padding: 10 }}>
                {f >= A(3620) && (
                  <div style={{
                    transform: `translateY(${interpolate(f - A(3620), [0, 20], [-20, 0], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}px)`,
                    opacity: interpolate(f - A(3620), [0, 20], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }),
                    background: 'rgba(224,142,44,0.12)', borderRadius: 2, padding: '8px 9px', marginBottom: 6,
                  }}>
                    <div style={{ fontSize: 12.5, color: C.ink, fontWeight: 500 }}>Trigger 创建 · 落地页文案迭代</div>
                    <div style={{ fontFamily: FONT.mono, fontSize: 9.5, color: C.amber, marginTop: 2 }}>刚刚</div>
                  </div>
                )}
                <div style={{ background: C.inset, boxShadow: `inset 2px 0 0 ${C.maple}`, borderRadius: 2, padding: '8px 9px' }}>
                  <div style={{ fontSize: 12.5, color: C.ink }}>{CARD_TITLE}</div>
                  <div style={{ fontFamily: FONT.mono, fontSize: 9.5, color: C.ash, marginTop: 2 }}>2小时前</div>
                </div>
              </div>
              {/* 右侧对话区：逐字同帧同步流出 */}
              <div style={{ flex: 1, padding: 18, fontFamily: FONT.mono, fontSize: 13.5, lineHeight: 1.85, color: C.stone, whiteSpace: 'pre-wrap' }}>
                {STREAM_PAYMENT.slice(0, streamChars)}
                <span style={{ display: 'inline-block', width: 2, height: 14, background: C.amber, verticalAlign: -2, opacity: Math.floor(f / 15) % 2 ? 1 : 0.2 }} />
              </div>
            </div>
          </DesktopWindow>

          {/* 跨分割线同步细光带 + 彗星 */}
          {f >= A(3520) && (
            <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
              <Ribbon b={cometB} progress={1} maxW={1.8} opacity={0.55} />
              <Comet b={cometB} t={cometCycle} size={3.6} />
            </svg>
          )}

          {/* 顶部独立标题带 */}
          {f >= A(3500) && (
            <InkBleed text="同一个会话，两个窗口。" at={A(3500)} accent="两个窗口"
              style={{ position: 'absolute', left: 0, right: 0, top: 76, textAlign: 'center', ...TYPE.H0, fontSize: 78, color: C.ink }} />
          )}
          {/* 底部说明（严守 120px 安全区） */}
          {f >= A(3630) && (
            <InkBleed text="Trigger 创建的会话，下一秒就出现在桌面版列表里。" at={A(3630)}
              style={{ position: 'absolute', left: 0, right: 0, top: 880, textAlign: 'center', ...TYPE.H2, fontSize: 28, color: C.stone }} />
          )}
        </div>
      )}

      {/* -------- 阶段三：不是 hack -------- */}
      {ph3 && (
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(250,247,241,0.68)' }}>
          {lines3.map((l, i) => {
            const s = strike(l.at);
            const vis = interpolate(f - l.at, [0, 6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
            const gone = finalIn;
            return (
              <div key={i} style={{
                position: 'absolute', left: 0, right: 0, top: 365 + i * 92, textAlign: 'center',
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
              position: 'absolute', left: 0, right: 0, top: 485, textAlign: 'center',
              fontFamily: FONT.mono, fontWeight: 600, fontSize: 64, color: C.ink,
              opacity: finalIn, transform: `scale(${0.92 + 0.08 * finalIn})`,
            }}>
              借用 <span style={{ color: C.maple }}>→</span> 编排 <span style={{ color: C.maple }}>→</span> 归还
            </div>
          )}
        </div>
      )}
    </div>
  );
};
