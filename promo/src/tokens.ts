import { Easing } from 'remotion';

export const C = {
  mist: '#F3EEE4', ivory: '#FAF7F1', card: '#FCF9F3', parchment: '#EAE3D5', inset: '#F5F0E6',
  ink: '#1C1917', stone: '#575049', ash: '#8F867C',
  maple: '#C45C1C', amber: '#E08E2C', celadon: '#5E8B74', ochre: '#B88635',
  trust: '#5E8B74',
  hairline: 'rgba(34,29,24,0.11)', hairlineStrong: 'rgba(28,25,23,0.16)', nodeLine: 'rgba(28,25,23,0.14)',
  night: '#0E0C0B', nightPanel: 'rgba(28,25,23,0.72)', nightLine: 'rgba(250,247,241,0.08)',
  nightText: '#FAF7F1', nightDim: '#8F867C', scribble: 'rgba(250,247,241,0.12)',
  vendor: {
    devin: '#7EA892',
    codex: '#CFC6B8',
    dsh: '#8193A6',
    antigravity: '#9A85A4',
    trigger: '#E08E2C',
  } as Record<string, string>,
  status: { idle: '#D8CFC0', queued: '#B88635', running: '#E08E2C', done: '#5E8B74', failed: '#C45C1C' } as Record<string, string>,
};

export const FONT = {
  serif: '"Noto Serif SC", Georgia, serif',
  sans: '"Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif',
  mono: '"JetBrains Mono", monospace',
};

export const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
export const EASE_INOUT = Easing.bezier(0.65, 0, 0.35, 1);
export const EASE_IN = Easing.bezier(0.55, 0, 1, 0.45);

export const SPRING_UI = { damping: 18, stiffness: 180, mass: 0.8 };
export const SPRING_SOFT = { damping: 26, stiffness: 90, mass: 1 };
export const SPRING_POP = { damping: 11, stiffness: 220, mass: 0.6 };

// 字幕样式（1920×1080 基准）
export const TYPE = {
  H0: { fontFamily: FONT.serif, fontWeight: 900, fontSize: 128, letterSpacing: '0.04em', lineHeight: 1.15 },
  H1: { fontFamily: FONT.serif, fontWeight: 700, fontSize: 76, letterSpacing: '0.04em', lineHeight: 1.25 },
  H2: { fontFamily: FONT.sans, fontWeight: 500, fontSize: 32, letterSpacing: '0.02em', lineHeight: 1.5 },
  KICKER: { fontFamily: FONT.mono, fontWeight: 500, fontSize: 18, letterSpacing: '0.18em', textTransform: 'uppercase' as const },
  CODE: { fontFamily: FONT.mono, fontWeight: 600, fontSize: 96 },
};
