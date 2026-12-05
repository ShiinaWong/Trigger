// 批量渲染关键帧 QA 联系表 / 专栏配图 / 封面母版（单次打包复用，v2.1 扩充 S5-1/S8-2/S9全6卡/S10-1 抽检）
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

// v2.1 QA 抽检（30 帧横屏 = 6×5 联系表，全覆盖 S5-1 初帧、S8-2 聚焦、S9 全部 6 卡、S10-1 结果帧、S10-3 汇流）
const H_FRAMES = [
  { tag: '01_s0_4wins',     f: 160 },
  { tag: '02_s0_spark',     f: 352 },
  { tag: '03_s1_copy',      f: 525 },
  { tag: '04_s1_quad',      f: 1120 },
  { tag: '05_s1_freeze',    f: 1245 },
  { tag: '06_s2_stack',     f: 1720 },
  { tag: '07_s3_logo',      f: 2290 },
  { tag: '08_s4_spread',    f: 2670 },
  { tag: '09_s4_frontdoor', f: 2848 },
  { tag: '10_s4_cards',     f: 2960 },
  { tag: '11_s4_converge',  f: 3092 },
  { tag: '12_s4_samelang',  f: 3180 },
  { tag: '13_s5_dragstart', f: 3305 },
  { tag: '14_s5_sidebar',   f: 3420 },
  { tag: '15_s5_split',     f: 3650 },
  { tag: '16_s6_loop',      f: 4230 },
  { tag: '17_s6_break',     f: 4650 },
  { tag: '18_s6_nostop',    f: 4845 },
  { tag: '19_s7_ghosts',    f: 5310 },
  { tag: '20_s8_log',       f: 5760 },
  { tag: '21_s8_focus',     f: 5940 },
  { tag: '22_s8_stopped',   f: 6075 },
  { tag: '23_s9_1_del',     f: 6208 },
  { tag: '24_s9_2_warm',    f: 6278 },
  { tag: '25_s9_3_think',   f: 6335 },
  { tag: '26_s9_4_lock',    f: 6396 },
  { tag: '27_s9_5_approve', f: 6456 },
  { tag: '28_s9_6_effort',  f: 6515 },
  { tag: '29_s10_result',   f: 6810 },
  { tag: '30_s10_outro',    f: 7160 },
];

// 竖屏 QA 抽检（8 帧 = 4×2 联系表，覆盖 V2 零穿字、V3 同步+归还、V5 四厂商总览+终版 Logo）
const V_FRAMES = [
  { tag: 'v0_hook',    f: 70 },
  { tag: 'v1_pain',    f: 495 },
  { tag: 'v2_drop',    f: 780 },
  { tag: 'v3_split',   f: 1090 },
  { tag: 'v3_borrow',  f: 1270 },
  { tag: 'v4_break',   f: 1670 },
  { tag: 'v5_recap',   f: 2040 },
  { tag: 'v5_outro',   f: 2300 },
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

// 用 ffmpeg 拼装横屏 6×5 联系表 + 竖屏 4×2 联系表
try {
  const hInputs = H_FRAMES.flatMap((it) => ['-i', path.join(qaDir, `${it.tag}.png`)]);
  const hConcat = H_FRAMES.map((_, i) => `[${i}:v]scale=480:270[v${i}]`).join(';') +
    ';' + H_FRAMES.map((_, i) => `[v${i}]`).join('') + `concat=n=${H_FRAMES.length}:v=1:a=0,tile=6x5[out]`;
  execFileSync('ffmpeg', ['-y', ...hInputs, '-filter_complex', hConcat, '-map', '[out]', '-frames:v', '1', '-update', '1', '-q:v', '2', path.join(qaDir, 'contact-v2.jpg')], { stdio: 'inherit' });

  const vInputs = V_FRAMES.flatMap((it) => ['-i', path.join(qaDir, `${it.tag}.png`)]);
  const vConcat = V_FRAMES.map((_, i) => `[${i}:v]scale=270:480[v${i}]`).join(';') +
    ';' + V_FRAMES.map((_, i) => `[v${i}]`).join('') + `concat=n=${V_FRAMES.length}:v=1:a=0,tile=4x2[out]`;
  execFileSync('ffmpeg', ['-y', ...vInputs, '-filter_complex', vConcat, '-map', '[out]', '-frames:v', '1', '-update', '1', '-q:v', '2', path.join(qaDir, 'contact-vertical.jpg')], { stdio: 'inherit' });
  console.log('QA contact sheets written to out/qa/contact-v2.jpg (6x5) & out/qa/contact-vertical.jpg (4x2)');
} catch (err) {
  console.warn('ffmpeg contact sheet tiling skipped:', err.message);
}
