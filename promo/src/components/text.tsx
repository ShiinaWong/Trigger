import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { C, EASE_OUT } from '../tokens';

// 把一个字符串按「强调词」拆成片段
export function splitAccent(text: string, accent?: string): { t: string; accent: boolean }[] {
  if (!accent || !text.includes(accent)) return [{ t: text, accent: false }];
  const i = text.indexOf(accent);
  const out: { t: string; accent: boolean }[] = [];
  if (i > 0) out.push({ t: text.slice(0, i), accent: false });
  out.push({ t: accent, accent: true });
  if (i + accent.length < text.length) out.push({ t: text.slice(i + accent.length), accent: false });
  return out;
}

// InkBleed 墨晕显字：逐字 opacity/blur/translateY，每字 16 帧，错开 2 帧
export const InkBleed: React.FC<{
  text: string; at?: number; accent?: string; accentColor?: string;
  style?: React.CSSProperties; stagger?: number; charDur?: number;
}> = ({ text, at = 0, accent, accentColor = C.maple, style, stagger = 2, charDur = 16 }) => {
  const f = useCurrentFrame() - at;
  const segs = splitAccent(text, accent);
  let charIdx = 0;
  return (
    <div style={{ whiteSpace: 'pre', ...style }}>
      {segs.map((seg, si) => (
        <span key={si} style={{ color: seg.accent ? accentColor : undefined }}>
          {Array.from(seg.t).map((ch, ci) => {
            const st = charIdx * stagger; charIdx++;
            const p = interpolate(f - st, [0, charDur], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
            return (
              <span key={ci} style={{
                display: 'inline-block', opacity: p,
                filter: `blur(${(1 - p) * 12}px)`,
                transform: `translateY(${(1 - p) * 18}px)`,
              }}>{ch === ' ' ? '\u00A0' : ch}</span>
            );
          })}
        </span>
      ))}
    </div>
  );
};

// Typewriter 等宽打字机：1 字 / cpi 帧，琥珀光标 30 帧闪烁
export const Typewriter: React.FC<{
  text: string; at?: number; cpi?: number; cursor?: boolean;
  style?: React.CSSProperties; keepCursor?: boolean;
}> = ({ text, at = 0, cpi = 2, cursor = true, style, keepCursor = false }) => {
  const f = useCurrentFrame() - at;
  const n = Math.max(0, Math.min(text.length, Math.floor(f / cpi)));
  const done = n >= text.length;
  const blink = Math.floor(f / 15) % 2 === 0;
  return (
    <span style={{ whiteSpace: 'pre-wrap', ...style }}>
      {text.slice(0, n)}
      {cursor && (!done || keepCursor) && (
        <span style={{
          display: 'inline-block', width: '0.14em', height: '1em',
          background: C.amber, verticalAlign: '-0.12em', marginLeft: 2,
          opacity: blink ? 1 : 0.25,
        }} />
      )}
    </span>
  );
};

// SlashWipe 擦入/擦出
export const SlashWipe: React.FC<{
  at?: number; dur?: number; out?: boolean; children: React.ReactNode; style?: React.CSSProperties;
}> = ({ at = 0, dur = 14, out = false, children, style }) => {
  const f = useCurrentFrame() - at;
  const p = interpolate(f, [0, dur], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const v = out ? p : 1 - p;
  return (
    <div style={{ clipPath: `inset(0 ${v * 100}% 0 0)`, ...style }}>{children}</div>
  );
};

// TrackIn 字距收紧 + 去模糊（Logo / 段落标题）
export const TrackIn: React.FC<{
  at?: number; dur?: number; from?: number; to?: number;
  style?: React.CSSProperties; children: React.ReactNode;
}> = ({ at = 0, dur = 45, from = 0.3, to = 0.06, style, children }) => {
  const f = useCurrentFrame() - at;
  const p = interpolate(f, [0, dur], [0, 1], { easing: EASE_OUT, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{
      letterSpacing: `${from + (to - from) * p}em`,
      opacity: p, filter: `blur(${(1 - p) * 10}px)`,
      ...style,
    }}>{children}</div>
  );
};

// FadeOut 通用退场包装
export const Fade: React.FC<{
  at?: number; dur?: number; children: React.ReactNode; style?: React.CSSProperties;
}> = ({ at = 0, dur = 10, children, style }) => {
  const f = useCurrentFrame() - at;
  const p = interpolate(f, [0, dur], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <div style={{ opacity: p, filter: `blur(${(1 - p) * 8}px)`, ...style }}>{children}</div>;
};
