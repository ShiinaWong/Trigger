import { readdirSync, statSync, existsSync, copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import type { VendorAdapter, TranscriptEntry } from './types.js';
import type { SessionInfo } from '../types.js';

// Devin has TWO session stores:
//
// 1. %APPDATA%/Devin/cli/sessions.db — the central CLI/daemon store (multi-GB).
//    Tables: sessions(id=codename, title, working_directory, created_at,
//    last_activity_at) and message_nodes(session_id, chat_message JSON,
//    created_at). This is what `devin list` reads — complete local history,
//    real titles, exact activity timestamps. PRIMARY source.
//
// 2. %APPDATA%/Devin/User/acp-messages/<hash>.db — per-session mirrors the IDE
//    keeps for open tabs. Subset of (1). FALLBACK when the cli store is absent.
//
// WAL caveat: a read-only connection cannot perform wal recovery, so sessions
// whose tail lives in an unrecovered wal read as truncated/empty. For the small
// acp dbs we copy db+wal to temp and let recovery run on the copy; the multi-GB
// cli store cannot be copied, so its wal tail (at most the last few messages of
// live sessions) may be invisible until the owning process checkpoints.

function cliDbPath(): string {
  const appData = process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming');
  return join(appData, 'Devin', 'cli', 'sessions.db');
}

function acpDir(): string {
  const appData = process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming');
  return join(appData, 'Devin', 'User', 'acp-messages');
}

function openDb(path: string): DatabaseSync | null {
  try {
    return new DatabaseSync(path, { readOnly: true } as ConstructorParameters<typeof DatabaseSync>[1]);
  } catch {
    return null;
  }
}

// ---------- cli sessions.db (primary) ----------

interface CliSessionRow {
  id: string;
  title: string | null;
  working_directory: string | null;
  created_at: number;
  last_activity_at: number;
}

function listCliSessions(): SessionInfo[] | null {
  const p = cliDbPath();
  if (!existsSync(p)) return null;
  const db = openDb(p);
  if (!db) return null;
  try {
    const rows = db
      .prepare('SELECT id, title, working_directory, created_at, last_activity_at FROM sessions')
      .all() as unknown as CliSessionRow[];
    return rows
      .map((r) => ({
        vendor: 'devin' as const,
        sessionId: r.id,
        name: r.title?.trim() || `devin ${r.id}`,
        // fragment after # carries the session id for readTranscript
        path: `${p}#${r.id}`,
        mtime: (r.last_activity_at ?? r.created_at ?? 0) * 1000,
        cwd: r.working_directory ?? undefined,
      }))
      .sort((a, b) => b.mtime - a.mtime);
  } catch {
    return null;
  } finally {
    try {
      db.close();
    } catch {
      // ignore
    }
  }
}

interface MessageNodeRow {
  chat_message: string;
  created_at: number;
}

function readCliTranscript(sessionId: string): TranscriptEntry[] {
  const p = cliDbPath();
  const db = openDb(p);
  if (!db) return [];
  try {
    const rows = db
      .prepare('SELECT chat_message, created_at FROM message_nodes WHERE session_id = ? ORDER BY row_id')
      .all(sessionId) as unknown as MessageNodeRow[];
    const out: TranscriptEntry[] = [];
    for (const row of rows) {
      try {
        const msg = JSON.parse(row.chat_message) as { role?: string; content?: unknown };
        const role = msg.role === 'user' ? 'user' : msg.role === 'assistant' ? 'assistant' : 'other';
        if (role === 'other') continue; // tool noise
        const text = typeof msg.content === 'string' ? msg.content : '';
        if (!text.trim()) continue;
        out.push({ role, text, ts: row.created_at ? row.created_at * 1000 : undefined });
      } catch {
        // unparseable node — skip
      }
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
}

// ---------- acp-messages fallback (legacy path) ----------

interface DevinMessageRow {
  position: number;
  kind: string;
  payload: string;
}

/** open a live WAL database, copying to temp if the direct open fails or reads empty with a big wal */
function openAcpDbResilient(path: string): { db: DatabaseSync; cleanup: () => void } | null {
  const needsCopy = (db: DatabaseSync): boolean => {
    // if the wal holds data but we read zero rows, recovery never ran — must copy
    try {
      const walSize = statSync(path + '-wal').size;
      if (walSize > 4096) {
        const cnt = db.prepare('SELECT COUNT(*) c FROM messages').get() as { c: number };
        if (cnt.c === 0) return true;
      }
    } catch {
      // no wal — fine
    }
    return false;
  };

  const direct = openDb(path);
  if (direct) {
    try {
      direct.prepare('SELECT COUNT(*) FROM messages').get();
      if (!needsCopy(direct)) return { db: direct, cleanup: () => {} };
    } catch {
      // fall through to copy
    }
    try {
      direct.close();
    } catch {
      // ignore
    }
  }
  // copy db + wal into temp; opening the copy read-write lets wal recovery run
  try {
    const tmp = join(tmpdir(), `trigger-devin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    mkdirSync(tmp, { recursive: true });
    const base = path.replace(/\.db$/, '');
    for (const ext of ['.db', '.db-wal']) {
      try {
        copyFileSync(base + ext, join(tmp, 'copy' + ext));
      } catch {
        if (ext === '.db') throw new Error('db copy failed');
      }
    }
    // NOTE: no readOnly here — wal recovery must be allowed to write to the copy
    const copy = new DatabaseSync(join(tmp, 'copy.db'));
    return {
      db: copy,
      cleanup: () => {
        try {
          copy.close();
        } catch {
          // ignore
        }
        try {
          rmSync(tmp, { recursive: true, force: true });
        } catch {
          // ignore
        }
      },
    };
  } catch {
    return null;
  }
}

function extractPieces(payloadJson: string): { role: 'user' | 'assistant' | 'other'; text: string; streamId?: string }[] {
  try {
    const obj = JSON.parse(payloadJson) as {
      kind?: string;
      content?: { sessionUpdate?: string; content?: { type?: string; text?: string }; _meta?: Record<string, unknown> }[];
    };
    const role: 'user' | 'assistant' | 'other' =
      obj.kind === 'user_message' ? 'user' : obj.kind === 'agent_message' ? 'assistant' : 'other';
    const pieces: { role: 'user' | 'assistant' | 'other'; text: string; streamId?: string }[] = [];
    for (const c of obj.content ?? []) {
      const text = c?.content?.text;
      if (!text) continue;
      const streamId = c?._meta?.['cognition.ai/streamingMessageId'] as string | undefined;
      pieces.push({ role, text, streamId });
    }
    return pieces;
  } catch {
    return [];
  }
}

function readAcpMessages(db: DatabaseSync): TranscriptEntry[] {
  const rows = db.prepare('SELECT position, kind, payload FROM messages ORDER BY position').all() as unknown as DevinMessageRow[];
  const merged: TranscriptEntry[] = [];
  let curKey = '';
  for (const row of rows) {
    for (const piece of extractPieces(row.payload)) {
      const key = `${piece.role}:${piece.streamId ?? `row${row.position}`}`;
      const last = merged[merged.length - 1];
      if (piece.role !== 'other' && last && curKey === key) {
        last.text += piece.text;
      } else {
        merged.push({ role: piece.role, text: piece.text });
        curKey = key;
      }
    }
  }
  return merged.filter((m) => m.text.trim());
}

function listAcpSessions(): SessionInfo[] {
  const dir = acpDir();
  if (!existsSync(dir)) return [];
  let files: string[] = [];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.db'));
  } catch {
    return [];
  }
  const out: SessionInfo[] = [];
  for (const f of files) {
    const p = join(dir, f);
    const hash = f.replace(/\.db$/, '');
    // wal carries live writes; shm gets touched by readers (us!) — exclude it
    let mtime = 0;
    for (const suffix of ['', '-wal']) {
      try {
        mtime = Math.max(mtime, statSync(p + suffix).mtimeMs);
      } catch {
        // missing wal is normal
      }
    }
    let name = `devin ${hash.slice(0, 8)}`;
    const opened = openAcpDbResilient(p);
    if (opened) {
      try {
        const row = opened.db.prepare("SELECT value FROM meta WHERE key = 'info'").get() as { value: string } | undefined;
        if (row) {
          const info = JSON.parse(row.value) as { title?: string };
          if (info.title?.trim()) name = info.title.trim();
        }
        const countRow = opened.db.prepare("SELECT value FROM meta WHERE key = 'message_count'").get() as { value: string } | undefined;
        if (countRow && Number(countRow.value) === 0 && name === `devin ${hash.slice(0, 8)}`) continue;
      } finally {
        try {
          opened.db.close();
        } catch {
          // ignore
        }
        opened.cleanup();
      }
    }
    out.push({ vendor: 'devin', sessionId: hash, name, path: p, mtime });
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

export const devinVendor: VendorAdapter = {
  vendor: 'devin',

  async listSessions(): Promise<SessionInfo[]> {
    const cli = listCliSessions();
    if (cli && cli.length > 0) return cli;
    return listAcpSessions();
  },

  async readTranscript(path: string): Promise<TranscriptEntry[]> {
    // cli store: "…/sessions.db#<codename>"
    const hashIdx = path.indexOf('#');
    if (hashIdx > 0 && path.slice(0, hashIdx).endsWith('sessions.db')) {
      return readCliTranscript(path.slice(hashIdx + 1));
    }
    // acp fallback: plain db file path
    const opened = openAcpDbResilient(path);
    if (!opened) return [];
    try {
      return readAcpMessages(opened.db);
    } finally {
      try {
        opened.db.close();
      } catch {
        // ignore
      }
      opened.cleanup();
    }
  },

  headless: {
    async resolveBinary(): Promise<string | null> {
      // devin desktop ships a bin dir; CLI may also be on PATH
      const localAppData = process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local');
      const candidates = [
        join(localAppData, 'Programs', 'Devin', 'resources', 'app', 'extensions', 'windsurf', 'devin', 'bin', 'devin.exe'),
        join(localAppData, 'Programs', 'Devin', 'bin', 'devin.cmd'),
        join(localAppData, 'Programs', 'Devin', 'bin', 'devin'),
      ];
      for (const c of candidates) {
        if (existsSync(c)) return c;
      }
      return 'devin'; // PATH fallback
    },
  },
};
