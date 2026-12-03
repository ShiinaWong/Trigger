// ---- Graph definition (what the user draws on the panel) ----

export type AdapterKind = 'mock' | 'claude' | 'codex' | 'gemini' | 'shell' | 'observer' | 'session';

export interface AgentNode {
  id: string;
  type: 'agent';
  label: string;
  adapter: AdapterKind;
  /** Prompt template. Supports {{input}}, {{nodes.<id>.output}}, {{nodes.<id>.triggers}} */
  promptTemplate: string;
  workdir?: string;
  /** adapter-specific config; mock uses { delayMs, sequence[], response } */
  config?: Record<string, unknown>;
  /** start nodes fire automatically when the run begins (needed for cyclic graphs) */
  start?: boolean;
  /**
   * 'any'  (default): any inbound edge firing starts the node immediately.
   * 'all'           : the node waits until every distinct source node with edges
   *                   into it has fired at least once since its last execution
   *                   — i.e. a parallel-branch join / rendezvous point.
   */
  join?: 'any' | 'all';
  position: { x: number; y: number };
}

export type EdgeTrigger =
  | 'complete' // fire when source finishes successfully
  | 'fail' // fire when source errors out
  | `trigger:${string}`; // fire when source emits [[trigger:<name>]] in its session

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  on: EdgeTrigger | string;
  /** optional JS expression evaluated with { output, triggers, input, nodes } — must be truthy to fire */
  condition?: string;
  label?: string;
}

export interface Graph {
  id: string;
  name: string;
  nodes: AgentNode[];
  edges: FlowEdge[];
  /** max times a single node may be re-entered in one run (loop protection) */
  maxVisitsPerNode?: number;
  /** max total node executions in one run (loop protection) */
  maxTotalSteps?: number;
}

// ---- Runtime state ----

export type NodeStatus = 'idle' | 'queued' | 'running' | 'done' | 'failed';

export interface NodeRun {
  nodeId: string;
  status: NodeStatus;
  visits: number;
  output: string;
  /** trigger names emitted so far in the *latest* execution */
  triggers: string[];
  startedAt?: number;
  endedAt?: number;
  error?: string;
  /** live rolling transcript tail for the UI */
  tail: string;
}

export interface RunEvent {
  ts: number;
  kind:
    | 'run-start'
    | 'run-end'
    | 'node-start'
    | 'node-output'
    | 'node-done'
    | 'node-fail'
    | 'edge-fire'
    | 'edge-arm'
    | 'edge-skip'
    | 'trigger';
  nodeId?: string;
  edgeId?: string;
  message: string;
}

export interface RunState {
  id: string;
  graphId: string;
  graphName: string;
  input: string;
  status: 'running' | 'done' | 'stopped' | 'failed';
  nodes: Record<string, NodeRun>;
  steps: number;
  startedAt: number;
  endedAt?: number;
  events: RunEvent[];
}

// ---- Adapter interface ----

export interface AdapterRunContext {
  prompt: string;
  workdir: string;
  config: Record<string, unknown>;
  /** which visit number this is (1-based) — lets scripted adapters vary per round */
  visit: number;
  input: string;
  onOutput: (chunk: string) => void;
  signal: AbortSignal;
}

export interface AdapterResult {
  output: string;
}

export interface AgentAdapter {
  kind: AdapterKind;
  /** human-readable availability note; null means usable */
  unavailableReason?: string;
  run(ctx: AdapterRunContext): Promise<AdapterResult>;
}

// ---- v2: session-bound nodes & control tiers ----

export type Vendor = 'devin' | 'codex' | 'antigravity' | 'dsh';

/**
 * Control tier — how the panel drives a session node:
 *  headless  : engine spawns/resumes the vendor CLI itself (full auto)
 *  mcp       : interactive session self-drives via trigger MCP tools
 *  clipboard : panel stages the task, user pastes it in; completion observed or manual
 */
export type ControlTier = 'headless' | 'mcp' | 'clipboard';

export interface SessionBinding {
  vendor: Vendor;
  /** vendor-native session/thread id */
  sessionId?: string;
  /** transcript file/db path for observation */
  sessionPath?: string;
  /** display name inherited from the agent */
  sessionName?: string;
  tier: ControlTier;
}

export interface SessionInfo {
  vendor: Vendor;
  sessionId: string;
  name: string;
  path?: string;
  mtime: number;
  cwd?: string;
}

// inbox task routed to a session node by the engine
export interface InboxTask {
  nodeId: string;
  runId: string;
  text: string;
  enqueuedAt: number;
}
