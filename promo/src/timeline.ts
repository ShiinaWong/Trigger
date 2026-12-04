export const FPS = 60;
export const BPM = 120;
export const BEAT = (60 / BPM) * FPS;      // 30 帧
export const BAR = BEAT * 4;               // 120 帧
export const bar = (n: number) => Math.round((n - 1) * BAR);
export const beat = (b: number) => Math.round(b * BEAT);

export const SECTIONS = {
  S0:  { from: bar(1),  bars: 4 },
  S1:  { from: bar(5),  bars: 7 },
  S2:  { from: bar(12), bars: 5 },
  S3:  { from: bar(17), bars: 4 },
  S4:  { from: bar(21), bars: 7 },
  S5:  { from: bar(28), bars: 5 },
  S6:  { from: bar(33), bars: 9 },
  S7:  { from: bar(42), bars: 6 },
  S8:  { from: bar(48), bars: 4 },
  S9:  { from: bar(52), bars: 4 },
  S10: { from: bar(56), bars: 5 },
} as const;
export const TOTAL = bar(61); // 7200

// 竖屏短版（40s · 20 小节 · 2400 帧）
export const VSECTIONS = {
  V0: { from: 0,    dur: 240 },
  V1: { from: 240,  dur: 360 },
  V2: { from: 600,  dur: 240 },
  V3: { from: 840,  dur: 480 },
  V4: { from: 1320, dur: 600 },
  V5: { from: 1920, dur: 480 },
} as const;
export const VERTICAL_TOTAL = 2400;
