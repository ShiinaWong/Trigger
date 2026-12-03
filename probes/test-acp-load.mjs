// Diagnose the ACP session/load + session/prompt chain against a real session.
import { spawn } from 'node:child_process';

const BIN = 'C:/Users/user/AppData/Local/Programs/Devin/resources/app/extensions/windsurf/devin/bin/devin.exe';
const SESSION = process.argv[2] || 'orderly-shelf';
const child = spawn(BIN, ['acp'], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
let buf = '', nextId = 1;
const pending = new Map();
const updates = [];
child.stdout.on('data', (d) => {
  buf += d.toString();
  const lines = buf.split('\n');
  buf = lines.pop() ?? '';
  for (const line of lines) {
    if (!line.trim()) continue;
    let msg; try { msg = JSON.parse(line); } catch { continue; }
    if (msg.id !== undefined && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method === 'session/update') { updates.push(msg.params?.update?.sessionUpdate ?? '?'); }
    else if (msg.method && msg.id !== undefined) {
      // auto-approve permissions, error everything else
      if (msg.method === 'session/request_permission') {
        const opts = msg.params?.options ?? [];
        const pick = opts.find(o => /allow/i.test(o.optionId)) ?? opts[0];
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { outcome: { outcome: 'selected', optionId: pick?.optionId } } }) + '\n');
      } else {
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'unsupported' } }) + '\n');
      }
    }
  }
});
child.stderr.on('data', () => {});
function req(method, params) {
  return new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}
const t = () => Date.now() - t0;
const t0 = Date.now();
const init = await req('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false } } });
console.log(`[${t()}ms] initialize ok. agentCapabilities:`, JSON.stringify(init.result?.agentCapabilities ?? {}));

console.log(`[${t()}ms] authenticating (browser may flash)...`);
const auth = await req('authenticate', { methodId: 'devin-browser' });
console.log(`[${t()}ms] authenticate:`, auth.error ? 'ERR ' + auth.error.message : 'ok');

console.log(`[${t()}ms] session/load ${SESSION} ...`);
const loadP = req('session/load', { sessionId: SESSION, cwd: process.cwd(), mcpServers: [] });
const loadTimeout = new Promise((r) => setTimeout(() => r({ timeout: true }), 30000));
const load = await Promise.race([loadP, loadTimeout]);
if (load.timeout) console.log(`[${t()}ms] session/load TIMED OUT after 30s. updates seen: ${updates.length}`);
else console.log(`[${t()}ms] session/load:`, load.error ? 'ERR ' + load.error.message : 'ok', '| replayed updates:', updates.length);

if (!load.timeout && !load.error) {
  console.log(`[${t()}ms] sending trivial prompt...`);
  updates.length = 0;
  const promptP = req('session/prompt', { sessionId: SESSION, prompt: [{ type: 'text', text: '回复"收到"两个字即可，不要做其他任何事。' }] });
  // watch updates for 25s — prompt resolves only when the turn ENDS
  const start = Date.now();
  let done = false;
  promptP.then((r) => { done = true; console.log(`[${t()}ms] prompt RESOLVED:`, r.error ? 'ERR ' + r.error.message : 'stopReason=' + (r.result?.stopReason ?? '?')); });
  while (Date.now() - start < 25000 && !done) {
    await new Promise((r) => setTimeout(r, 2000));
    if (updates.length) console.log(`[${t()}ms] turn streaming: ${updates.length} updates so far (${[...new Set(updates)].slice(0,5).join(',')})`);
  }
  if (!done) console.log(`[${t()}ms] prompt still pending after 25s (turns resolve only at completion — expected for real tasks)`);
}
child.kill();
process.exit(0);
