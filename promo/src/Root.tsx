import React from 'react';
import { Audio, Composition, Sequence, Still, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { ensureFonts } from './fonts';
import { FPS, SECTIONS, TOTAL, VERTICAL_TOTAL } from './timeline';
import { Grain } from './components/Grain';
import { Hud } from './components/Hud';
import { S0 } from './scenes/S0';
import { S1 } from './scenes/S1';
import { S2 } from './scenes/S2';
import { S3 } from './scenes/S3';
import { S4 } from './scenes/S4';
import { S5 } from './scenes/S5';
import { S6 } from './scenes/S6';
import { S7 } from './scenes/S7';
import { S8 } from './scenes/S8';
import { S9 } from './scenes/S9';
import { S10 } from './scenes/S10';
import { VPromo } from './scenes/VPromo';
import { Cover } from './scenes/Cover';

export type PromoProps = {
  audioFile?: string; // 可选：如 'mix.wav'（置于 public/ 下）
};

const useFonts = () => {
  const [h] = React.useState(() => delayRender('fonts'));
  React.useEffect(() => { ensureFonts().then(() => continueRender(h)); }, [h]);
};

const HudLayer: React.FC = () => {
  const f = useCurrentFrame();
  // S3 墨晕揭幕期间（f1930..1995）HUD 颜色随画布平滑从象牙过渡到墨色
  const lightMix = interpolate(f, [1930, 1995], [0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  // S8 静音段 HUD 淡到 15%（0.4 * 0.375 = 0.15）
  const s8Dim = interpolate(f, [5880, 5900, 6120, 6180], [1, 0.375, 0.375, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  // S5-1 与 S6 完整 UI 工具栏/侧栏在屏期间，自动淡隐常驻 HUD 避免与顶栏/底栏文字重叠
  const uiChromeHideS5 = interpolate(f, [3232, 3246, 3468, 3482], [1, 0, 0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const uiChromeHideS6a = interpolate(f, [3832, 3846, 4410, 4435], [1, 0, 0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const uiChromeHideS6b = interpolate(f, [4705, 4725, 4910, 4925], [1, 0, 0, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  const uiFade = Math.min(uiChromeHideS5, uiChromeHideS6a, uiChromeHideS6b);
  return <Hud lightMix={lightMix} opacity={0.4 * s8Dim * uiFade} />;
};

const Promo: React.FC<PromoProps> = ({ audioFile }) => {
  useFonts();
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#000', fontFamily: '"Noto Sans SC", sans-serif' }}>
      {audioFile ? <Audio src={staticFile(audioFile)} /> : null}
      <Sequence from={SECTIONS.S0.from} durationInFrames={SECTIONS.S0.bars * 120}><S0 /></Sequence>
      <Sequence from={SECTIONS.S1.from} durationInFrames={SECTIONS.S1.bars * 120}><S1 /></Sequence>
      <Sequence from={SECTIONS.S2.from} durationInFrames={SECTIONS.S2.bars * 120}><S2 /></Sequence>
      <Sequence from={SECTIONS.S3.from} durationInFrames={SECTIONS.S3.bars * 120}><S3 /></Sequence>
      <Sequence from={SECTIONS.S4.from} durationInFrames={SECTIONS.S4.bars * 120}><S4 /></Sequence>
      <Sequence from={SECTIONS.S5.from} durationInFrames={SECTIONS.S5.bars * 120}><S5 /></Sequence>
      <Sequence from={SECTIONS.S6.from} durationInFrames={SECTIONS.S6.bars * 120}><S6 /></Sequence>
      <Sequence from={SECTIONS.S7.from} durationInFrames={SECTIONS.S7.bars * 120}><S7 /></Sequence>
      <Sequence from={SECTIONS.S8.from} durationInFrames={SECTIONS.S8.bars * 120}><S8 /></Sequence>
      <Sequence from={SECTIONS.S9.from} durationInFrames={SECTIONS.S9.bars * 120}><S9 /></Sequence>
      <Sequence from={SECTIONS.S10.from} durationInFrames={SECTIONS.S10.bars * 120}><S10 /></Sequence>
      <HudLayer />
      <Grain />
    </div>
  );
};

const VerticalRoot: React.FC<PromoProps> = ({ audioFile }) => {
  useFonts();
  return (
    <>
      {audioFile ? <Audio src={staticFile(audioFile)} /> : null}
      <VPromo />
    </>
  );
};

const CoverRoot: React.FC = () => {
  useFonts();
  return <Cover />;
};

export const Root: React.FC = () => (
  <>
    <Composition
      id="TriggerPromo"
      component={Promo}
      durationInFrames={TOTAL}
      fps={FPS}
      width={1920}
      height={1080}
      defaultProps={{ audioFile: '' }}
    />
    <Composition
      id="TriggerPromoVertical"
      component={VerticalRoot}
      durationInFrames={VERTICAL_TOTAL}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={{ audioFile: '' }}
    />
    <Still
      id="TriggerCover"
      component={CoverRoot}
      width={1920}
      height={1200}
    />
  </>
);
