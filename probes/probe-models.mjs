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
      }
    } catch { /* */ }
  }
});
child.on('exit', () => process.exit(0));

const init = await send('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false } } });
console.log('init ok:', !init.error);
const auth = await send('authenticate', { methodId: 'devin-browser' });
console.log('auth:', auth.error ? auth.error.message : 'ok');

// candidate 1: cognition-specific defaultConfigOptions
const dco = await send('session/defaultConfigOptions', {});
console.log('defaultConfigOptions:', JSON.stringify(dco.error ?? dco.result).slice(0, 600));

// candidate 2: create a session and read its configOptions (then delete it)
const sn = await send('session/new', { cwd: 'E:\\Devin\\temp\\trigger', mcpServers: [] });
if (sn.result?.sessionId) {
  const sid = sn.result.sessionId;
  const copts = sn.result.configOptions ?? [];
  console.log('session configOptions ids:', copts.map((c) => c.id).join(','));
  const modelOpt = copts.find((c) => c.id === 'model' || /model/i.test(c.category ?? ''));
  if (modelOpt) {
    console.log('MODEL OPTION:', JSON.stringify(modelOpt).slice(0, 1200));
  } else {
    console.log('no model config option found; full:', JSON.stringify(copts).slice(0, 800));
  }
  const del = await send('session/delete', { sessionId: sid });
  console.log('cleanup delete:', del.error ? del.error.message : 'ok');
} else {
  console.log('session/new failed:', JSON.stringify(sn.error).slice(0, 200));
}
child.kill();
process.exit(0);
