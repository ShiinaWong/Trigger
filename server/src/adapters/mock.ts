import type { AgentAdapter, AdapterRunContext, AdapterResult } from '../types.js';

// Mock agent: simulates an AI agent offline so the whole panel (triggers,
// loops, conditions) can be demoed and tested without any CLI installed.
//
// config:
//   delayMs?: number            base latency, default 1200
//   response?: string           text emitted every visit (may contain [[trigger:x]])
//   sequence?: string[]         per-visit responses; visit n uses sequence[min(n-1, len-1)]
//   echoPrompt?: boolean        if true, prepend a digest of the received prompt

export const mockAdapter: AgentAdapter = {
  kind: 'mock',
  async run(ctx: AdapterRunContext): Promise<AdapterResult> {
    const cfg = ctx.config ?? {};
    const delayMs = typeof cfg.delayMs === 'number' ? cfg.delayMs : 1200;
    const seq = Array.isArray(cfg.sequence) ? (cfg.sequence as string[]) : null;
    let body = seq
      ? String(seq[Math.min(ctx.visit - 1, seq.length - 1)])
      : String(cfg.response ?? 'mock agent 完成。');
    if (cfg.echoPrompt) {
      const digest = ctx.prompt.replace(/\s+/g, ' ').slice(0, 120);
      body = `[收到任务] ${digest}${ctx.prompt.length > 120 ? '…' : ''}\n\n${body}`;
    }

    if (ctx.signal.aborted) throw new Error('aborted');
    // stream the text in small chunks so the UI feels alive
    const chunkSize = 24;
    const totalMs = delayMs;
    const chunks = Math.max(1, Math.ceil(body.length / chunkSize));
    const perChunk = Math.max(30, Math.floor(totalMs / chunks));
    let output = '';
    for (let i = 0; i < chunks; i++) {
      if (ctx.signal.aborted) throw new Error('aborted');
      await sleep(perChunk, ctx.signal);
      const piece = body.slice(i * chunkSize, (i + 1) * chunkSize);
      output += piece;
      ctx.onOutput(piece);
    }
    return { output };
  },
};

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(new Error('aborted'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}
