// Antigravity turn driver — poll-model completion over disk transcripts.
// Unlike codex (app-server events) and dsh (ACP stopReason), antigravity's
// control plane is fire-and-forget: send-message returns immediately and the
// turn runs inside the language server. Turn completion is observed through
// the brain transcript using the swarm board's own heuristic: the run has
// stopped when the file's last step is a planner reply with no tool calls
// after it (type=PLANNER_RESPONSE, status=DONE).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { agyNewConversation, agySendMessage, readRendezvous } from './antigravityBridge.js';

// projects are antigravity's workspace unit — ~/.gemini/config/projects/<id>.json
// carries folderUri (file:///c%3A/... url-encoded). a node's cwd only takes
// effect when it matches a registered project's folder.
function projectIdForWorkdir(workdir: string | undefined): string | undefined {
  if (!workdir) return undefined;
  try {
    const dir = join(homedir(), '.gemini', 'config', 'projects');
    const norm = (s: string) => s.replace(/\//g, '/').replace(/^([a-z]):/i, (m) => m.toLowerCase()).replace(/\/+$/, '');
    const want = norm(workdir);
    for (const f of readdirSync(dir)) {
      if (!f.endsWith('.json')) continue;
      try {
        const pj = JSON.parse(readFileSync(join(dir, f), 'utf8')) as {
          id?: string;
          projectResources?: { resources?: { folderUri?: string }[] };
        };
        for (const r of pj.projectResources?.resources ?? []) {
          if (!r.folderUri) continue;
          const decoded = decodeURIComponent(r.folderUri.replace(/^file:\/\//, '')).replace(/^\/(?=[a-zA-Z]:)/, '');
          if (norm(decoded) === want) return pj.id;
        }
      } catch { /* corrupt project file — skip */ }
    }
  } catch { /* no projects dir — fine */ }
  return undefined;
}

function transcriptPath(conversationId: string): string {
  return join(homedir(), '.gemini', 'antigravity', 'brain', conversationId, '.system_generated', 'logs', 'transcript.jsonl');
}

interface TranscriptStep {
  step_index?: number;
  source?: string;
  type?: string;
  status?: string;
  content?: string;
  created_at?: string;
}

function parseSteps(text: string): TranscriptStep[] {
  const out: TranscriptStep[] = [];
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    try {
      out.push(JSON.parse(t) as TranscriptStep);
    } catch { /* partial last line during writes — ignore */ }
  }
  return out;
}

export interface AgyTurnResult {
  ok: boolean;
  text: string;
  sessionId?: string;
  error?: string;
}

/**
 * Drive one antigravity turn. Creates the conversation (with the prompt as its
 * first turn) when sessionId is empty, otherwise injects via send-message.
 * onTail fires with the latest planner text as steps land.
 */
export async function driveAntigravityTurn(opts: {
  sessionId?: string;
  prompt: string;
  model?: string;
  workdir?: string;
  onTail?: (tail: string) => void;
  shouldAbort?: () => boolean;
  timeoutMs?: number;
}): Promise<AgyTurnResult> {
  if (!readRendezvous()) {
    return { ok: false, text: '', error: 'antigravity bridge 不在线——请确认 antigravity 已启动且 trigger-bridge 插件存活' };
  }
  const timeoutMs = opts.timeoutMs ?? 2 * 60 * 60 * 1000;

  let sid = opts.sessionId ?? '';
  try {
    if (sid) {
      await agySendMessage(sid, opts.prompt);
    } else {
      const created = (await agyNewConversation(opts.prompt, { model: opts.model, projectId: projectIdForWorkdir(opts.workdir) })) as {
        response?: { newConversation?: { conversationId?: string } };
      };
      sid = created?.response?.newConversation?.conversationId ?? '';
      if (!sid) return { ok: false, text: '', error: 'new-conversation 未返回 conversationId' };
    }
  } catch (err) {
    return { ok: false, text: '', error: `注入失败：${err instanceof Error ? err.message : String(err)}` };
  }

  // baseline: anything already on disk belongs to previous turns
  const tp = transcriptPath(sid);
  let baselineBytes = 0;
  try {
    baselineBytes = existsSync(tp) ? statSync(tp).size : 0;
  } catch { /* race with creation — zero is safe */ }

  const deadline = Date.now() + timeoutMs;
  let lastText = '';
  // stability requirement: the terminating planner step must be the newest
  // thing for two consecutive polls — a mid-turn planner breath followed by
  // more tool calls must not complete the turn early.
  let stablePolls = 0;
  while (Date.now() < deadline) {
    if (opts.shouldAbort?.()) return { ok: false, text: lastText, sessionId: sid, error: 'aborted' };
    await new Promise((r) => setTimeout(r, 1500));
    if (!existsSync(tp)) continue;
    let raw = '';
    try {
      raw = readFileSync(tp, 'utf8');
    } catch {
      continue;
    }
    if (raw.length <= baselineBytes) continue;
    const steps = parseSteps(raw.slice(baselineBytes));
    if (steps.length === 0) continue;
    // latest planner text anywhere in the new region → live tail
    const planners = steps.filter((s) => s.type === 'PLANNER_RESPONSE' && typeof s.content === 'string' && s.content);
    if (planners.length > 0) {
      lastText = planners[planners.length - 1]!.content!;
      opts.onTail?.(lastText);
    }
    const last = steps[steps.length - 1]!;
    if (last.type === 'PLANNER_RESPONSE' && last.status === 'DONE' && typeof last.content === 'string' && last.content) {
      stablePolls += 1;
      if (stablePolls >= 2) {
        return { ok: true, text: last.content, sessionId: sid };
      }
    } else {
      stablePolls = 0;
    }
  }
  return { ok: false, text: lastText, sessionId: sid, error: `回合超时（${Math.round(timeoutMs / 60000)}分钟未完成）——注意：agent 并未被终止，仍在 antigravity 里继续跑，只是面板不再等待` };
}
