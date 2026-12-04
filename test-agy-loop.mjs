// Loop continuation test: two antigravity nodes ping-ponging — exercises the
// send-message resume path (turn 2+ on the same conversation).
const PANEL = 'http://localhost:4319';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const graph = {
  id: 'e2e-agy-loop-' + Date.now(),
  name: 'e2e-agy-loop',
  nodes: [
    { id: 'p1', type: 'agent', label: '乒乓甲', adapter: 'session',
      promptTemplate: '你是乒乓甲。收到数字则加1。第一行只回数字，最后一行必须单独输出 [[trigger:done]]。输入：{{input}}',
      workdir: '', config: { vendor: 'antigravity' }, start: true, position: { x: 0, y: 0 } },
    { id: 'p2', type: 'agent', label: '乒乓乙', adapter: 'session',
      promptTemplate: '你是乒乓乙。数字小于5则加1，达到或超过5则在第一行回done。最后一行必须单独输出 [[trigger:done]]。输入：{{input}}',
      workdir: '', config: { vendor: 'antigravity' }, start: false, position: { x: 200, y: 0 } },
  ],
  edges: [
    { id: 'e1', source: 'p1', target: 'p2', on: 'complete' },
    { id: 'e2', source: 'p2', target: 'p1', on: 'complete' },
  ],
  maxVisitsPerNode: 3,
  maxTotalSteps: 7,
};
const t0 = Date.now();
const r = await fetch(`${PANEL}/api/runs`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ graph, input: '1' }),
});
const j = await r.json();
if (!j.runId) { console.log('RUN-FAIL', JSON.stringify(j).slice(0, 150)); process.exit(1); }
console.log('loop run:', j.runId);
const deadline = Date.now() + 300000;
for (;;) {
  await sleep(4000);
  const runs = await (await fetch(`${PANEL}/api/runs`)).json();
  const run = runs.find((x) => x.id === j.runId);
  if (!run) continue;
  if (run.status !== 'running') {
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    console.log(`FINAL: ${run.status} steps=${run.steps} ${secs}s`);
    for (const id of ['p1', 'p2']) {
      const n = run.nodes?.[id] ?? {};
      console.log(` ${id}: visits=${n.visits} status=${n.status} out=${(n.output ?? '').slice(0, 60).replace(/\n/g, '⏎')}`);
    }
    const ok = run.status === 'done' && (run.nodes?.p1?.visits ?? 0) >= 2 && (run.nodes?.p2?.visits ?? 0) >= 1;
    console.log(ok ? 'LOOP-E2E-PASS（续接路径实证）' : 'LOOP-E2E-PARTIAL');
    process.exit(ok ? 0 : 2);
  }
  if (Date.now() > deadline) { console.log('TIMEOUT steps=' + run.steps); process.exit(3); }
}
