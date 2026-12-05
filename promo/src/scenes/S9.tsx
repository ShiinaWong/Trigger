import React from 'react';
import { interpolate, random, useCurrentFrame, spring } from 'remotion';
import { C, EASE_OUT, EASE_INOUT, FONT, TYPE, SPRING_POP } from '../tokens';
import { CanvasBg } from '../components/CanvasBg';
import { AgentNode } from '../components/AgentNode';
import { Ribbon, Comet, makeBezier } from '../components/Ribbon';
import { TrackIn } from '../components/text';

// S9 · 细节里的魔鬼 · 快切（v2.1：全部 6 卡升级为高密度微距舞台框，占屏 ~60% 消除空洞感，绝对 f6120–6600 → 局部 0–480）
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
const STAGE_BADGES = [
  'CANVAS // ON_EDGE_CONTEXT_MENU',
  'PROTOCOL // PERSISTENT STDIO',
  'STREAM // ITEM/REASONING/TEXTDELTA',
  'OWNERSHIP // SINGLE-WRITER LOCK',
  'POLICY // AUTO-APPROVE PERMISSIONS',
  'CONFIG // EFFORT & STRENGTH MATRIX',
];

// 统一的微距工程舞台框（1320×520，带点阵底、技术顶栏与状态胶囊，大幅拉升每张卡的信息密度与质感）
const MacroStage: React.FC<{ badge: string; rightTag: string; rightColor?: string; children: React.ReactNode }> = ({
  badge, rightTag, rightColor = C.celadon, children,
}) => (
  <div style={{
    position: 'absolute', left: 300, top: 185, width: 1320, height: 530,
    background: 'rgba(250,247,241,0.92)',
    border: `1px solid ${C.hairlineStrong}`,
    borderRadius: 4,
    boxShadow: '0 24px 60px rgba(42,31,18,0.085), inset 0 1px 0 rgba(255,255,255,0.7)',
    overflow: 'hidden',
    backgroundImage: 'radial-gradient(rgba(42,34,26,0.09) 0.75px, transparent 0.75px)',
    backgroundSize: '24px 24px',
  }}>
    {/* 舞台顶栏 */}
    <div style={{
      height: 44, padding: '0 22px',
      background: 'rgba(245,240,230,0.9)',
      borderBottom: `1px solid ${C.hairline}`,
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ width: 7, height: 7, borderRadius: 999, background: C.amber }} />
        <span style={{ fontFamily: FONT.mono, fontSize: 12, letterSpacing: '0.14em', color: C.stone }}>{badge}</span>
      </div>
      <span style={{
        fontFamily: FONT.mono, fontSize: 11, fontWeight: 600, letterSpacing: '0.1em',
        color: rightColor, border: `1px solid ${rightColor}`, borderRadius: 2, padding: '2px 10px',
        background: 'rgba(250,247,241,0.75)',
      }}>{rightTag}</span>
    </div>
    {/* 内容画布区（1320×486） */}
    <div style={{ position: 'relative', width: 1320, height: 486 }}>{children}</div>
  </div>
);

const CardBody: React.FC<{ idx: number; local: number }> = ({ idx, local }) => {
  if (idx === 0) {
    // ① 右键删除：双节点微距图 + 3× 粗光带 + 右键菜单 + 48 粒子溶解 + 状态提示
    const b = makeBezier(345, 240, 975, 240);
    const menuIn = spring({ frame: local - 8, fps: 60, config: SPRING_POP, durationInFrames: 16 });
    const clickDel = local >= 26 && local < 34;
    const dissolve = interpolate(local, [34, 54], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (
      <MacroStage badge={STAGE_BADGES[0]} rightTag={dissolve > 0.3 ? 'EDGE DELETED' : 'EDGE SELECTED'} rightColor={dissolve > 0.3 ? C.maple : C.amber}>
        <svg width={1320} height={486} style={{ position: 'absolute', inset: 0 }}>
          {dissolve < 1 && <Ribbon b={b} maxW={9} trigger opacity={1 - dissolve} />}
          {dissolve < 1 && (
            <text x={660} y={206} textAnchor="middle" fill={C.stone} fontSize={15} fontFamily={FONT.mono} opacity={1 - dissolve}>
              trigger:revise
            </text>
          )}
          {dissolve > 0 && Array.from({ length: 48 }).map((_, i) => {
            const t = (i + 0.5) / 48;
            const cx = 345 + 630 * t;
            const cy = 240;
            return (
              <circle key={i} cx={cx + (random(`dx${i}`) - 0.5) * 140 * dissolve} cy={cy + (random(`dy${i}`) - 0.5) * 130 * dissolve}
                r={3.5} fill={i % 3 === 0 ? C.maple : C.amber} opacity={(1 - dissolve) * 0.9} />
            );
          })}
        </svg>
        <AgentNode x={215} y={240} label="审阅" vendor="codex" status="done" width={235} scale={1.12} />
        <AgentNode x={1105} y={240} label="行业调研" vendor="antigravity" start status="idle" width={235} scale={1.12} />
        {menuIn > 0 && dissolve === 0 && (
          <div style={{
            position: 'absolute', left: 690, top: 235,
            transform: `scale(${menuIn}) translateY(${(1 - menuIn) * 4}px)`, transformOrigin: 'top left',
            background: 'rgba(252,249,243,0.98)', border: '1px solid rgba(34,29,24,0.16)', borderRadius: 3,
            boxShadow: '0 16px 38px rgba(42,31,18,0.13)', padding: 5, width: 210,
          }}>
            <div style={{ padding: '8px 12px', fontSize: 13.5, color: C.stone, fontFamily: FONT.sans, display: 'flex', justifyContent: 'space-between' }}>
              <span>编辑触发词</span><span style={{ fontFamily: FONT.mono, fontSize: 11, color: C.ash }}>E</span>
            </div>
            <div style={{ padding: '8px 12px', fontSize: 13.5, color: C.stone, fontFamily: FONT.sans, borderBottom: `1px solid ${C.hairline}` }}>
              切换 complete / trigger
            </div>
            <div style={{
              marginTop: 3, padding: '8px 12px', fontSize: 13.5, fontFamily: FONT.sans, fontWeight: 600,
              color: clickDel ? C.ivory : C.maple,
              background: clickDel ? C.maple : 'rgba(196,92,28,0.1)', borderRadius: 2,
              display: 'flex', justifyContent: 'space-between',
            }}>
              <span>删除箭头</span><span style={{ fontFamily: FONT.mono, fontSize: 11 }}>Del</span>
            </div>
          </div>
        )}
        {dissolve > 0.35 && (
          <div style={{
            position: 'absolute', left: '50%', bottom: 42, transform: 'translateX(-50%)',
            background: C.ink, color: C.ivory, fontFamily: FONT.mono, fontSize: 13,
            padding: '7px 18px', borderRadius: 2, opacity: Math.min(1, (dissolve - 0.35) * 3),
          }}>✓ 已移除回环连线 · 画布自动持久化</div>
        )}
      </MacroStage>
    );
  }
  if (idx === 1) {
    // ② 循环保温：双巨大计时器 + 冷启动 83s vs 保温 2.0s/1.2s 对比条 + 复用连接双彗星
    const v1 = interpolate(local, [4, 32], [0, 2.0], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const v2 = interpolate(local, [8, 36], [0, 1.2], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const barP = interpolate(local, [6, 36], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const b = makeBezier(110, 415, 1210, 415);
    return (
      <MacroStage badge={STAGE_BADGES[1]} rightTag="PID REUSED · 0 COLD RESTARTS" rightColor={C.celadon}>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 44, display: 'flex', justifyContent: 'center', gap: 150 }}>
          {[
            { name: 'codex · app-server', val: v1, color: C.amber, delta: '对比冷启动 exec 83s+（提速 40×）' },
            { name: 'dsh · ACP profile',  val: v2, color: C.celadon, delta: '同连接多轮复用（零僵尸子进程）' },
          ].map((m) => (
            <div key={m.name} style={{ textAlign: 'center', width: 470 }}>
              <div style={{ fontFamily: FONT.mono, fontSize: 16, color: C.ash, letterSpacing: '0.1em', marginBottom: 6 }}>{m.name}</div>
              <div style={{ fontFamily: FONT.mono, fontWeight: 600, fontSize: 108, color: C.ink, lineHeight: 1.05, fontVariantNumeric: 'tabular-nums' }}>
                {m.val.toFixed(1)}<span style={{ fontSize: 38, color: C.ash }}>s / 回合</span>
              </div>
              <div style={{ marginTop: 10, fontFamily: FONT.sans, fontSize: 14.5, color: C.stone }}>{m.delta}</div>
            </div>
          ))}
        </div>
        {/* 耗时对比进度条 */}
        <div style={{ position: 'absolute', left: 130, right: 130, top: 282, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ width: 145, fontFamily: FONT.mono, fontSize: 12.5, color: C.ash }}>OLD · COLD SPAWN</span>
            <div style={{ flex: 1, height: 12, background: 'rgba(28,25,23,0.08)', borderRadius: 2, overflow: 'hidden' }}>
              <div style={{ width: `${88 * barP}%`, height: '100%', background: 'rgba(143,134,124,0.45)' }} />
            </div>
            <span style={{ width: 76, textAlign: 'right', fontFamily: FONT.mono, fontSize: 13, color: C.ash, textDecoration: 'line-through' }}>83.0s</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ width: 145, fontFamily: FONT.mono, fontSize: 12.5, color: C.maple, fontWeight: 600 }}>TRIGGER · WARM</span>
            <div style={{ flex: 1, height: 12, background: 'rgba(28,25,23,0.08)', borderRadius: 2, overflow: 'hidden' }}>
              <div style={{ width: `${5.5 * barP}%`, height: '100%', background: `linear-gradient(90deg, ${C.amber}, ${C.celadon})` }} />
            </div>
            <span style={{ width: 76, textAlign: 'right', fontFamily: FONT.mono, fontSize: 13, color: C.celadon, fontWeight: 600 }}>1.2–2.0s</span>
          </div>
        </div>
        {/* 底部持久化复用光带 + 双彗星 */}
        <svg width={1320} height={486} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <Ribbon b={b} progress={barP} maxW={4} trigger />
          <Comet b={b} t={(local % 36) / 36} size={4.5} />
          <Comet b={b} t={((local + 18) % 36) / 36} size={4} tint="celadon" />
        </svg>
      </MacroStage>
    );
  }
  if (idx === 2) {
    // ③ 推理流实时滚动：左停靠运行态节点 + 右放大推理流终端
    const lines = [
      '▸ 审读第 4 节论据链与实验样本量……',
      '▸ 对比前两轮审稿意见：已覆盖 4/4 核心质疑',
      '… thinking (effort=max · verifying citations)',
      '▸ 检查代码引用与 AGENTS.md 实证数据一致性',
      '▸ 归纳本轮新增实质建议：0 条',
      '… thinking (convergence confidence: 0.96)',
      '▸ 准备输出终止标记 [[trigger:break]]',
    ];
    const off = Math.floor(local / 3);
    const vis = Array.from({ length: 7 }).map((_, i) => lines[(off + i) % lines.length]);
    return (
      <MacroStage badge={STAGE_BADGES[2]} rightTag={`思考中 · 03:${String(12 + Math.floor(local / 20)).padStart(2, '0')} · MAX`} rightColor={C.amber}>
        <svg width={1320} height={486} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <Ribbon b={makeBezier(360, 235, 495, 235)} maxW={3} trigger />
          <Comet b={makeBezier(360, 235, 495, 235)} t={(local % 24) / 24} size={4} />
        </svg>
        <AgentNode x={220} y={235} label="总编辑 · 终审" vendor="codex" join joinCount="2/2" status="running" width={250} scale={1.12} glowBoost={1.35} />
        <div style={{ position: 'absolute', left: 500, top: 44, width: 760 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontFamily: FONT.mono, fontSize: 13, color: C.ash }}>LIVE REASONING TAIL · 1,482 TOKENS</span>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ fontFamily: FONT.mono, fontSize: 14, color: C.amber, fontWeight: 600 }}>● STREAMING</span>
              <span style={{ fontFamily: FONT.mono, fontSize: 11.5, background: C.ink, color: C.ivory, padding: '2px 9px', borderRadius: 2 }}>MAX</span>
            </div>
          </div>
          <div style={{
            background: C.inset, border: `1px solid ${C.hairlineStrong}`, borderRadius: 3, padding: '18px 22px',
            fontFamily: FONT.mono, fontSize: 15.5, lineHeight: 2.15, color: C.stone, height: 355, overflow: 'hidden',
          }}>
            {vis.map((l, i) => (
              <div key={i} style={{
                opacity: 0.38 + i * 0.1,
                color: i === 6 ? C.ink : C.stone,
                fontWeight: i === 6 ? 600 : 400,
                background: i === 6 ? 'rgba(224,142,44,0.12)' : 'transparent',
                padding: i === 6 ? '0 8px' : '0', margin: i === 6 ? '0 -8px' : '0', borderRadius: 2,
              }}>{l}</div>
            ))}
          </div>
        </div>
      </MacroStage>
    );
  }
  if (idx === 3) {
    // ④ 写者锁快速失败：左桌面版持锁 ↔ 冲突红虚线 ↔ 右 Trigger 节点快速失败 + 可操作提示条
    const fail = interpolate(local, [6, 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const shake = local >= 18 && local < 34 ? Math.sin(local * 2.4) * 4 * (1 - (local - 18) / 16) : 0;
    return (
      <MacroStage badge={STAGE_BADGES[3]} rightTag={fail > 0.5 ? 'FAIL-FAST · 0.18s' : 'PROBING LOCK…'} rightColor={fail > 0.5 ? C.maple : C.ochre}>
        {/* 左：桌面版正在持锁 */}
        <div style={{
          position: 'absolute', left: 100, top: 82, width: 370, height: 225,
          background: C.card, border: `1.5px solid ${C.hairlineStrong}`, borderRadius: 3,
          boxShadow: '0 12px 28px rgba(42,31,18,0.08)', overflow: 'hidden',
        }}>
          <div style={{ padding: '10px 14px', borderBottom: `1px solid ${C.hairline}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontFamily: FONT.mono, fontSize: 12, color: C.ash }}>DSH · 桌面版</span>
            <span style={{ fontFamily: FONT.mono, fontSize: 10.5, color: C.maple, background: 'rgba(196,92,28,0.1)', padding: '2px 7px', borderRadius: 2 }}>ACTIVE WRITER</span>
          </div>
          <div style={{ padding: 18 }}>
            <div style={{ fontFamily: FONT.serif, fontSize: 17, fontWeight: 700, color: C.ink, marginBottom: 10 }}>接口文档自动生成 · demo</div>
            <div style={{ fontFamily: FONT.mono, fontSize: 12, color: C.ash, lineHeight: 1.8 }}>
              <div>lock: .session_locks/demo.lock</div>
              <div style={{ color: C.maple }}>owner: desktop-window (exclusive)</div>
            </div>
          </div>
        </div>

        {/* 中间冲突虚线 */}
        <svg width={1320} height={486} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <line x1={475} y1={194} x2={795} y2={194} stroke={fail > 0.5 ? C.maple : C.ash} strokeWidth={2.2} strokeDasharray="6 6" />
          {fail > 0.5 && (
            <g>
              <rect x={578} y={177} width={114} height={34} rx={2} fill={C.maple} />
              <text x={635} y={199} textAnchor="middle" fill={C.ivory} fontSize={12.5} fontWeight={600} fontFamily={FONT.mono}>LOCKED ×</text>
            </g>
          )}
        </svg>

        {/* 右：Trigger 节点秒拒失败 */}
        <div style={{ position: 'absolute', inset: 0, transform: `translateX(${shake}px)` }}>
          <AgentNode x={1000} y={194} label="接口文档自动生成 · demo" vendor="dsh" status={fail > 0.5 ? 'failed' : 'queued'} width={325} ports={false} scale={1.12} />
        </div>

        {/* 底部可操作错误条 */}
        {fail > 0.5 && (
          <div style={{
            position: 'absolute', left: 100, right: 100, bottom: 52,
            background: 'rgba(196,92,28,0.09)', border: '1.5px solid rgba(196,92,28,0.42)', borderRadius: 3,
            padding: '16px 24px', display: 'flex', gap: 16, alignItems: 'center', justifyContent: 'space-between',
            opacity: fail,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span style={{ fontFamily: FONT.mono, fontSize: 13.5, fontWeight: 700, color: C.ivory, background: C.maple, padding: '3px 9px', borderRadius: 2 }}>WRITER LOCK</span>
              <span style={{ fontFamily: FONT.sans, fontSize: 18, color: C.maple, fontWeight: 600 }}>该会话正在桌面版中打开——已快速失败，拒绝挂死</span>
            </div>
            <span style={{ fontFamily: FONT.mono, fontSize: 12.5, color: C.stone }}>关闭桌面标签后重试</span>
          </div>
        )}
      </MacroStage>
    );
  }
  if (idx === 4) {
    // ⑤ 无人值守自动批准：带工作区、命令详情、范围标签与自动审计条
    const stampIn = spring({ frame: local - 14, fps: 60, config: SPRING_POP, durationInFrames: 20 });
    return (
      <MacroStage badge={STAGE_BADGES[4]} rightTag={stampIn > 0.5 ? 'AUTO-APPROVED · 0ms' : 'PERMISSION REQUEST'} rightColor={stampIn > 0.5 ? C.maple : C.amber}>
        <div style={{
          position: 'absolute', left: 170, right: 170, top: 56,
          background: C.card, border: `1px solid ${C.hairlineStrong}`, borderRadius: 3,
          boxShadow: '0 16px 40px rgba(42,31,18,0.09)', padding: '28px 34px',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <span style={{ fontFamily: FONT.mono, fontSize: 12.5, color: C.ash, letterSpacing: '0.1em' }}>REVERSE JSON-RPC // SESSION/REQUEST_PERMISSION</span>
            <span style={{ fontFamily: FONT.mono, fontSize: 12, color: C.stone, background: C.parchment, padding: '3px 10px', borderRadius: 2 }}>cwd: D:\demo\paper-loop</span>
          </div>
          <div style={{ fontFamily: FONT.sans, fontSize: 22, fontWeight: 600, color: C.ink, marginBottom: 14 }}>
            Agent 请求在当前工作区执行命令：
          </div>
          <div style={{
            background: '#221E1B', color: C.ivory, fontFamily: FONT.mono, fontSize: 17,
            padding: '14px 18px', borderRadius: 3, marginBottom: 22,
          }}>
            <span style={{ color: C.ash }}>$ </span>npm test -- --run
          </div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <span style={{ background: C.ink, color: C.ivory, borderRadius: 2, padding: '8px 22px', fontSize: 15, fontWeight: 600 }}>允许执行</span>
            <span style={{ border: `1px solid ${C.hairlineStrong}`, borderRadius: 2, padding: '8px 22px', fontSize: 15, color: C.ash }}>拒绝</span>
            <span style={{ marginLeft: 'auto', fontFamily: FONT.mono, fontSize: 13, color: C.celadon }}>
              {stampIn > 0.5 ? '✓ 已按无人值守策略放行，流程零阻塞' : '等待策略应答…'}
            </span>
          </div>

          {stampIn > 0 && (
            <div style={{
              position: 'absolute', right: 42, top: 92, padding: '10px 26px',
              border: `3.5px solid ${C.maple}`, borderRadius: 4, color: C.maple,
              background: 'rgba(250,247,241,0.88)',
              fontFamily: FONT.serif, fontWeight: 900, fontSize: 38, letterSpacing: '0.12em',
              transform: `scale(${1.35 - 0.35 * stampIn}) rotate(${-5 * stampIn}deg)`, opacity: stampIn,
            }}>自动批准</div>
          )}
        </div>
      </MacroStage>
    );
  }
  // ⑥ 按节点设推理档位：双栏 Inspector 对比（codex medium vs antigravity max，含完整档位选择轨）
  return (
    <MacroStage badge={STAGE_BADGES[5]} rightTag="CODEX + ANTIGRAVITY V0.2.1" rightColor={C.trust}>
      <div style={{ position: 'absolute', inset: '38px 70px', display: 'flex', gap: 56, alignItems: 'stretch' }}>
        {[
          {
            title: '高频循环节点 · 控速防放大',
            label: '循环审阅节点', vendor: 'codex',
            tiers: ['low', 'medium', 'high', 'max'], active: 'medium',
            note: 'effort: medium · ~2.0s / 回合 · 避免 6 轮循环耗时爆炸',
            strong: false, sweep: 52, boost: 0.85,
          },
          {
            title: '重任务架构节点 · 深度推理',
            label: '重任务架构节点', vendor: 'antigravity',
            tiers: ['low', 'medium', 'high', 'xhigh', 'max'], active: 'max',
            note: 'claude-opus-5-5-max · 强光晕沉稳扫光 · 关键决策全火力',
            strong: true, sweep: 118, boost: 1.75,
          },
        ].map((col, i) => (
          <div key={i} style={{
            flex: 1, background: C.card, border: `1px solid ${col.strong ? 'rgba(224,142,44,0.45)' : C.hairline}`,
            borderRadius: 3, padding: '22px 26px', display: 'flex', flexDirection: 'column', alignItems: 'center',
            boxShadow: col.strong ? '0 14px 36px rgba(224,142,44,0.12)' : '0 8px 24px rgba(42,31,18,0.05)',
          }}>
            <div style={{ fontFamily: FONT.mono, fontSize: 12.5, letterSpacing: '0.1em', color: col.strong ? C.maple : C.ash, marginBottom: 18 }}>
              {col.title}
            </div>
            <div style={{ position: 'relative', width: 320, height: 125 }}>
              <AgentNode x={160} y={62} label={col.label} vendor={col.vendor} status="running"
                width={265} ports={false} sweepPeriod={col.sweep} glowBoost={col.boost} scale={1.15} />
            </div>
            {/* 档位选择轨 */}
            <div style={{ display: 'flex', gap: 8, marginTop: 22 }}>
              {col.tiers.map((tier) => {
                const isAct = tier === col.active;
                return (
                  <span key={tier} style={{
                    fontFamily: FONT.mono, fontSize: 13.5, fontWeight: isAct ? 700 : 500,
                    padding: '5px 12px', borderRadius: 2,
                    color: isAct ? (col.strong ? C.ivory : C.ink) : C.ash,
                    background: isAct ? (col.strong ? C.amber : C.parchment) : 'transparent',
                    border: `1px solid ${isAct ? (col.strong ? C.amber : C.ink) : C.hairline}`,
                  }}>{tier}</span>
                );
              })}
            </div>
            <div style={{ marginTop: 20, fontFamily: FONT.sans, fontSize: 14, color: C.stone, textAlign: 'center' }}>
              {col.note}
            </div>
          </div>
        ))}
      </div>
    </MacroStage>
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
          {TITLES.map((_, i) => (
            <div key={i} style={{
              width: 148, height: 82, background: C.card, border: `1px solid ${C.hairline}`, borderRadius: 2,
              boxShadow: '0 6px 24px rgba(42,31,18,0.055)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: FONT.mono, fontSize: 10.5, color: C.stone, padding: 6, textAlign: 'center',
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
        <div style={{ position: 'absolute', left: 0, right: 0, top: 778, textAlign: 'center' }}>
          <div style={{ ...TYPE.H1, fontSize: 56, color: C.ink }}>{TITLES[cardIdx]}</div>
        </div>
        <div style={{ position: 'absolute', left: 160, top: 96, ...TYPE.KICKER, color: C.amber }}>
          {String(cardIdx + 1).padStart(2, '0')} // {KICKS[cardIdx]}
        </div>
      </div>
      {local < 2 && <div style={{ position: 'absolute', inset: 0, background: C.ivory, opacity: 0.1 }} />}
    </div>
  );
};
