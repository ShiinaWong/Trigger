import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import type { VendorAdapter, TranscriptEntry } from './types.js';
import type { SessionInfo } from '../types.js';

// Antigravity (Google's IDE): the real conversation store is NOT in the IDE's
// state.vscdb (the chat.ChatSessionStore keys there are empty decoys) — it lives in
//   ~/.gemini/antigravity/conversation_summaries.db   (index: title, times, status)
//   ~/.gemini/antigravity/conversations/<uuid>.db     (per-conversation steps, protobuf)
// The summaries db carries exact UI titles and ISO-nanosecond last_modified_time,
// plus a FTS mirror table with plain user_body/agent_body text we use for transcripts.
// Control path stays MCP self-registration; transcripts here are observer-grade.

function agyRoot(): string {
  return join(homedir(), '.gemini', 'antigravity');
}

function summariesDbPath(): string {
  return join(agyRoot(), 'conversation_summaries.db');
}

function openDb(path: string): DatabaseSync | null {
  try {
    return new DatabaseSync(path, { readOnly: true } as ConstructorParameters<typeof DatabaseSync>[1]);
  } catch {
    return null;
  }
}

/** parse "2026-11-11 10:15:10.8628882+00:00" (space separator, nanoseconds) to ms */
function parseAgyTime(s: string | null | undefined): number {
  if (!s) return 0;
  // normalise: space → T, trim fractional seconds to 3 digits
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?([+-]\d{2}:?\d{2}|Z)?$/);
  if (!m) return 0;
  const frac = (m[3] ?? '').slice(0, 3).padEnd(3, '0');
  const iso = `${m[1]}T${m[2]}.${frac}${m[4] ?? 'Z'}`;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
}

interface SummaryRow {
  conversation_id: string;
  title: string | null;
  preview: string | null;
  step_count: number;
  last_modified_time: string | null;
  workspace_uris: string | null;
  status: string | null;
}

function workspaceToCwd(workspaceUris: string | null): string | undefined {
  if (!workspaceUris) return undefined;
  try {
    const parsed = JSON.parse(workspaceUris) as string[] | { uris?: string[] };
    const first = Array.isArray(parsed) ? parsed[0] : parsed.uris?.[0];
    if (!first) return undefined;
    if (first.startsWith('file:///')) {
      return decodeURIComponent(first.slice(8)).replace(/\//g, '\\');
    }
    return first;
  } catch {
    return undefined;
  }
}

export const antigravityVendor: VendorAdapter = {
  vendor: 'antigravity',

  async listSessions(): Promise<SessionInfo[]> {
    const p = summariesDbPath();
    if (!existsSync(p)) return [];
    const db = openDb(p);
    if (!db) return [];
    try {
      const rows = db
        .prepare(
          'SELECT conversation_id, title, preview, step_count, last_modified_time, workspace_uris, status ' +
            'FROM conversation_summaries ORDER BY last_modified_time DESC',
        )
        .all() as unknown as SummaryRow[];
      const out: SessionInfo[] = [];
      const seen = new Set<string>();
      for (const row of rows) {
        seen.add(row.conversation_id);
        const mtime = parseAgyTime(row.last_modified_time);
        const convPath = join(agyRoot(), 'conversations', `${row.conversation_id}.db`);
        // many conversations never get a generated title; their preview holds
        // the opening summary the UI falls back to as well
        const title = row.title?.trim();
        const preview = row.preview?.replace(/\s+/g, ' ').trim();
        const name = title || (preview ? (preview.length > 40 ? `${preview.slice(0, 40)}…` : preview) : '') || `antigravity ${row.conversation_id.slice(0, 8)}`;
        out.push({
          vendor: 'antigravity',
          sessionId: row.conversation_id,
          name,
          path: existsSync(convPath) ? convPath : undefined,
          mtime: mtime || (existsSync(convPath) ? statSync(convPath).mtimeMs : 0),
          cwd: workspaceToCwd(row.workspace_uris),
        });
      }
      // very fresh conversations can exist on disk before the summaries index
      // catches up — union them in rather than dropping them
      try {
        const convDir = join(agyRoot(), 'conversations');
        for (const f of readdirSync(convDir)) {
          if (!f.endsWith('.db')) continue;
          const id = f.replace(/\.db$/, '');
          if (seen.has(id)) continue;
          out.push({
            vendor: 'antigravity',
            sessionId: id,
            name: `antigravity ${id.slice(0, 8)}`,
            path: join(convDir, f),
            mtime: statSync(join(convDir, f)).mtimeMs,
          });
        }
      } catch {
        // conversations dir missing — summaries alone are fine
      }
      return out.sort((a, b) => b.mtime - a.mtime);
    } catch {
      return [];
    } finally {
      try {
        db.close();
      } catch {
        // ignore
      }
    }
  },

  async readTranscript(path: string): Promise<TranscriptEntry[]> {
    // path is conversations/<uuid>.db — but the clean text lives in the FTS
    // mirror of conversation_summaries.db, keyed by the same uuid
    const id = path.replace(/\\/g, '/').split('/').pop()?.replace(/\.db$/, '') ?? '';
    const sp = summariesDbPath();
    if (!id || !existsSync(sp)) return [];
    const db = openDb(sp);
    if (!db) return [];
    try {
      const rows = db
        .prepare('SELECT chunk_index, user_body, agent_body FROM conversations_fts WHERE conversation_id = ? ORDER BY chunk_index')
        .all(id) as unknown as { chunk_index: number; user_body: string | null; agent_body: string | null }[];
      const out: TranscriptEntry[] = [];
      for (const row of rows) {
        if (row.user_body?.trim()) out.push({ role: 'user', text: row.user_body.trim() });
        if (row.agent_body?.trim()) out.push({ role: 'assistant', text: row.agent_body.trim() });
      }
      return out;
    } catch {
      return [];
    } finally {
      try {
        db.close();
      } catch {
        // ignore
      }
    }
  },
};
