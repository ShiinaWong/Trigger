import { spawn } from 'node:child_process';
const DEVIN = 'C:\\Users\\user\\AppData\\Local\\Programs\\Devin\\resources\\app\\extensions\\windsurf\\devin\\bin\\devin.exe';
const child = spawn(DEVIN, ['acp'], { stdio: ['pipe', 'pipe', 'pipe'] });
let buf = '';
const pending = new Map();
let nextId = 1;
function send(method, params) {
  return new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}
child.stdout.on('data', (d) => {
  buf += d.toString();
  const lines = buf.split('\n');
  buf = lines.pop() ?? '';
  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id !== undefined && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      } else if (msg.method && msg.id !== undefined) {
        // auto-approve any permission requests
        if (msg.method === 'session/request_permission') {
          const opts = msg.params?.options ?? [];
          const pick = opts.find((o) => /allow/i.test(o.optionId)) ?? opts[0];
          child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { outcome: { outcome: 'selected', optionId: pick?.optionId } } }) + '\n');
        }
      }
    } catch { /* */ }
  }
});
child.on('exit', () => process.exit(0));

await send('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false } } });

await send("authenticate", { methodId: "devin-browser" }); // KEY TEST
// sessions, session/new works right away
const sn = await send('session/new', { cwd: 'E:\\Devin\\temp\\trigger', mcpServers: [] });
if (sn.error) {
  console.log('SESSION/NEW WITHOUT AUTH:', sn.error.message.slice(0, 150));
  console.log('=> daemon does NOT hold credentials — auth is per-acp-process');
} else {
  console.log('*** SESSION/NEW WORKED WITHOUT AUTH — daemon DOES hold credentials!');
  const copts = sn.result?.configOptions ?? [];
  for (const c of copts) {
    console.log(`\nCONFIG ${c.id} (${c.name}) current=${c.currentValue}`);
    for (const o of c.options ?? []) console.log(`  - ${o.value} : ${o.name}`);
  }
  await send('session/delete', { sessionId: sn.result.sessionId });
}
child.kill();
process.exit(0);
