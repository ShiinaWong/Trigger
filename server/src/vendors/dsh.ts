import { readdirSync, statSync, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import type { VendorAdapter } from './types.js';
import type { SessionInfo } from '../types.js';

// dsh (DeepSeek Harness): plugin-profile harness — sessions on disk at
// ~/.dsh/sessions/<encoded-workspace>/session-<uuid>/session.jsonl.zstd.
// headless driving is a first-class citizen: `dsh --profile headless
// --patch <overlay.yml> [--json] [--session-id <id>] -` with the prompt on
// stdin. permissions ride the DSH_PERMISSION_MODE env var. credentials are
// injected from ~/.dsh/.credentials.yaml refs as env vars.
// (driving recipe reverse-engineered from nianuo/Antigravity-codex-dsh-desk)

function dshHome(): string {
  return process.env.DSH_HOME ?? join(homedir(), '.dsh');
}

function safeReaddir(dir: string): string[] {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}


/** full-path decoder: --C-Users-user-Desktop-foo-- → drive-prefixed path.
 *  dashes in real folder names are inherently ambiguous with separators —
 *  best-effort, matches the encoder dsh desktop uses for workspace dirs.
 *  backslash built via fromCharCode(92) to keep this file free of escape traps. */
function decodeWorkspacePath(enc: string): string | undefined {
  let s = enc.replace(/^--+|--+$/g, '');
  s = s.replace(/~([0-9A-Fa-f]{4})/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
  const parts = s.split('-').filter(Boolean);
  if (parts.length < 2 || !/^[A-Za-z]$/.test(parts[0])) return undefined;
  const bs = String.fromCharCode(92);
  return parts[0] + ':' + bs + parts.slice(1).join(bs);
}

/** decode workspace dir encoding: --E-Devin-temp-spike-test-- with ~XXXX utf16
 *  escapes for non-ascii chars. best-effort — dashes in real folder names are
 *  ambiguous, but the tail segment is all we show. */
function decodeWorkspace(enc: string): string {
  let s = enc.replace(/^--+|--+$/g, '');
  s = s.replace(/~([0-9A-Fa-f]{4})/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
  const parts = s.split('-').filter(Boolean);
  return parts[parts.length - 1] ?? s;
}


/** dsh desktop keeps per-session metadata (incl. display title) in
 *  storages/session_projcache/sessions/session-<uuid>.json — read it for real names */
function dshSessionMeta(uuid: string): { title: string | null; workdir: string | null } {
  try {
    const p = join(dshHome(), 'storages', 'session_projcache', 'sessions', `session-${uuid}.json`);
    if (!existsSync(p)) return { title: null, workdir: null };
    const j = JSON.parse(readFileSync(p, 'utf8')) as {
      record?: { rows?: { title?: { val?: unknown }; workingDirectory?: { val?: unknown } } };
    };
    const rows = j.record?.rows ?? {};
    const tv = rows.title?.val;
    const wv = rows.workingDirectory?.val;
    return {
      title: typeof tv === 'string' && tv.trim() ? tv.trim() : null,
      // authoritative workdir — the projcache stores the exact original path with
      // real dashes/unicode. NEVER decode the workspace dir name for this: dashes
      // in folder names (spike-test) are indistinguishable from separators there.
      workdir: typeof wv === 'string' && wv.trim() ? wv.trim() : null,
    };
  } catch {
    return { title: null, workdir: null };
  }
}

function dshSessionTitle(uuid: string): string | null {
  return dshSessionMeta(uuid).title;
}

export const dshVendor: VendorAdapter = {
  vendor: 'dsh',

  async listSessions(): Promise<SessionInfo[]> {
    const root = join(dshHome(), 'sessions');
    const sessions: SessionInfo[] = [];
    for (const wsDir of safeReaddir(root)) {
      const wsPath = join(root, wsDir);
      let st;
      try {
        st = statSync(wsPath);
      } catch {
        continue;
      }
      if (!st.isDirectory()) continue;
      for (const sessDir of safeReaddir(wsPath)) {
        if (!sessDir.startsWith('session-')) continue;
        const sessPath = join(wsPath, sessDir);
        // versioned schema files: session.v4.jsonl.zstd (was session.jsonl.zstd in early versions)
        const dataFileName = safeReaddir(sessPath).find((f) => /^session(\.v\d+)?\.jsonl\.zstd$/.test(f));
        if (!dataFileName) continue;
        const dataFile = join(sessPath, dataFileName);
        let mtime = 0;
        try {
          mtime = statSync(dataFile).mtimeMs;
        } catch {
          // skip
        }
        const uuid = sessDir.slice('session-'.length);
        sessions.push({
          vendor: 'dsh',
          sessionId: uuid,
          name: `${dshSessionTitle(uuid) ?? `dsh ${uuid.slice(0, 8)}`} · ${decodeWorkspace(wsDir)}`,
          path: sessPath,
          mtime,
          cwd: dshSessionMeta(uuid).workdir ?? decodeWorkspacePath(wsDir),
        });
      }
    }
    return sessions.sort((a, b) => b.mtime - a.mtime);
  },

  headless: {
    async resolveBinary(): Promise<string | null> {
      const npmShim = join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'npm', 'dsh.cmd');
      if (existsSync(npmShim)) return npmShim;
      const localAppData = process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local');
      const candidate = join(localAppData, 'Programs', 'DeepSeek Harness', 'resources', 'runtime', 'cli', 'bin', 'dsh.cmd');
      if (existsSync(candidate)) return candidate;
      return 'dsh';
    },
  },
};

/** read credential refs (DEEPSEEK_API_KEY, QWEN_API_KEY, ...) from ~/.dsh/.credentials.yaml */
export function dshCredentialEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  try {
    const text = readFileSync(join(dshHome(), '.credentials.yaml'), 'utf8');
    let inRefs = false;
    for (const line of text.split('\n')) {
      if (/^refs:\s*$/.test(line)) {
        inRefs = true;
        continue;
      }
      if (inRefs) {
        if (/^\S/.test(line)) break;
        const m = line.match(/^\s+([A-Za-z_][A-Za-z0-9_]*)\s*:\s*"?([^"\s]+)"?\s*$/);
        if (m) env[m[1]] = m[2];
      }
    }
  } catch {
    // no credentials file — the CLI may still auth another way
  }
  return env;
}

/** compose the patch overlay for a headless run: default model + trigger MCP server.
 *  returns the overlay file path (written fresh each time — cheap). */
export function writeDshOverlay(opts: {
  model?: string;
  reasoningEffort?: string;
  triggerBridgePath?: string;
}): string {
  const lines: string[] = [
    '- id: agent-default-model',
    '  name: "@deepseek-ai/dsh-agent-default-model"',
    '  config:',
    '    provider: "deepseek-official"',
    `    model: ${JSON.stringify(opts.model ?? 'deepseek-flash')}`,
  ];
  if (opts.reasoningEffort) {
    lines.push(`    reasoningEffort: ${JSON.stringify(opts.reasoningEffort)}`);
  }
  if (opts.triggerBridgePath) {
    const bridge = opts.triggerBridgePath.replace(/\\/g, '/');
    lines.push(
      '- insert:',
      '    - id: mcp-trigger',
      "      name: '@deepseek-ai/dsh-mcp-client'",
      '      config:',
      '        serverName: trigger',
      '        transport: stdio',
      '        command: node',
      '        args:',
      `          - ${JSON.stringify(bridge)}`,
    );
  }
  const dir = join(tmpdir(), 'trigger-dsh-overlays');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `overlay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.yml`);
  writeFileSync(file, lines.join('\n') + '\n', 'utf8');
  return file;
}
