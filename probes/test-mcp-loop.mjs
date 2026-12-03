// End-to-end control-plane test: two simulated MCP agents run a review loop
// through the real engine — writer ⇄ reviewer, trigger-driven loopback.
// Each simulated agent uses its own MCP session id + pairing code, exactly
// like real agents going through per-session stdio bridges.

import { randomUUID } from 'node:crypto';

const BASE = 'http://localhost:4319';

function makeClient(sessionId) {
  return async function callTool(name, args) {
    const r = await fetch(`${BASE}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'mcp-session-id': sessionId },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Math.floor(Math.random() * 1e6),
        method: 'tools/call',
        params: { name, arguments: args },
      }),
    });
    const j = await r.json();
    if (j.error) throw new Error(j.error.message);
    const text = j.result?.content?.[0]?.text ?? '';
    try {
      return JSON.parse(text);
    } catch {
      return { raw: text };
    }
  };
}

const sessNode = (id, label, x, y, extra = {}) => ({
  id,
  type: 'agent',
  label,
  adapter: 'session',
  promptTemplate: '任务：{{input}}',
  config: { vendor: 'codex', tier: 'mcp', timeoutMs: 60000 },
  position: { x, y },
  ...extra,
});

const graph = {
  id: 'mcp-e2e-test',
  name: 'MCP 链路测试',
  maxVisitsPerNode: 4,
  maxTotalSteps: 20,
  nodes: [
    sessNode('writer', '写手', 100, 100, { start: true }),
    sessNode('reviewer', '审稿', 400, 100),
  ],
  edges: [
    { id: 'e1', source: 'writer', target: 'reviewer', on: 'complete' },
    { id: 'e2', source: 'reviewer', target: 'writer', on: 'trigger:needs-revision' },
  ],
};

async function pairingCode(nodeId) {
  const r = await fetch(`${BASE}/api/nodes/${nodeId}/kick`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label: nodeId, triggers: [] }),
  });
  return (await r.json()).code;
}

// one simulated agent: joins with its pairing code, then loops await→work→done
function runAgent(name, code, behavior) {
  const callTool = makeClient(randomUUID());
  return (async () => {
    const joined = await callTool('trigger_join', { code, label: name });
    if (joined.error) throw new Error(`${name} join failed: ${joined.error}`);
    console.log(`[${name}] joined node ${joined.nodeId}`);
    let visits = 0;
    for (;;) {
      const awaited = await callTool('trigger_await', { holdSeconds: 12 });
      if (awaited.status !== 'next-task') {
        console.log(`[${name}] no more work (${awaited.status})`);
        return;
      }
      visits += 1;
      const decision = behavior(visits, awaited.task);
      console.log(`[${name}] round ${visits} → trigger=${decision.trigger ?? '-'}`);
      const done = await callTool('trigger_done', decision);
      if (done.status === 'next-task') {
        visits += 1;
        console.log(`[${name}] chained round ${visits}`);
        await callTool('trigger_done', behavior(visits, done.task));
      }
    }
  })().catch((err) => console.error(`[${name}] fatal:`, err.message));
}

async function main() {
  const writerCode = await pairingCode('writer');
  const reviewerCode = await pairingCode('reviewer');
  console.log('pairing codes:', writerCode, reviewerCode);

  const r = await fetch(`${BASE}/api/runs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ graph, input: '写一首关于月亮的短诗并互审两轮' }),
  });
  const { runId } = await r.json();
  console.log('run started:', runId);

  const writerAgent = runAgent('写手', writerCode, (round) => ({
    summary: round === 1 ? '诗歌v1：月亮真圆像个饼。' : '诗歌v2：清辉泻地，如霜覆瓦。',
  }));

  const reviewerAgent = runAgent('审稿', reviewerCode, (round) =>
    round === 1
      ? { trigger: 'needs-revision', summary: '打回：比喻太俗。' }
      : { trigger: 'approved', summary: '通过：意象到位。' },
  );

  // wait for the flow to quiesce
  await new Promise((r) => setTimeout(r, 9000));

  const runs = await fetch(`${BASE}/api/runs`).then((x) => x.json());
  const run = runs.find((x) => x.id === runId);
  console.log('\n=== RESULT ===');
  console.log('status:', run.status, '| steps:', run.steps);
  for (const [id, n] of Object.entries(run.nodes)) {
    console.log(` ${id}: ${n.status} visits=${n.visits} triggers=${n.triggers.join(',') || '-'}`);
  }
  for (const e of run.events.filter((e) => ['edge-fire', 'run-end'].includes(e.kind))) {
    console.log('  ', e.kind, '·', e.message.slice(0, 80));
  }

  const pass =
    run.nodes.writer.visits === 2 &&
    run.nodes.reviewer.visits === 2 &&
    (run.nodes.writer.output ?? '').includes('清辉泻地');
  console.log(pass ? '\n✓ MCP 全链路测试通过' : '\n✗ 测试未达预期');

  // agents are still long-polling; don't hang the test
  process.exit(pass ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
