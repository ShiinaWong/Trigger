import React from 'react';
import { Composition, Sequence, continueRender, delayRender, useCurrentFrame, interpolate } from 'remotion';
import { ensureFonts } from './fonts';
import { FPS, SECTIONS, TOTAL } from './timeline';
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

const useFonts = () => {
  const [h] = React.useState(() => delayRender('fonts'));
  React.useEffect(() => { ensureFonts().then(() => continueRender(h)); }, []);
};

const HudLayer: React.FC = () => {
  const f = useCurrentFrame();
  const dark = f < 1990;
  // S8 静音段 HUD 压到 15%
  const dim = interpolate(f, [5880, 5900, 6120, 6180], [1, 0.35, 0.35, 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  });
  return <Hud dark={dark} opacity={0.4 * dim} />;
};

const Promo: React.FC = () => {
  useFonts();
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#000', fontFamily: '"Noto Sans SC", sans-serif' }}>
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

export const Root: React.FC = () => (
  <>
    <Composition id="TriggerPromo" component={Promo} durationInFrames={TOTAL} fps={FPS} width={1920} height={1080} />
  </>
);
