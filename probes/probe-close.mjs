// probe: session/close param shape + cross-process release semantics
import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

function apiKey() {
  const p = join(homedir(), 'AppData/Roaming/devin/credentials.toml');
  return readFileSync(p, 'utf-8').match(/api_key\s*=\s*"([^"]+)"/)?.[1];
}

function spawnAcp(tag) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (k.startsWith('ELECTRON')) delete env[k];
  delete env.NODE_OPTIONS;
  const child = spawn('C:/Users/user/AppData/Local/Programs/Devin/resources/app/extensions/windsurf/devin/bin/devin.exe', ['acp'], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  child.stderr.on('data', (d) => { const s = d.toString().trim(); if (s) console.log('[stderr]', s.slice(0, 160)); });
  child.stdout.setEncoding('utf-8');
  let buf = '';
  const pending = new Map();
  let nextId = 1;
  child.stdout.on('data', (d) => {
    buf += d;
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { continue; }
      if (msg.id !== undefined && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      } else if (msg.method === 'session/request_permission') {
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result: { outcome: { outcome: 'selected', optionId: msg.params?.options?.[0]?.optionId ?? 'allow' } } }) + '\n');
      } else if (msg.id !== undefined && msg.method) {
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: 'unsupported' } }) + '\n');
      }
    }
  });
  const call = (method, params) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, resolve);
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); resolve({ error: { message: 'timeout 20s' } }); } }, 20000);
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  return { child, call, tag };
}

async function boot(t) {
  const init = await t.call('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false } } });
  if (init.error) throw new Error('init: ' + init.error.message);
  const auth = await t.call('authenticate', { methodId: 'devin-browser', _meta: { api_key: apiKey() } });
  if (auth.error) throw new Error('auth: ' + auth.error.message);
  console.log(t.tag, 'authed');
}

const cwd = 'E:/Devin/temp';
const a = spawnAcp('A');
await boot(a);
const created = await a.call('session/new', { cwd, mcpServers: [], _meta: { 'cognition.ai/persistOnCreate': true } });
if (created.error) { console.log('session/new failed:', created.error.message); process.exit(1); }
const sid = created.result.sessionId;
console.log('created session:', sid);

// test 1: close WITH _meta (current implementation)
const c1 = await a.call('session/close', { sessionId: sid, _meta: { 'cognition.ai/force': true } });
console.log('close WITH _meta   ->', c1.error ? `ERR ${c1.error.code}: ${c1.error.message}` : 'OK');

// test 2: close WITHOUT _meta
const c2 = await a.call('session/close', { sessionId: sid });
console.log('close WITHOUT meta ->', c2.error ? `ERR ${c2.error.code}: ${c2.error.message}` : 'OK');

// test 3: cross-process load after close
const b = spawnAcp('B');
await boot(b);
const ld = await b.call('session/load', { sessionId: sid, cwd, mcpServers: [] });
console.log('B load after close ->', ld.error ? `ERR: ${ld.error.message}` : 'OK — 跨进程接管成功!');

// test 4: without any close at all — create second session in A, try load from B directly
const created2 = await a.call('session/new', { cwd, mcpServers: [], _meta: { 'cognition.ai/persistOnCreate': true } });
const sid2 = created2.result?.sessionId;
if (sid2) {
  // note: session/new may not count as "open" ownership — test load from B
  const ld2 = await b.call('session/load', { sessionId: sid2, cwd, mcpServers: [] });
  console.log('B load never-closed ->', ld2.error ? `ERR: ${ld2.error.message}` : 'OK');
  // cleanup
  await a.call('_cognition.ai/session/delete', { sessionId: sid2 }).catch(() => {});
}
await a.call('_cognition.ai/session/delete', { sessionId: sid }).catch(() => {});
a.child.kill(); b.child.kill();
setTimeout(() => process.exit(0), 500);
