import type { Graph, RunState } from './types';

export async function fetchGraphs(): Promise<Graph[]> {
  const r = await fetch('/api/graphs');
  return r.json();
}

export async function saveGraph(graph: Graph): Promise<void> {
  await fetch('/api/graphs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(graph),
  });
}

export async function deleteGraph(id: string): Promise<void> {
  await fetch(`/api/graphs/${id}`, { method: 'DELETE' });
}

export async function startRun(graph: Graph, input: string): Promise<string> {
  const r = await fetch('/api/runs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ graph, input }),
  });
  const j = (await r.json()) as { runId: string };
  return j.runId;
}

export async function stopRun(id: string): Promise<void> {
  await fetch(`/api/runs/${id}/stop`, { method: 'POST' });
}

export async function fetchAdapters(): Promise<{ kind: string; unavailableReason: string | null }[]> {
  const r = await fetch('/api/adapters');
  return r.json();
}

export async function fetchExamples(): Promise<{ name: string; graph: Graph }[]> {
  const r = await fetch('/api/examples');
  return r.json();
}

export function connectWs(onMessage: (msg: { type: string; run?: RunState; runs?: RunState[] }) => void): WebSocket {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  let ws: WebSocket;
  let lastMessage = Date.now();
  let closed = false;
  const open = () => {
    ws = new WebSocket(`${proto}://${location.host}/ws`);
    lastMessage = Date.now();
    ws.onmessage = (ev) => {
      lastMessage = Date.now();
      try {
        onMessage(JSON.parse(ev.data as string));
      } catch {
        // ignore malformed frames
      }
    };
    ws.onclose = () => {
      if (closed) return;
      setTimeout(open, 1500);
    };
  };
  open();
  // half-open watchdog: sleep/hibernate kills TCP without firing onclose — the
  // socket then sits silent forever. the server's 20s heartbeat means ANY 50s
  // silence is proof of death: force-close and let the reconnect cycle heal.
  const watchdog = setInterval(() => {
    if (Date.now() - lastMessage > 50000) {
      try { ws.close(); } catch { /* already dead */ }
      lastMessage = Date.now(); // don't spam-close while the server is down
    }
  }, 10000);
  // the watchdog lives as long as the page — correct lifetime for this app.
  // note: the returned socket is only the FIRST connection; callers use it
  // fire-and-forget (the reconnect cycle keeps feeding onMessage regardless).
  void watchdog;
  return ws!;
}
