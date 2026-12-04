// 导出 v2 中英双语字幕（SRT）与 DAW 声音标记表（CSV）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);
const esbuild = require('esbuild');

const FPS = 60;
const metaTs = fs.readFileSync(path.join(root, 'src', 'metadata.ts'), 'utf8');
const { code } = esbuild.transformSync(metaTs, { loader: 'ts', format: 'cjs' });
const mod = { exports: {} };
new Function('exports', 'module', code)(mod.exports, mod);
const { SUBTITLES_V2, DAW_MARKERS } = mod.exports;

const outDir = path.join(root, 'out');
fs.mkdirSync(outDir, { recursive: true });

function srtTime(frame) {
  const msTotal = Math.round((frame / FPS) * 1000);
  const hh = String(Math.floor(msTotal / 3600000)).padStart(2, '0');
  const mm = String(Math.floor((msTotal % 3600000) / 60000)).padStart(2, '0');
  const ss = String(Math.floor((msTotal % 60000) / 1000)).padStart(2, '0');
  const ms = String(msTotal % 1000).padStart(3, '0');
  return `${hh}:${mm}:${ss},${ms}`;
}

function buildSrt(entries, field) {
  return entries
    .map((e, i) => `${i + 1}\n${srtTime(e.fromFrame)} --> ${srtTime(e.toFrame)}\n${e[field]}\n`)
    .join('\n');
}

function tc(frame) {
  const sec = frame / FPS;
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = (sec % 60).toFixed(2).padStart(5, '0');
  return `${mm}:${ss}`;
}

function csvCell(v) {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const zhPath = path.join(outDir, 'subtitles-zh.srt');
const enPath = path.join(outDir, 'subtitles-en.srt');
const csvPath = path.join(outDir, 'daw-markers.csv');

fs.writeFileSync(zhPath, buildSrt(SUBTITLES_V2, 'zh'), 'utf8');
fs.writeFileSync(enPath, buildSrt(SUBTITLES_V2, 'en'), 'utf8');

const csvRows = [
  ['Frame', 'Seconds', 'Timecode', 'Section', 'Cue', 'Detail'],
  ...DAW_MARKERS.map((m) => [
    m.frame,
    (m.frame / FPS).toFixed(3),
    tc(m.frame),
    m.section,
    m.cue,
    m.detail,
  ]),
];
// 带 UTF-8 BOM，确保 Excel / Premiere / Reaper 正确显示中文
fs.writeFileSync(csvPath, '\uFEFF' + csvRows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n', 'utf8');

console.log(`Exported ${SUBTITLES_V2.length} subtitle entries ->`);
console.log(`  - ${zhPath}`);
console.log(`  - ${enPath}`);
console.log(`Exported ${DAW_MARKERS.length} DAW sound markers ->`);
console.log(`  - ${csvPath}`);
