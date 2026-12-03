import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
const BIN = 'C:/Users/user/AppData/Local/Programs/Devin/resources/app/extensions/windsurf/devin/bin/devin.exe';
function apiKey() { return readFileSync(join(homedir(), 'AppData/Roaming/devin/credentials.toml'), 'utf-8').match(/api_key\s*=\s*"([^"]+)"/)?.[1]; }
function spawnAcp(tag) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('ELECTRON')) delete env[k];
  delete env.NODE_OPTIONS;
  const child = spawn(BIN, ['acp'], { env, stdio: ['pipe','pipe','pipe'] });
  child.stderr.on('data', () => {});
  child.stdout.setEncoding('utf-8');
  let buf = ''; const pending = new Map(); let nextId = 1;
  child.stdout.on('data', (d) => {
    buf += d; let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
      if (!line) continue;
      let msg; try { msg = JSON.parse(line); } catch { continue; }
      if (msg.id !== undefined && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
      else if (msg.id !== undefined && msg.method) child.stdin.write(JSON.stringify({ jsonrpc:'2.0', id: msg.id, error: { code:-32601, message:'unsupported' } })+'\n');
    }
  });
  const call = (method, params) => new Promise((resolve) => {
    const id = nextId++; pending.set(id, resolve);
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); resolve({ error: { message: 'timeout' } }); } }, 20000);
    child.stdin.write(JSON.stringify({ jsonrpc:'2.0', id, method, params })+'\n');
  });
  return { child, call, tag };
}
const a = spawnAcp('A');
await a.call('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false } } });
await a.call('authenticate', { methodId: 'devin-browser', _meta: { api_key: apiKey() } });
// close a session this process NEVER opened — use a real existing session id
const r = await a.call('session/close', { sessionId: 'petalite-cardboard' });
console.log('close never-opened      ->', r.error ? `ERR ${r.error.code}: ${r.error.message}` : 'OK');
const r2 = await a.call('session/close', { sessionId: 'petalite-cardboard', _meta: { 'cognition.ai/force': true } });
console.log('close never-opened+meta ->', r2.error ? `ERR ${r2.error.code}: ${r2.error.message}` : 'OK');
a.child.kill();
setTimeout(() => process.exit(0), 400);
