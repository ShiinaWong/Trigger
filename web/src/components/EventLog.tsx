import { useEffect, useRef } from 'react';
import type { RunState } from '../types';

const KIND_COLOR: Record<string, string> = {
  'run-start': '#8ab4f8',
  'run-end': '#8ab4f8',
  'node-start': '#2e86ff',
  'node-done': '#2fbf71',
  'node-fail': '#e5484d',
  'edge-fire': '#c58af9',
  'edge-arm': '#b8a02e',
  'edge-skip': '#6b7280',
  trigger: '#f9ab2e',
};

export function EventLog({ run }: { run?: RunState }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [run?.events.length]);

  if (!run) {
    return <div className="event-log empty">尚未运行 — 点击上方「▶ 运行」</div>;
  }
  return (
    <div className="event-log" ref={ref}>
      {run.events.map((e, i) => (
        <div key={i} className="event-row">
          <span className="event-ts">{new Date(e.ts).toLocaleTimeString('zh-CN', { hour12: false })}</span>
          <span className="event-kind" style={{ color: KIND_COLOR[e.kind] ?? '#aaa' }}>
            {e.kind}
          </span>
          <span className="event-msg">{e.message}</span>
        </div>
      ))}
    </div>
  );
}
