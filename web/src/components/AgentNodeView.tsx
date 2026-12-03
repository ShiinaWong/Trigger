import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import type { NodeStatus } from '../types';

export type AgentNodeData = {
  label: string;
  adapter: string;
  start?: boolean;
  join?: 'any' | 'all';
  status?: NodeStatus;
  visits?: number;
  triggers?: string[];
  error?: string;
  [key: string]: unknown;
};

export type AgentFlowNode = Node<AgentNodeData, 'agentNode'>;

const STATUS_COLOR: Record<string, string> = {
  idle: '#D8CFC0',
  queued: '#B88635',
  running: '#E08E2C',
  done: '#5E8B74',
  failed: '#C45C1C',
};

const ADAPTER_BADGE: Record<string, string> = {
  mock: 'MOCK',
  claude: 'CLAUDE',
  codex: 'CODEX',
  gemini: 'GEMINI',
  shell: 'SHELL',
  observer: 'OBS',
  session: 'SES',
};

export function AgentNodeView({ data, selected }: NodeProps<AgentFlowNode>) {
  const status = data.status ?? 'idle';
  const color = STATUS_COLOR[status] ?? STATUS_COLOR.idle;
  return (
    <div
      className={`agent-node ${status === 'running' ? 'agent-node-running' : ''}`}
      style={{ borderColor: color, boxShadow: selected ? `0 0 0 2px ${color}` : undefined }}
    >
      <Handle type="target" position={Position.Left} />
      <div className="agent-node-header">
        <span className="agent-node-badge">{ADAPTER_BADGE[data.adapter] ?? data.adapter}</span>
        {data.start ? <span className="agent-node-flag start">START</span> : null}
        {data.join === 'all' ? <span className="agent-node-flag join">JOIN</span> : null}
        <span className="agent-node-status" style={{ background: color }} />
      </div>
      <div className="agent-node-label">{data.label}</div>
      <div className="agent-node-meta">
        {typeof data.visits === 'number' && data.visits > 0 ? <span>×{data.visits}</span> : null}
        {(data.triggers ?? []).map((t) => (
          <span key={t} className="trigger-chip">
            ⚡{t}
          </span>
        ))}
      </div>
      {data.error ? <div className="agent-node-error">{data.error.slice(0, 80)}</div> : null}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
