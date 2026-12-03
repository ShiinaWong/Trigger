import { statSync } from 'node:fs';
import type { AgentAdapter, AdapterRunContext, AdapterResult } from '../types.js';
import { readSession, lastAssistantText, type SessionSummary } from '../sessionReader.js';

// Observer adapter: attaches to an EXISTING session transcript file (including
// an interactive session the user is driving by hand in another terminal) and
// completes when the session goes quiet — no file growth for `idleMs` and the
// last visible message is from the assistant side.
//
// This is the "读取市面上大部分 agent 的会话" half of the vision: the panel
// doesn't have to spawn the agent at all; it can wire a human-driven Claude
// Code or Codex session into the middle of a trigger graph.
//
// config:
//   path: string                transcript file path (from /api/sessions/scan)
//   vendor: 'claude'|'codex'|'gemini'
//   idleMs?: number             quiet period to count as done, default 8000
//   timeoutMs?: number          give up entirely, default 30 min

export const observerAdapter: AgentAdapter = {
  kind: 'observer',
  async run(ctx: AdapterRunContext): Promise<AdapterResult> {
    const cfg = ctx.config ?? {};
    const path = String(cfg.path ?? '');
    const vendor = String(cfg.vendor ?? 'claude') as SessionSummary['vendor'];
    if (!path) throw new Error('observer 节点需要在 config.path 中指定会话文件路径');
    const idleMs = typeof cfg.idleMs === 'number' ? cfg.idleMs : 8000;
    const timeoutMs = typeof cfg.timeoutMs === 'number' ? cfg.timeoutMs : 30 * 60 * 1000;

    const deadline = Date.now() + timeoutMs;
    let lastSize = -1;
    let lastChange = Date.now();
    let announcedWaiting = false;

    while (Date.now() < deadline) {
      if (ctx.signal.aborted) throw new Error('aborted');
      await new Promise((r) => setTimeout(r, 1500));
      let size = -1;
      try {
        size = statSync(path).size;
      } catch {
        if (!announcedWaiting) {
          announcedWaiting = true;
          ctx.onOutput(`[observer] 等待会话文件出现: ${path}\n`);
        }
        continue;
      }
      if (size !== lastSize) {
        lastSize = size;
        lastChange = Date.now();
        try {
          const msgs = readSession(path, vendor);
          const tail = lastAssistantText(msgs);
          if (tail) ctx.onOutput(`\u001a${tail}`); // \u001a = full-refresh marker, replaced in UI
        } catch {
          // transcript mid-write; try again next tick
        }
        continue;
      }
      const quietFor = Date.now() - lastChange;
      if (size > 0 && quietFor >= idleMs) {
        let msgs;
        try {
          msgs = readSession(path, vendor);
        } catch {
          continue;
        }
        const last = msgs[msgs.length - 1];
        if (last && last.role !== 'user') {
          return { output: lastAssistantText(msgs) };
        }
      }
    }
    throw new Error('observer 等待超时');
  },
};
