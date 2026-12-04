// §6 Mock 数据（v2 · 全部虚构，含 antigravity 四厂商）
export const SESSIONS = {
  devin: {
    count: 48,
    items: [
      ['重构支付模块的重试逻辑', '2小时前'],
      ['为 CLI 工具补齐单元测试', '3小时前'],
      ['调研向量数据库选型对比', '9小时前'],
      ['修复移动端导航栏布局错位', '1天前'],
      ['整理 Q3 用户反馈并归类', '1天前'],
    ],
  },
  codex: {
    count: 9,
    items: [
      ['codex 7f3e91c0', '4小时前'],
      ['codex 7f3e8a42', '6小时前'],
      ['codex 7f3e6d15', '6小时前'],
      ['codex 7f3e5b03', '8小时前'],
      ['codex 7f3e4c9e', '9小时前'],
    ],
  },
  antigravity: {
    count: 6,
    collapsed: false,
    items: [
      ['多端架构方案拆解与评审', '1小时前'],
      ['自动生成发布说明与变更日志', '5小时前'],
      ['梳理设计系统 Token 规范', '1天前'],
    ],
  },
  dsh: {
    label: 'DEEPSEEK (DSH)',
    count: 14,
    items: [
      ['接口文档自动生成 · demo', '11小时前'],
      ['日志聚合脚本优化 · demo', '11小时前'],
      ['数据清洗流水线 · demo', '12小时前'],
      ['落地页文案迭代 · demo', '12小时前'],
      ['周报摘要生成 · demo', '13小时前'],
    ],
  },
};

export type GNode = { id: string; label: string; vendor: string; x: number; y: number; start?: boolean; join?: string };
export type GEdge = { s: string; t: string; on: string; loopArc?: boolean };

export const GRAPH_PAPER: { nodes: GNode[]; edges: GEdge[] } = {
  nodes: [
    { id: 'A', label: '写作者',       vendor: 'codex', x: 300,  y: 470, start: true },
    { id: 'B', label: '审稿人·严苛', vendor: 'devin', x: 720,  y: 300 },
    { id: 'C', label: '审稿人·温和', vendor: 'dsh',   x: 720,  y: 640 },
    { id: 'D', label: '总编辑',       vendor: 'codex', x: 1140, y: 470, join: 'all' },
    { id: 'E', label: '排版归档',     vendor: 'dsh',   x: 1560, y: 470 },
  ],
  edges: [
    { s: 'A', t: 'B', on: 'complete' }, { s: 'A', t: 'C', on: 'complete' },
    { s: 'B', t: 'D', on: 'complete' }, { s: 'C', t: 'D', on: 'complete' },
    { s: 'D', t: 'E', on: 'trigger:published' },
    { s: 'D', t: 'A', on: 'trigger:needs-revision', loopArc: true },
  ],
};

// S7 · 四厂商跨厂商混编（ANTIGRAVITY 规划师 → DEVIN/DSH/CODEX 并行 → CODEX 集成审查）
export const GRAPH_FULLSTACK: { nodes: GNode[]; edges: GEdge[] } = {
  nodes: [
    { id: 'P', label: '规划师',   vendor: 'antigravity', x: 250,  y: 500, start: true },
    { id: 'F', label: '前端',     vendor: 'devin',       x: 780,  y: 280 },
    { id: 'B', label: '后端',     vendor: 'dsh',         x: 780,  y: 500 },
    { id: 'W', label: '文案',     vendor: 'codex',       x: 780,  y: 720 },
    { id: 'R', label: '集成审查', vendor: 'codex',       x: 1320, y: 500, join: 'all' },
  ],
  edges: [['P', 'F'], ['P', 'B'], ['P', 'W'], ['F', 'R'], ['B', 'R'], ['W', 'R']].map(([s, t]) => ({ s, t, on: 'complete' })),
};

export const GRAPH_RESEARCH: { nodes: GNode[]; edges: GEdge[] } = {
  nodes: [
    { id: 'R', label: '行业调研', vendor: 'codex', x: 140, y: 380, start: true },
    { id: 'V', label: '审阅',     vendor: 'codex', x: 460, y: 600 },
    { id: 'O', label: '输出',     vendor: 'dsh',   x: 800, y: 400 },
  ],
  edges: [
    { s: 'R', t: 'V', on: 'complete' },
    { s: 'V', t: 'R', on: 'trigger:revise', loopArc: true },
    { s: 'V', t: 'O', on: 'complete' },
  ],
};

export const STREAM_PAYMENT =
  '先读一下 src/payment/retry.ts……现在是固定 3 次、间隔 500ms 的重试，没有区分幂等与非幂等请求。\n' +
  '计划：① 指数退避 + 抖动；② 只对幂等请求自动重试；③ 抽出可注入的 RetryPolicy。\n开始修改。';
export const STREAM_EDITOR =
  '两位审稿人本轮意见已无实质新增，论证链完整，判定已收敛。\n[[trigger:break]]';
export const STREAM_REVIEW_R6 = '建议流程在此终止，不再重复审阅。';

export const GHOST = {
  antigravity: [
    '// 架构拆解 · 3 条并行轨道',
    '1. 前端 PricingCard 组件 (devin)',
    '2. 后端 orders 表与重试接口 (dsh)',
    '3. 落地页核心文案润色 (codex)',
  ],
  devin: [
    'export function PricingCard({ plan }: Props) {',
    '  return (',
    '    <Card tone="warm">',
    '      <Price value={plan.price} />',
    '    </Card>',
  ],
  dsh: [
    'CREATE TABLE orders (',
    '  id BIGINT PRIMARY KEY,',
    '  status TEXT NOT NULL,',
    '  retry_count INT DEFAULT 0',
    ');',
  ],
  codex: [
    '~~让你的 agent 们一起工作~~',
    '把真实会话，串成一条流水线。',
    '~~支持多种厂商~~',
    '四家厂商，同一张图。',
  ],
};

export const NIGHT_LINES = [
  '▸ reading src/…', '▸ planning 3 steps', '✓ 12 tests passed', '… thinking', '▸ editing 2 files', '✓ done',
];

export type EvRow = { ts: string; kind: string; msg: string };
export const EVENTS_S8: EvRow[] = [
  { ts: '14:02:10', kind: 'run-start',  msg: '运行开始 · 行业调研多轮评审' },
  { ts: '14:02:10', kind: 'node-start', msg: '行业调研 · 第 1 轮' },
  { ts: '14:03:41', kind: 'node-done',  msg: '行业调研 · 2,814 字' },
  { ts: '14:03:41', kind: 'edge-fire',  msg: '行业调研 → 审阅' },
  { ts: '14:04:22', kind: 'node-done',  msg: '审阅 · 指出 4 处论据不足' },
  { ts: '14:04:22', kind: 'trigger',    msg: 'revise · 审阅 → 行业调研' },
  { ts: '14:06:03', kind: 'node-done',  msg: '审阅 · 第 2 轮 · 3 处' },
  { ts: '14:08:47', kind: 'node-done',  msg: '审阅 · 第 3 轮 · 2 处' },
  { ts: '14:11:29', kind: 'node-done',  msg: '审阅 · 第 4 轮 · 1 处' },
  { ts: '14:14:02', kind: 'node-done',  msg: '审阅 · 第 5 轮 · 仅措辞建议' },
  { ts: '14:19:05', kind: 'node-done',  msg: '审阅 · 第 6 轮 · 无实质新增' },
  { ts: '14:19:05', kind: 'trigger',    msg: 'break · 审阅 · 第 6 轮' },
  { ts: '14:19:05', kind: 'edge-fire',  msg: '审阅 → 输出' },
  { ts: '14:19:48', kind: 'node-done',  msg: '输出 · 终稿' },
  { ts: '14:19:48', kind: 'run-end',    msg: '运行结束 · 6 轮 · 语义收敛' },
];
export const EVENT_KIND_COLOR: Record<string, string> = {
  'run-start': '#8F867C', 'run-end': '#8F867C', 'node-start': '#E08E2C',
  'node-done': '#5E8B74', 'edge-fire': '#B88635', 'trigger': '#C45C1C',
};
