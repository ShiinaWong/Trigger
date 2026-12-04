// Panel-side client for the trigger-bridge sidecar living inside antigravity's
// trust boundary. The sidecar writes a rendezvous file with its loopback port
// and UI token; we treat staleness (>60s without heartbeat) as dead.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

interface Rendezvous {
  pid: number;
  time: string;
  port: number | null;
  uiToken: string | null;
  hasLsAddress: boolean;
  hasCsrfToken: boolean;
  phase?: string;
}

function rendezvousPath(): string {
  return join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'trigger', 'antigravity-bridge.json');
}

export function readRendezvous(): Rendezvous | null {
  try {
    const p = rendezvousPath();
    if (!existsSync(p)) return null;
    const rv = JSON.parse(readFileSync(p, 'utf8')) as Rendezvous;
    if (!rv.port || !rv.uiToken) return null;
    // heartbeat cadence is 20s — anything older than 90s is a corpse
    if (Date.now() - Date.parse(rv.time) > 90_000) return null;
    return rv;
  } catch {
    return null;
  }
}

export function antigravityBridgeAvailable(): boolean {
  return readRendezvous() !== null;
}

async function callApi(path: string, body: Record<string, unknown>, timeoutMs = 30_000): Promise<unknown> {
  const rv = readRendezvous();
  if (!rv) throw new Error('antigravity bridge not available (sidecar not running — restart antigravity)');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`http://127.0.0.1:${rv.port}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-sidecar-token': rv.uiToken! },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`bridge ${path} → ${res.status}: ${text.slice(0, 200)}`);
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  } finally {
    clearTimeout(timer);
  }
}

/** create a new antigravity conversation with an initial prompt. Returns raw agentapi output. */
export async function agyNewConversation(message: string, opts: { model?: string; projectId?: string } = {}): Promise<unknown> {
  return callApi('/_sidecar/new-conversation', { message, model: opts.model, projectId: opts.projectId });
}

/** inject a message into an existing conversation */
export async function agySendMessage(conversationId: string, message: string, opts: { title?: string; projectId?: string } = {}): Promise<unknown> {
  return callApi('/_sidecar/send-message', { conversationId, message, title: opts.title, projectId: opts.projectId });
}

export async function agyGetMetadata(conversationId: string): Promise<unknown> {
  return callApi('/_sidecar/get-conversation-metadata', { conversationId });
}
