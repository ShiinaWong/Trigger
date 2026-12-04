// Antigravity bridge end-to-end probe. Run after antigravity restart loads
// the trigger-bridge sidecar. Validates: rendezvous → SDK API reachability →
// new-conversation shape → send-message round-trip → transcript on disk.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const rvPath = join(process.env.APPDATA, 'trigger', 'antigravity-bridge.json');
if (!existsSync(rvPath)) {
  console.log('FAIL: no rendezvous file — sidecar not running. Restart antigravity?');
  process.exit(1);
}
const rv = JSON.parse(readFileSync(rvPath, 'utf8'));
console.log(`rendezvous: pid=${rv.pid} port=${rv.port} phase=${rv.phase} lsAddr=${rv.hasLsAddress} csrf=${rv.hasCsrfToken}`);

async function api(path, body) {
  const res = await fetch(`http://127.0.0.1:${rv.port}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-sidecar-token': rv.uiToken },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text.slice(0, 600) };
}

// 1. new-conversation — the core primitive
const created = await api('/_sidecar/new-conversation', {
  message: 'Reply with exactly: BRIDGE-PROBE-OK',
  model: 'flash_lite',
});
console.log(`new-conversation → ${created.status}: ${created.body}`);

// try to extract a conversation id from whatever shape came back
const idMatch = created.body.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
if (!idMatch) {
  console.log('NOTE: no uuid in response — inspect shape above, may need metadata lookup');
  process.exit(0);
}
const convId = idMatch[0];
console.log(`conversation id: ${convId}`);

// 2. wait for the agent to work, then read transcript from disk
console.log('waiting 20s for agent turn...');
await new Promise(r => setTimeout(r, 20000));
const transcriptPath = join(process.env.USERPROFILE, '.gemini', 'antigravity', 'brain', convId, '.system_generated', 'logs', 'transcript.jsonl');
console.log(`transcript exists: ${existsSync(transcriptPath)}`);
if (existsSync(transcriptPath)) {
  const lines = readFileSync(transcriptPath, 'utf8').trim().split('\n');
  const last = lines[lines.length - 1] ?? '';
  console.log(`transcript: ${lines.length} steps, last: ${last.slice(0, 300)}`);
  const hasProbeOk = readFileSync(transcriptPath, 'utf8').includes('BRIDGE-PROBE-OK');
  console.log(`BRIDGE-PROBE-OK in transcript: ${hasProbeOk}`);
}

// 3. send-message round-trip
const sent = await api('/_sidecar/send-message', { conversationId: convId, message: 'Reply with exactly: ROUNDTRIP-OK' });
console.log(`send-message → ${sent.status}: ${sent.body}`);
console.log('waiting 20s for second turn...');
await new Promise(r => setTimeout(r, 20000));
if (existsSync(transcriptPath)) {
  const hasRoundtrip = readFileSync(transcriptPath, 'utf8').includes('ROUNDTRIP-OK');
  console.log(`ROUNDTRIP-OK in transcript: ${hasRoundtrip}`);
}
console.log('PROBE-DONE');
