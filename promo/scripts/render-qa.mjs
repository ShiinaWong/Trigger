// 批量渲染关键帧 QA 联系表 / 专栏配图 / 封面母版（单次打包复用以提速）
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const mode = process.argv[2] || 'qa';

const remotionCli = path.join(root, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
const bundleDir = path.join(root, 'out', '.bundle');
const qaDir = path.join(root, 'out', 'qa');
fs.mkdirSync(qaDir, { recursive: true });

function runRemotion(args) {
  const res = spawnSync(process.execPath, [remotionCli, ...args], {
    cwd: root,
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    throw new Error(`remotion failed (exit ${res.status}): ${args.join(' ')}`);
  }
}

console.log('==> Bundling Remotion project once...');
runRemotion(['bundle', 'src/index.ts', `--out-dir=${bundleDir}`]);

if (mode === 'stills') {
  const jobs = [
    { comp: 'TriggerPromo', frame: 4300, out: 'out/still-flow.png', scale: 2 },
    { comp: 'TriggerPromo', frame: 3650, out: 'out/still-twowin.png', scale: 2 },
    { comp: 'TriggerPromo', frame: 5990, out: 'out/still-break.png', scale: 2 },
    { comp: 'TriggerPromo', frame: 7170, out: 'out/cover-base.png', scale: 2 },
    { comp: 'TriggerCover', frame: 0,    out: 'out/cover-master.png', scale: 1 },
  ];
  for (const j of jobs) {
    console.log(`==> Rendering ${j.out} (${j.comp} @ f${j.frame})...`);
    runRemotion([
      'still', bundleDir, j.comp, j.out,
      `--frame=${j.frame}`, `--scale=${j.scale}`, '--log=error',
    ]);
  }
  console.log('All publication stills rendered.');
  process.exit(0);
}

// 默认 QA 模式：覆盖 S0..S10 全部核心节点（含 S4 四厂商四子段、S7 四厂商幽灵窗、S8 日志、S9-6、S10 Roadmap）+ 竖屏 V0..V5 + Cover
const H_FRAMES = [
  { tag: '01_s0_4wins',     f: 180 },
  { tag: '02_s0_islands',   f: 365 },
  { tag: '03_s1_copy',      f: 525 },
  { tag: '04_s1_paste',     f: 580 },
  { tag: '05_s1_quad',      f: 1120 },
  { tag: '06_s2_stack',     f: 1720 },
  { tag: '07_s3_logo',      f: 2320 },
  { tag: '08_s4_frontdoor', f: 2848 },
  { tag: '09_s4_cards',     f: 2955 },
  { tag: '10_s4_converge',  f: 3090 },
  { tag: '11_s4_samelang',  f: 3180 },
  { tag: '12_s5_sidebar',   f: 3420 },
  { tag: '13_s5_split',     f: 3650 },
  { tag: '14_s6_loop',      f: 4230 },
  { tag: '15_s6_break',     f: 4650 },
  { tag: '16_s7_4vendors',  f: 5060 },
  { tag: '17_s7_ghosts',    f: 5310 },
  { tag: '18_s8_log',       f: 5760 },
  { tag: '19_s8_stopped',   f: 6075 },
  { tag: '20_s9_effort',    f: 6515 },
  { tag: '21_s10_steps',    f: 6830 },
  { tag: '22_s10_roadmap',  f: 6975 },
  { tag: '23_s10_outro',    f: 7160 },
  { tag: '24_s3_reveal',    f: 1945 },
];

const V_FRAMES = [
  { tag: 'v0_hook',    f: 70 },
  { tag: 'v1_pain',    f: 495 },
  { tag: 'v2_drop',    f: 790 },
  { tag: 'v3_split',   f: 1120 },
  { tag: 'v4_break',   f: 1680 },
  { tag: 'v5_outro',   f: 2220 },
];

for (const item of H_FRAMES) {
  const out = path.join('out', 'qa', `${item.tag}.png`);
  console.log(`==> [H] ${item.tag} (f${item.f})`);
  runRemotion(['still', bundleDir, 'TriggerPromo', out, `--frame=${item.f}`, '--log=error']);
}

for (const item of V_FRAMES) {
  const out = path.join('out', 'qa', `${item.tag}.png`);
  console.log(`==> [V] ${item.tag} (f${item.f})`);
  runRemotion(['still', bundleDir, 'TriggerPromoVertical', out, `--frame=${item.f}`, '--log=error']);
}

console.log('==> [Cover] TriggerCover -> out/cover-master.png');
runRemotion(['still', bundleDir, 'TriggerCover', 'out/cover-master.png', '--frame=0', '--log=error']);

// 用 ffmpeg 拼装横屏 6×4 联系表 + 竖屏 6×1 联系表
try {
  const hInputs = H_FRAMES.flatMap((it) => ['-i', path.join(qaDir, `${it.tag}.png`)]);
  const hConcat = H_FRAMES.map((_, i) => `[${i}:v]scale=480:270[v${i}]`).join(';') +
    ';' + H_FRAMES.map((_, i) => `[v${i}]`).join('') + `concat=n=${H_FRAMES.length}:v=1:a=0,tile=6x4[out]`;
  execFileSync('ffmpeg', ['-y', ...hInputs, '-filter_complex', hConcat, '-map', '[out]', '-frames:v', '1', '-update', '1', '-q:v', '2', path.join(qaDir, 'contact-v2.jpg')], { stdio: 'inherit' });

  const vInputs = V_FRAMES.flatMap((it) => ['-i', path.join(qaDir, `${it.tag}.png`)]);
  const vConcat = V_FRAMES.map((_, i) => `[${i}:v]scale=270:480[v${i}]`).join(';') +
    ';' + V_FRAMES.map((_, i) => `[v${i}]`).join('') + `concat=n=${V_FRAMES.length}:v=1:a=0,tile=6x1[out]`;
  execFileSync('ffmpeg', ['-y', ...vInputs, '-filter_complex', vConcat, '-map', '[out]', '-frames:v', '1', '-update', '1', '-q:v', '2', path.join(qaDir, 'contact-vertical.jpg')], { stdio: 'inherit' });
  console.log('QA contact sheets written to out/qa/contact-v2.jpg & out/qa/contact-vertical.jpg');
} catch (err) {
  console.warn('ffmpeg contact sheet tiling skipped:', err.message);
}
