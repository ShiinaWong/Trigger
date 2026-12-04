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
import { DatabaseSync } from 'node:sqlite';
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

// authoritative turn state: conversation_summaries.db is the same index the
// IDE itself reads — CASCADE_RUN_STATUS_IDLE / not_fully_idle=0 means the
// cascade truly stopped. transcript shape guessing misfires on mid-turn
// planner breaths (agent replies with the marker, then keeps calling tools —
// probe-verified 2026-12-04: 17s gap, 7 more tool calls after "final" text).
function conversationRunState(conversationId: string): { status: string; notIdle: number } | null {
  try {
    const dbPath = join(homedir(), '.gemini', 'antigravity', 'conversation_summaries.db');
    if (!existsSync(dbPath)) return null;
    const db = new DatabaseSync(dbPath, { readOnly: true } as ConstructorParameters<typeof DatabaseSync>[1]);
    try {
      const row = db.prepare('SELECT status, not_fully_idle AS notIdle FROM conversation_summaries WHERE conversation_id = ?').get(conversationId) as
        | { status?: string; notIdle?: number }
        | undefined;
      if (!row) return null;
      return { status: String(row.status ?? ''), notIdle: Number(row.notIdle ?? 0) };
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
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
/** latest substantive planner text in the conversation — used by manual
 * completion fallback: the user hits 标记完成并路由 mid-turn expecting the
 * agent's real output-so-far to route downstream, not an empty shell. */
export function readAgyLatestOutput(conversationId: string): string {
  try {
    const tp = transcriptPath(conversationId);
    if (!existsSync(tp)) return '';
    const steps = parseSteps(readFileSync(tp, 'utf8'));
    const planners = steps.filter((s) => s.type === 'PLANNER_RESPONSE' && typeof s.content === 'string' && s.content.trim());
    return planners.length > 0 ? planners[planners.length - 1]!.content! : '';
  } catch {
    return '';
  }
}

export async function driveAntigravityTurn(opts: {
  sessionId?: string;
  prompt: string;
  model?: string;
  workdir?: string;
  onTail?: (tail: string) => void;
  shouldAbort?: () => boolean;
  /** checked ONLY in the post-injection poll loop — the completion rendezvous
   * being gone (manual completion) makes further polling pointless. must not
   * gate pre-injection phases: dispatch registration happens microseconds
   * after this driver starts, so the check is meaningless before injection. */
  obsoleteAfterInject?: () => boolean;
  timeoutMs?: number;
}): Promise<AgyTurnResult> {
  if (!readRendezvous()) {
    return { ok: false, text: '', error: 'antigravity bridge 不在线——请确认 antigravity 已启动且 trigger-bridge 插件存活' };
  }
  const timeoutMs = opts.timeoutMs ?? 2 * 60 * 60 * 1000;

  let sid = opts.sessionId ?? '';
  try {
    if (sid) {
      // busy-guard: injecting into a running turn severs it mid-stream
      // ("The stream was interrupted" — probe-verified 2026-12-04) and the
      // severed turn's output then poisons OUR baseline attribution. turns
      // serialize per conversation: wait for the cascade to go idle first.
      const busyWaitStart = Date.now();
      for (;;) {
        const st = conversationRunState(sid);
        const busy = st !== null && (/RUNNING/i.test(st.status) || st.notIdle !== 0);
        if (!busy) break;
        if (Date.now() - busyWaitStart > Math.min(timeoutMs / 2, 20 * 60 * 1000)) {
          return { ok: false, text: '', sessionId: sid, error: '会话仍在执行上一回合且等待超时——上回合工作量太大，建议换新会话或加大 timeoutMs' };
        }
        if (opts.shouldAbort?.()) return { ok: false, text: '', sessionId: sid, error: 'aborted' };
        opts.onTail?.('⏳ 会话仍在执行上一回合——等待其完工后再注入（回合按会话串行）…');
        await new Promise((r) => setTimeout(r, 3000));
      }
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
    // CHAR length not byte size — readFileSync('utf8') decodes multibyte
    // Chinese into single utf16 units while statSync counts 3x the bytes;
    // a byte-sized baseline overshoots end-of-string on Chinese transcripts
    // and every slice comes out empty — the driver goes permanently blind
    // on continuation sessions (postmortem 2026-12-05: eternal "running")
    baselineBytes = existsSync(tp) ? readFileSync(tp, 'utf8').length : 0;
  } catch { /* race with creation — zero is safe */ }

  const deadline = Date.now() + timeoutMs;
  // stall detection replaces flat-timeout-as-primary: an active turn PRODUCES
  // transcript growth. silence means one of three things — long tool execution
  // (newest step RUNNING → legitimate, keep waiting), deep model thinking
  // (generous threshold covers it), or a genuine wedge (LS/api hang — the only
  // case we want to surface). 15min of zero growth with no in-flight tool is
  // not a working turn by any realistic measure.
  const stallMs = 15 * 60 * 1000;
  let lastText = '';
  let lastActivity = Date.now();
  let lastBytes = baselineBytes;
  let stablePolls = 0;
  let seenRunning = false;
  const injectedAt = Date.now();
  while (Date.now() < deadline) {
    if (opts.shouldAbort?.() || opts.obsoleteAfterInject?.()) return { ok: false, text: lastText, sessionId: sid, error: 'aborted' };
    await new Promise((r) => setTimeout(r, 1500));
    if (!existsSync(tp)) {
      if (Date.now() - lastActivity > stallMs) {
        return { ok: false, text: lastText, sessionId: sid, error: '转录文件始终未生成——会话可能未真正启动（15分钟无活动）' };
      }
      continue;
    }
    let raw = '';
    try {
      raw = readFileSync(tp, 'utf8');
    } catch {
      continue;
    }
    if (raw.length > lastBytes) {
      lastActivity = Date.now();
      lastBytes = raw.length;
    }
    if (raw.length <= baselineBytes) continue;
    const steps = parseSteps(raw.slice(baselineBytes));
    if (steps.length === 0) continue;
    // live progress narration: newest step of ANY kind — the user watches tool
    // executions and planner breaths as they land, not just final text
    const newest = steps[steps.length - 1]!;
    const planners = steps.filter((s) => s.type === 'PLANNER_RESPONSE' && typeof s.content === 'string' && s.content);
    if (planners.length > 0) lastText = planners[planners.length - 1]!.content!;
    const narration = newest.type === 'PLANNER_RESPONSE' && newest.content
      ? newest.content
      : `⚙ ${newest.type ?? 'step'} ${newest.status ?? ''} — ${(newest.content ?? '').split('\n').filter((l) => l.trim()).slice(-2).join(' · ')}`.slice(0, 400);
    opts.onTail?.(narration || lastText);
    // completion: the cascade's own run status is the only truthful turn-end
    // signal. planner-shaped transcript guesses misfire on mid-turn breaths.
    // guards: turn must have produced post-baseline content, and IDLE must
    // hold across two polls (db writes can flap during turn transitions).
    const runState = conversationRunState(sid);
    if (runState !== null && (/RUNNING/i.test(runState.status) || runState.notIdle !== 0)) seenRunning = true;
    const authoritativeIdle = runState !== null
      && !/RUNNING/i.test(runState.status)
      && runState.notIdle === 0;
    // flip-latency race guard: IDLE only counts once the turn has been seen
    // RUNNING at least once — otherwise a fast turn with early planner text
    // completes falsely before the db flips. escape hatch: if the db never
    // shows RUNNING within 45s of injection (ultra-fast or uninstrumented
    // turn), trust idle+content anyway.
    const idleIsTruthful = runState === null
      ? newest.type === 'PLANNER_RESPONSE' && newest.status === 'DONE' && typeof newest.content === 'string' && !!newest.content
      : authoritativeIdle && (seenRunning || Date.now() - injectedAt > 45000);
    const turnProducedContent = planners.length > 0;
    if (idleIsTruthful && turnProducedContent) {
      stablePolls += 1;
      if (stablePolls >= 2) {
        const finalText = planners.length > 0 ? planners[planners.length - 1]!.content! : lastText;
        return { ok: true, text: finalText, sessionId: sid };
      }
    } else {
      stablePolls = 0;
    }
    // stall: silence + nothing in flight = wedged. a RUNNING tail (background
    // task, executing tool, generating planner) is proof of life — wait it out.
    if (newest.status !== 'RUNNING' && Date.now() - lastActivity > stallMs) {
      const diag = `15分钟无任何转录活动且无在途任务——判定卡死（LS/API挂起或会话异常）。最后step：${newest.type}/${newest.status} @${newest.created_at ?? '?'}。agent本体可能仍在antigravity里，面板不再等待`;
      return { ok: false, text: lastText, sessionId: sid, error: diag };
    }
  }
  return { ok: false, text: lastText, sessionId: sid, error: `达到总时长上限（${Math.round(timeoutMs / 60000)}分钟）——agent并未被终止，仍在antigravity里继续跑，只是面板不再等待` };
}
