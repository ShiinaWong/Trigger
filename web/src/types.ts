// Mirror of server types (kept dependency-free for the browser bundle)

export type AdapterKind = 'mock' | 'claude' | 'codex' | 'gemini' | 'shell' | 'observer' | 'session';

export interface AgentNode {
  id: string;
  type: 'agent';
  label: string;
  adapter: AdapterKind;
  promptTemplate: string;
  workdir?: string;
  config?: Record<string, unknown>;
  start?: boolean;
  join?: 'any' | 'all';
  position: { x: number; y: number };
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  on: string;
  condition?: string;
  label?: string;
}

export interface Graph {
  id: string;
  name: string;
  nodes: AgentNode[];
  edges: FlowEdge[];
  maxVisitsPerNode?: number;
  maxTotalSteps?: number;
}

export type NodeStatus = 'idle' | 'queued' | 'running' | 'done' | 'failed';

export interface NodeRun {
  nodeId: string;
  status: NodeStatus;
  visits: number;
  output: string;
  triggers: string[];
  startedAt?: number;
  endedAt?: number;
  error?: string;
  tail: string;
}

export interface RunEvent {
  ts: number;
  kind: string;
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

// ---- v2 additions ----

export type Vendor = 'devin' | 'codex' | 'antigravity' | 'dsh';
export type ControlTier = 'headless' | 'mcp' | 'clipboard';

export interface SessionInfo {
  vendor: Vendor;
  sessionId: string;
  name: string;
  path?: string;
  mtime: number;
  cwd?: string;
}

export interface InstallStatus {
  vendor: Vendor;
  skillInstalled: boolean;
  mcpInstalled: boolean;
  skillPath?: string;
  mcpPath?: string;
  manualOnly?: boolean;
}
