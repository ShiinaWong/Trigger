import { readdirSync, statSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

// Passive session readers: parse transcripts written by popular agent CLIs
// so the panel can *observe* sessions — including interactive ones the user
// opened by hand — not only sessions the panel spawned itself.
//
// Supported formats:
//   claude  ~/.claude/projects/<slug>/<session>.jsonl   (one JSON object per line)
//   codex   ~/.codex/sessions/**/rollout-*.jsonl
//   gemini  ~/.gemini/tmp/<proj>/chats/session-*.json

export interface SessionSummary {
  vendor: 'claude' | 'codex' | 'gemini';
  path: string;
  mtime: number;
  size: number;
}

export interface SessionMessage {
  role: 'user' | 'assistant' | 'other';
  text: string;
  ts?: number;
}

function scanDir(dir: string, match: (name: string) => boolean, vendor: SessionSummary['vendor'], depth = 0): SessionSummary[] {
  const out: SessionSummary[] = [];
  if (depth > 4 || !existsSync(dir)) return out;
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    const p = join(dir, name);
    try {
      const st = statSync(p);
      if (st.isDirectory()) {
        out.push(...scanDir(p, match, vendor, depth + 1));
      } else if (match(name)) {
        out.push({ vendor, path: p, mtime: st.mtimeMs, size: st.size });
      }
    } catch {
      // ignore unreadable entries
    }
  }
  return out;
}

export function scanSessions(limit = 30): SessionSummary[] {
  const home = homedir();
  const all: SessionSummary[] = [
    ...scanDir(join(home, '.claude', 'projects'), (n) => n.endsWith('.jsonl'), 'claude'),
    ...scanDir(join(home, '.codex', 'sessions'), (n) => n.endsWith('.jsonl'), 'codex'),
    ...scanDir(join(home, '.gemini', 'tmp'), (n) => n.startsWith('session-') && n.endsWith('.json'), 'gemini'),
  ];
  return all.sort((a, b) => b.mtime - a.mtime).slice(0, limit);
}

function extractText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (part && typeof part === 'object' && 'text' in part) return String((part as { text: unknown }).text);
        return '';
      })
      .filter(Boolean)
      .join('\n');
  }
  return '';
}

export function readClaudeSession(path: string): SessionMessage[] {
  const lines = readFileSync(path, 'utf8').split('\n').filter(Boolean);
  const msgs: SessionMessage[] = [];
  for (const line of lines) {
    try {
      const obj = JSON.parse(line) as Record<string, unknown>;
      const type = obj.type as string | undefined;
      if (type !== 'user' && type !== 'assistant') continue;
      const msg = obj.message as { role?: string; content?: unknown } | undefined;
      const text = extractText(msg?.content ?? obj.content);
      if (!text) continue;
      msgs.push({
        role: type,
        text,
        ts: obj.timestamp ? Date.parse(String(obj.timestamp)) : undefined,
      });
    } catch {
      // skip malformed lines
    }
  }
  return msgs;
}

export function readCodexSession(path: string): SessionMessage[] {
  const lines = readFileSync(path, 'utf8').split('\n').filter(Boolean);
  const msgs: SessionMessage[] = [];
  for (const line of lines) {
    try {
      const obj = JSON.parse(line) as Record<string, unknown>;
      // codex rollout lines: { type: "response_item", payload: { type:"message", role, content } }
      const payload = (obj.payload ?? obj) as Record<string, unknown>;
      if (payload.type !== 'message' && obj.type !== 'message') continue;
      const role = String(payload.role ?? 'other');
      const text = extractText(payload.content);
      if (!text) continue;
      msgs.push({
        role: role === 'user' ? 'user' : role === 'assistant' ? 'assistant' : 'other',
        text,
        ts: obj.timestamp ? Date.parse(String(obj.timestamp)) : undefined,
      });
    } catch {
      // skip
    }
  }
  return msgs;
}

export function readGeminiSession(path: string): SessionMessage[] {
  const obj = JSON.parse(readFileSync(path, 'utf8')) as { messages?: unknown[] };
  const msgs: SessionMessage[] = [];
  for (const m of obj.messages ?? []) {
    const mm = m as Record<string, unknown>;
    const role = String(mm.type ?? mm.role ?? 'other');
    const text = extractText(mm.content);
    if (!text) continue;
    msgs.push({
      role: role === 'user' ? 'user' : role === 'gemini' || role === 'model' || role === 'assistant' ? 'assistant' : 'other',
      text,
      ts: mm.timestamp ? Date.parse(String(mm.timestamp)) : undefined,
    });
  }
  return msgs;
}

export function readSession(path: string, vendor: SessionSummary['vendor']): SessionMessage[] {
  if (vendor === 'claude') return readClaudeSession(path);
  if (vendor === 'codex') return readCodexSession(path);
  return readGeminiSession(path);
}

/** Last assistant-side text in the transcript — used as the node's output. */
export function lastAssistantText(msgs: SessionMessage[]): string {
  for (let i = msgs.length - 1; i >= 0; i--) {
    if (msgs[i].role === 'assistant') return msgs[i].text;
  }
  return msgs.length ? msgs[msgs.length - 1].text : '';
}
