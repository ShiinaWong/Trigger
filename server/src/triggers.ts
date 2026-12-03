// The in-session trigger protocol ("global skill"):
//
// Any agent, in any session, can emit a line containing a trigger token:
//
//     [[trigger:approved]]
//     [[trigger:needs-revision]]
//
// The panel scans agent output (streaming or transcript files) for these
// tokens. Edges in the graph can listen on `trigger:<name>`, so the agent
// itself decides which arrow the flow follows — this is what makes
// conditional loops possible (e.g. reviewer sends the writer back for
// another round, or forwards the text to the next stage).

const TRIGGER_RE = /\[\[trigger:([a-zA-Z0-9_-]+)\]\]/g;

/** Extract trigger names from a chunk of agent output. */
export function parseTriggers(text: string): string[] {
  const out: string[] = [];
  let m: RegExpExecArray | null;
  TRIGGER_RE.lastIndex = 0;
  while ((m = TRIGGER_RE.exec(text)) !== null) {
    if (!out.includes(m[1])) out.push(m[1]);
  }
  return out;
}

/**
 * Build the prompt preamble that teaches an agent which triggers it may
 * emit on this node, based on the node's outgoing edges. This is the
 * injectable form of the "global skill": every agent entering the flow
 * learns the protocol automatically.
 */
export function buildTriggerPreamble(outgoingTriggers: { name: string; targetLabel: string; edgeLabel?: string }[]): string {
  if (outgoingTriggers.length === 0) return '';
  const lines = outgoingTriggers
    .map((t) => `- [[trigger:${t.name}]] → 流转到「${t.targetLabel}」${t.edgeLabel ? `（${t.edgeLabel}）` : ''}`)
    .join('\n');
  return [
    '【Trigger 协议】你正处在一个多 agent 协作工作流中。你的输出会被一个编排面板实时读取。',
    '当你完成任务、需要决定流程走向时，在输出的最后一行单独输出一个触发标记（不要提前输出）：',
    lines,
    '规则：只输出一个触发标记；标记必须独占一行；不要在没有把握时输出。若流程无需你选择方向，则忽略本协议。',
    '',
  ].join('\n');
}
