// Engine-level e2e for antigravity: correct schema (adapter session, start node,
// promptTemplate, input at run creation).
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

const PANEL = 'http://localhost:4319';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const brainDir = () => join(homedir(), '.gemini', 'antigravity', 'brain');
const snap = () => new Set(readdirSync(brainDir()));

const before = snap();
const token = 'AGY' + Date.now().toString(36).toUpperCase();
const graph = {
  id: 'e2e-agy-' + Date.now(),
  name: 'e2e-agy',
  nodes: [
    { id: 'a1', type: 'agent', label: 'agy测试', adapter: 'session',
      promptTemplate: `用一句不超过20字的话回答：1+1等于几？最后一行单独输出 [[trigger:done]]。暗号${token}：请在回答中包含暗号。输入：{{input}}`,
      workdir: '', config: { vendor: 'antigravity' }, start: true, position: { x: 0, y: 0 } },
  ],
  edges: [],
  maxVisitsPerNode: 1,
  maxTotalSteps: 3,
};
const r = await fetch(`${PANEL}/api/runs`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ graph, input: '开始' }),
});
const j = await r.json();
if (!j.runId) { console.log('RUN-FAIL', JSON.stringify(j).slice(0, 200)); process.exit(1); }
console.log('run:', j.runId);
const deadline = Date.now() + 150000;
for (;;) {
  await sleep(3000);
  const runs = await (await fetch(`${PANEL}/api/runs`)).json();
  const run = runs.find((x) => x.id === j.runId);
  if (!run) continue;
  if (run.status !== 'running') {
    const n = run.nodes?.a1 ?? {};
    console.log('FINAL:', run.status, '| node:', n.status, '| visits:', n.visits);
    console.log('output:', (n.output ?? '').slice(0, 200));
    console.log('tail:', (n.tail ?? '').slice(0, 150));
    for (const e of (run.events ?? []).slice(-6)) console.log(' ev:', (e.message ?? '').slice(0, 130));
    const after = snap();
    const newConvs = [...after].filter((x) => !before.has(x));
    console.log('new brain conversations:', newConvs.join(',') || '(none)');
    const ok = run.status === 'done' && newConvs.length > 0 && (n.output ?? '').length > 5;
    console.log(ok ? 'ENGINE-E2E-PASS' : 'ENGINE-E2E-PARTIAL');
    process.exit(ok ? 0 : 2);
  }
  if (Date.now() > deadline) { console.log('TIMEOUT'); process.exit(3); }
}
