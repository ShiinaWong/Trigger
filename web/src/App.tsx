import { createPortal } from 'react-dom';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { AgentNodeView, type AgentFlowNode } from './components/AgentNodeView';
import { NodeInspector, EdgeInspector } from './components/Inspector';
import { EventLog } from './components/EventLog';
import { SessionsSidebar } from './components/SessionsSidebar';
import { SetupModal } from './components/SetupModal';
import { CreateSpawnDialog, type SpawnSpec } from './components/CreateSpawnDialog';
import { TaperedEdge } from './components/TaperedEdge';
import { connectWs, fetchAdapters, fetchExamples, fetchGraphs, saveGraph, startRun, stopRun } from './api';
import type { AgentNode, FlowEdge, Graph, RunState, SessionInfo } from './types';

const nodeTypes = { agentNode: AgentNodeView };
const edgeTypes = { tapered: TaperedEdge };


// ---------- conversion between ReactFlow state and our Graph schema ----------

function graphToRF(graph: Graph, edgeType: string): { nodes: AgentFlowNode[]; edges: Edge[] } {
  return {
    nodes: graph.nodes.map((n) => ({
      id: n.id,
      type: 'agentNode' as const,
      position: n.position,
      data: {
        label: n.label,
        adapter: n.adapter,
        start: n.start,
        join: n.join,
      },
    })),
    edges: graph.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      type: edgeType,
      label: e.label ?? (e.on === 'complete' ? '' : e.on),
      animated: e.on.startsWith('trigger:'),
      data: { on: e.on, condition: e.condition, labelText: e.label },
    })),
  };
}

function rfToGraph(
  base: Graph,
  rfNodes: AgentFlowNode[],
  rfEdges: Edge[],
  nodeDetails: Map<string, AgentNode>,
): Graph {
  return {
    ...base,
    nodes: rfNodes.map((n) => {
      const detail = nodeDetails.get(n.id);
      return {
        ...(detail ?? {
          id: n.id,
          type: 'agent' as const,
          label: n.data.label,
          adapter: 'mock' as const,
          promptTemplate: '',
        }),
        label: n.data.label,
        start: n.data.start,
        join: n.data.join,
        position: n.position,
      };
    }),
    edges: rfEdges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      on: (e.data?.on as string) ?? 'complete',
      condition: (e.data?.condition as string) || undefined,
      label: (e.data?.labelText as string) || undefined,
    })),
  };
}

function emptyGraph(): Graph {
  return {
    id: `flow-${Date.now().toString(36)}`,
    name: '未命名流程',
    nodes: [],
    edges: [],
    maxVisitsPerNode: 10,
    maxTotalSteps: 100,
  };
}

function Panel() {
  const [graph, setGraph] = useState<Graph>(() => emptyGraph());
  const [rfNodes, setRfNodes, onNodesChange] = useNodesState<AgentFlowNode>([]);
  const [rfEdges, setRfEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const nodeDetails = useRef<Map<string, AgentNode>>(new Map());
  const latestCanvas = useRef({ graph, rfNodes, rfEdges });
  latestCanvas.current = { graph, rfNodes, rfEdges };
  const restoredRef = useRef(false);
  const [selection, setSelection] = useState<{ kind: 'node' | 'edge'; id: string } | null>(null);
  const [input, setInput] = useState('');
  const [run, setRun] = useState<RunState | undefined>();
  const [adapterInfo, setAdapterInfo] = useState<{ kind: string; unavailableReason: string | null }[]>([]);
  const [examples, setExamples] = useState<{ name: string; graph: Graph }[]>([]);
  const [savedGraphs, setSavedGraphs] = useState<Graph[]>([]);
  const [showSetup, setShowSetup] = useState(false);
  const [showSpawn, setShowSpawn] = useState(false);
  const [edgeType, setEdgeType] = useState<string>(() => localStorage.getItem('trigger-edge-type') ?? 'tapered');
  // mirror into a ref so stable callbacks (loadGraph/paste) read the CURRENT
  // edge type without capturing stale state or depending on it
  const edgeTypeRef = useRef(edgeType);
  edgeTypeRef.current = edgeType;
  const clipboard = useRef<{ nodes: AgentNode[]; edges: { source: string; target: string }[] }>({ nodes: [], edges: [] });
  const [sessionsKey, setSessionsKey] = useState(0);
  const { screenToFlowPosition } = useReactFlow();

  // ---------- loading ----------

  const loadGraph = useCallback(
    (g: Graph) => {
      setGraph(g);
      nodeDetails.current = new Map(g.nodes.map((n) => [n.id, n]));
      const rf = graphToRF(g, edgeTypeRef.current);
      setRfNodes(rf.nodes);
      setRfEdges(rf.edges);
      setSelection(null);
    },
    [setRfNodes, setRfEdges],
  );

  useEffect(() => {
    void fetchAdapters().then(setAdapterInfo);
    void fetchExamples().then(setExamples);
    // restore the workspace exactly as it was left — closing the panel must
    // never mean rebuilding the flow from scratch
    void fetchGraphs().then((gs) => {
      setSavedGraphs(gs);
      try {
        const lastId = localStorage.getItem('trigger-last-graph-id');
        const g = (lastId && gs.find((x) => x.id === lastId)) ?? gs[gs.length - 1];
        if (g && g.nodes.length > 0) {
          loadGraph(structuredClone(g));
        }
      } catch (err) {
        // a malformed legacy save must never white-screen the app — start empty
        console.warn('graph restore failed, starting empty', err);
      }
      restoredRef.current = true;
    }).catch(() => { restoredRef.current = true; });
  }, []);

  // ---------- websocket: live run state + inbox events ----------

  useEffect(() => {
    connectWs((msg) => {
      if (msg.type === 'run-update' && msg.run) {
        setRun((prev) => {
          if (!prev || msg.run!.startedAt >= prev.startedAt) return msg.run;
          return prev;
        });
      }
      if (msg.type === 'runs' && msg.runs) {
        // server snapshot on (re)connect — authoritative truth. heals the zombie
        // "running" state a broken connection leaves behind: if the server says
        // the run ended (or doesn't exist at all), the UI must follow.
        setRun((prev) => {
          const latest = [...msg.runs!].sort((a, b) => b.startedAt - a.startedAt)[0];
          if (!latest) return undefined;
          if (!prev) return latest;
          // same run → adopt server truth unconditionally (status/steps may differ)
          if (latest.id === prev.id) return latest;
          // server knows a NEWER run → adopt it; otherwise keep the newer local one
          return latest.startedAt >= prev.startedAt ? latest : prev;
        });
      }
      if (msg.type === 'node-config-patch') {
        const ev = msg as unknown as { nodeId: string; patch: Record<string, unknown> };
        const d = nodeDetails.current.get(ev.nodeId);
        if (d) {
          nodeDetails.current.set(ev.nodeId, { ...d, config: { ...d.config, ...ev.patch } });
          const c = latestCanvas.current;
          void saveGraph(rfToGraph(c.graph, c.rfNodes, c.rfEdges, nodeDetails.current)).catch(() => undefined);
        }
        return;
      }
      if (msg.type === 'inbox-session-reassigned') {
        // self-heal respawned a phantom session — rebind the node so future
        // runs (and autosave) carry the living session id
        const ev = msg as unknown as { nodeId: string; sessionId: string };
        const d = nodeDetails.current.get(ev.nodeId);
        if (d) {
          nodeDetails.current.set(ev.nodeId, { ...d, config: { ...d.config, sessionId: ev.sessionId } });
          const c = latestCanvas.current;
          void saveGraph(rfToGraph(c.graph, c.rfNodes, c.rfEdges, nodeDetails.current)).catch(() => undefined);
        }
      }
      if (msg.type === 'inbox-self-created') {
        // an agent ran /trigger create — materialize its node on the canvas
        const ev = msg as unknown as { nodeId: string; label: string };
        if (!nodeDetails.current.has(ev.nodeId)) {
          const detail: AgentNode = {
            id: ev.nodeId,
            type: 'agent',
            label: ev.label,
            adapter: 'session',
            promptTemplate: '{{input}}',
            start: false,
            config: { vendor: 'codex', tier: 'mcp' },
            position: { x: 120 + nodeDetails.current.size * 60, y: 120 + nodeDetails.current.size * 40 },
          };
          nodeDetails.current.set(ev.nodeId, detail);
          setRfNodes((ns) => [
            ...ns,
            {
              id: ev.nodeId,
              type: 'agentNode',
              position: detail.position,
              data: { label: detail.label, adapter: 'session' },
            },
          ]);
        }
      }
    });
  }, [setRfNodes]);

  // merge run status into node rendering
  const displayNodes = useMemo(() => {
    return rfNodes.map((n) => {
      const nr = run?.nodes[n.id];
      return {
        ...n,
        data: {
          ...n.data,
          status: nr?.status ?? 'idle',
          visits: nr?.visits ?? 0,
          triggers: nr?.triggers ?? [],
          error: nr?.error,
        },
      };
    });
  }, [rfNodes, run]);

  // ---------- editing ----------

  const onConnect = useCallback(
    (conn: Connection) => {
      const id = `e-${conn.source}-${conn.target}-${Date.now() % 100000}`;
      setRfEdges((eds) =>
        addEdge(
          {
            ...conn,
            id,
            type: edgeType,
            data: { on: 'complete' },
          },
          eds,
        ),
      );
    },
    [setRfEdges, edgeType],
  );

  const addNode = useCallback(() => {
    const id = `node-${Date.now().toString(36)}`;
    const detail: AgentNode = {
      id,
      type: 'agent',
      label: `Agent ${rfNodes.length + 1}`,
      adapter: 'mock',
      promptTemplate: '任务：{{input}}',
      position: { x: 200 + rfNodes.length * 40, y: 200 + rfNodes.length * 20 },
    };
    nodeDetails.current.set(id, detail);
    setRfNodes((ns) => [
      ...ns,
      {
        id,
        type: 'agentNode',
        position: detail.position,
        data: { label: detail.label, adapter: detail.adapter },
      },
    ]);
  }, [rfNodes.length, setRfNodes]);

  // ---- drag-in: a session from the sidebar becomes a bound node ----
  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const raw = e.dataTransfer.getData('application/trigger-session');
      if (!raw) return;
      let s: SessionInfo;
      try {
        s = JSON.parse(raw) as SessionInfo;
      } catch {
        return;
      }
      const position = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      const id = `sess-${s.vendor}-${s.sessionId.slice(0, 8)}-${Date.now().toString(36)}`;
      const detail: AgentNode = {
        id,
        type: 'agent',
        label: s.name,
        adapter: 'session',
        promptTemplate: '{{input}}',
        workdir: s.cwd,
        config: {
          vendor: s.vendor,
          sessionId: s.sessionId,
          sessionPath: s.path,
          cwd: s.cwd,
          tier: 'mcp',
        },
        position,
      };
      nodeDetails.current.set(id, detail);
      setRfNodes((ns) => [
        ...ns,
        {
          id,
          type: 'agentNode',
          position,
          data: { label: s.name, adapter: 'session' },
        },
      ]);
      setSelection({ kind: 'node', id });
      // prefill the node's config with the session's ACTUAL effective model —
      // otherwise the inspector shows a misleading fresh-session default and a
      // future self-heal recreation would silently run the wrong model
      if (s.vendor === 'devin') {
        void fetch(`/api/session/effective-config?sessionId=${encodeURIComponent(s.sessionId)}`)
          .then((r) => r.json())
          .then((j: { found?: boolean; model?: string }) => {
            if (!j.found || !j.model) return;
            const d = nodeDetails.current.get(id);
            if (!d) return;
            const c = { ...(d.config as Record<string, unknown>) };
            if (!c.model) {
              c.model = j.model;
              nodeDetails.current.set(id, { ...d, config: c });
            }
          })
          .catch(() => undefined);
      }
    },
    [screenToFlowPosition, setRfNodes],
  );

  // panel-spawned session: create the node, then the backend launches the
  // vendor CLI with the pairing baked in — the session joins the flow itself
  const handleSpawn = useCallback(
    (spec: SpawnSpec) => {
      const id = `spawn-${spec.vendor}-${Date.now().toString(36)}`;
      const position = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
      const detail: AgentNode = {
        id,
        type: 'agent',
        label: spec.label,
        adapter: 'session',
        // the creation prompt IS the node's task — re-dispatched on every run,
        // not just baked into the initial session creation
        promptTemplate: spec.prompt.trim() || '{{input}}',
        workdir: spec.cwd,
        config: {
          vendor: spec.vendor,
          tier: 'mcp',
          cwd: spec.cwd,
          model: spec.model,
          thoughtLevel: spec.thoughtLevel,
          speed: spec.speed,
        },
        position,
      };
      nodeDetails.current.set(id, detail);
      setRfNodes((ns) => [
        ...ns,
        { id, type: 'agentNode', position, data: { label: spec.label, adapter: 'session' } },
      ]);
      setSelection({ kind: 'node', id });
      void fetch('/api/spawn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...spec, nodeId: id }),
      })
        .then((r) => r.json())
        .then((j: { ok?: boolean; error?: string; vendorSessionId?: string; needsAuth?: boolean }) => {
          if (!j.ok) console.error('spawn failed', j.error);
          if (j.vendorSessionId) {
            // link the node to its real vendor session from birth — enables
            // direct injection and future status streaming, and persist immediately
            const d = nodeDetails.current.get(id);
            if (d) {
              const updated = { ...d, config: { ...d.config, sessionId: j.vendorSessionId } };
              nodeDetails.current.set(id, updated);
              const c = latestCanvas.current;
              void saveGraph(rfToGraph(c.graph, c.rfNodes, c.rfEdges, nodeDetails.current)).catch(() => undefined);
            }
          }
          setTimeout(() => setSessionsKey((k) => k + 1), 6000);
        });
    },
    [rfNodes.length, setRfNodes],
  );

  const currentGraph = useCallback((): Graph => {
    return rfToGraph(graph, rfNodes, rfEdges, nodeDetails.current);
  }, [graph, rfNodes, rfEdges, screenToFlowPosition]);

  const persist = useCallback(async () => {
    const g = currentGraph();
    setGraph(g);
    localStorage.setItem('trigger-last-graph-id', g.id);
    await saveGraph(g);
    setSavedGraphs(await fetchGraphs());
  }, [currentGraph]);

  // autosave: persist the canvas every few seconds once restored. cheap
  // (small json to localhost) and makes close-without-saving a non-event
  useEffect(() => {
    const timer = setInterval(() => {
      if (!restoredRef.current) return;
      const g = currentGraph();
      localStorage.setItem('trigger-last-graph-id', g.id);
      void saveGraph(g).catch(() => undefined);
    }, 4000);
    return () => clearInterval(timer);
  }, [currentGraph, rfNodes.length]);


  const runFlow = useCallback(async () => {
    const g = currentGraph();
    setGraph(g);
    await startRun(g, input);
    // headless spawns create fresh vendor sessions — refresh the sidebar shortly after
    setTimeout(() => setSessionsKey((k) => k + 1), 8000);
  }, [currentGraph, input]);

  // ---- clipboard + marquee multi-ops ----
  const copySelection = useCallback((cut: boolean) => {
    const sel = rfNodes.filter((n) => n.selected);
    if (!sel.length) return;
    const ids = new Set(sel.map((n) => n.id));
    clipboard.current = {
      nodes: sel.map((n) => ({ ...(nodeDetails.current.get(n.id) as AgentNode) })),
      edges: rfEdges.filter((e) => ids.has(e.source) && ids.has(e.target)).map((e) => ({ source: e.source, target: e.target })),
    };
    if (cut) {
      for (const n of sel) nodeDetails.current.delete(n.id);
      setRfNodes((ns) => ns.filter((n) => !ids.has(n.id)));
      setRfEdges((es) => es.filter((e) => !ids.has(e.source) && !ids.has(e.target)));
    }
  }, [rfNodes, rfEdges, setRfNodes, setRfEdges]);

  const pasteClipboard = useCallback(() => {
    const clip = clipboard.current;
    if (!clip.nodes.length) return;
    const idMap = new Map<string, string>();
    const stamp = Date.now().toString(36);
    const newNodes = clip.nodes.map((n, i) => {
      const nid = n.id + '-cp' + stamp + i;
      idMap.set(n.id, nid);
      const detail = { ...n, id: nid, position: { x: n.position.x + 36, y: n.position.y + 36 } };
      nodeDetails.current.set(nid, detail);
      return { id: nid, type: 'agentNode' as const, position: detail.position, data: { label: detail.label, adapter: detail.adapter }, selected: true };
    });
    setRfNodes((ns) => [...ns.map((n) => ({ ...n, selected: false })), ...newNodes]);
    setRfEdges((es) => [
      ...es,
      ...clip.edges.filter((e) => idMap.has(e.source) && idMap.has(e.target)).map((e, i) => ({
        id: 'e-cp' + stamp + i,
        source: idMap.get(e.source)!,
        target: idMap.get(e.target)!,
        type: edgeTypeRef.current,
        data: { on: 'complete' },
      })),
    ]);
  }, [setRfNodes, setRfEdges]);

  const deleteSelection = useCallback(() => {
    const sel = rfNodes.filter((n) => n.selected);
    if (!sel.length) return;
    const ids = new Set(sel.map((n) => n.id));
    for (const n of sel) nodeDetails.current.delete(n.id);
    setRfNodes((ns) => ns.filter((n) => !ids.has(n.id)));
    setRfEdges((es) => es.filter((e) => !ids.has(e.source) && !ids.has(e.target)));
    setSelection(null);
  }, [rfNodes, setRfNodes, setRfEdges]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'c') copySelection(false);
      if ((e.ctrlKey || e.metaKey) && e.key === 'x') copySelection(true);
      if ((e.ctrlKey || e.metaKey) && e.key === 'v') pasteClipboard();
      if (e.key === 'Delete' || e.key === 'Backspace') deleteSelection();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [copySelection, pasteClipboard, deleteSelection]);

  // ---- right-click context menu: discoverable batch ops ----
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const openCtxMenu = useCallback((e: React.MouseEvent | MouseEvent, nodeId?: string) => {
    e.preventDefault();
    if (suppressCtxMenu.current) {
      suppressCtxMenu.current = false;
      return;
    }
    // right-clicking an unselected node makes it the sole selection — the menu
    // then acts on it; right-clicking inside a multi-selection keeps it
    if (nodeId) {
      const target = rfNodes.find((n) => n.id === nodeId);
      if (target && !target.selected) {
        setRfNodes((ns) => ns.map((n) => ({ ...n, selected: n.id === nodeId })));
        setSelection({ kind: 'node', id: nodeId });
      }
    }
    setCtxMenu({ x: e.clientX, y: e.clientY });
  }, [rfNodes, setRfNodes]);
  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('blur', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('blur', close);
    };
  }, [ctxMenu]);

  // ---- right-button marquee selection ----
  // left/middle drag pans the canvas (react-flow default); right-drag draws a
  // selection box on empty canvas. a right-click without drag still opens the
  // context menu — distinguished by drag distance.
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const marqueeTrack = useRef<{ startX: number; startY: number; moved: boolean } | null>(null);
  const suppressCtxMenu = useRef(false);
  useEffect(() => {
    const down = (e: MouseEvent) => {
      if (e.button !== 2) return;
      const el = e.target as HTMLElement;
      if (!el.closest?.('.react-flow__pane')) return;
      if (el.closest('.react-flow__node') || el.closest('.react-flow__controls') || el.closest('.react-flow__minimap')) return;
      marqueeTrack.current = { startX: e.clientX, startY: e.clientY, moved: false };
      e.preventDefault();
    };
    const move = (e: MouseEvent) => {
      const m = marqueeTrack.current;
      if (!m) return;
      if (Math.abs(e.clientX - m.startX) + Math.abs(e.clientY - m.startY) > 6) m.moved = true;
      if (m.moved) {
        setMarquee({ x1: m.startX, y1: m.startY, x2: e.clientX, y2: e.clientY });
        e.preventDefault();
      }
    };
    const up = (e: MouseEvent) => {
      const m = marqueeTrack.current;
      if (!m || e.button !== 2) return;
      marqueeTrack.current = null;
      setMarquee(null);
      if (!m.moved) return;
      suppressCtxMenu.current = true;
      const a = screenToFlowPosition({ x: Math.min(m.startX, e.clientX), y: Math.min(m.startY, e.clientY) });
      const b = screenToFlowPosition({ x: Math.max(m.startX, e.clientX), y: Math.max(m.startY, e.clientY) });
      const additive = e.shiftKey;
      setRfNodes((ns) =>
        ns.map((n) => {
          const w = n.measured?.width ?? 200;
          const h = n.measured?.height ?? 70;
          const hit = n.position.x < b.x && n.position.x + w > a.x && n.position.y < b.y && n.position.y + h > a.y;
          return { ...n, selected: hit ? true : additive ? Boolean(n.selected) : false };
        }),
      );
    };
    window.addEventListener('mousedown', down, true);
    window.addEventListener('mousemove', move, true);
    window.addEventListener('mouseup', up, true);
    return () => {
      window.removeEventListener('mousedown', down, true);
      window.removeEventListener('mousemove', move, true);
      window.removeEventListener('mouseup', up, true);
    };
  }, [screenToFlowPosition, setRfNodes]);

  // edge type live-switch: re-style existing edges too
  useEffect(() => {
    localStorage.setItem('trigger-edge-type', edgeType);
    setRfEdges((es) => es.map((e) => ({ ...e, type: edgeType })));
  }, [edgeType, setRfEdges]);

  // selection helpers
  const selectedNode = selection?.kind === 'node' ? (currentGraph().nodes.find((n) => n.id === selection.id) ?? null) : null;
  const selectedEdge =
    selection?.kind === 'edge'
      ? (rfEdges
          .map((e) => ({
            id: e.id,
            source: e.source,
            target: e.target,
            on: (e.data?.on as string) ?? 'complete',
            condition: (e.data?.condition as string) || undefined,
            label: (e.data?.labelText as string) || undefined,
          }))
          .find((e) => e.id === selection.id) ?? null)
      : null;

  const outgoingTriggers = useMemo(() => {
    if (!selectedNode) return [];
    const labelOf = (id: string) => nodeDetails.current.get(id)?.label ?? id;
    return rfEdges
      .filter((e) => e.source === selectedNode.id && ((e.data?.on as string) ?? '').startsWith('trigger:'))
      .map((e) => ({
        name: ((e.data?.on as string) ?? '').slice('trigger:'.length),
        targetLabel: labelOf(e.target),
        edgeLabel: (e.data?.labelText as string) || undefined,
      }));
  }, [selectedNode, rfEdges]);

  const updateNode = (updated: AgentNode) => {
    nodeDetails.current.set(updated.id, updated);
    setRfNodes((ns) =>
      ns.map((n) =>
        n.id === updated.id
          ? {
              ...n,
              data: { ...n.data, label: updated.label, adapter: updated.adapter, start: updated.start, join: updated.join },
            }
          : n,
      ),
    );
  };

  const updateEdge = (updated: FlowEdge) => {
    setRfEdges((es) =>
      es.map((e) =>
        e.id === updated.id
          ? {
              ...e,
              label: updated.label ?? (updated.on === 'complete' ? '' : updated.on),
              animated: updated.on.startsWith('trigger:'),
              data: { on: updated.on, condition: updated.condition, labelText: updated.label },
            }
          : e,
      ),
    );
  };

  const running = run?.status === 'running';

  return (
    <div className="app">
      <header className="toolbar">
        <span className="logo">Trigger</span>
        <input
          className="graph-name"
          value={graph.name}
          onChange={(e) => setGraph({ ...graph, name: e.target.value })}
        />
        <select
          value=""
          onChange={(e) => {
            const g = examples.find((x) => x.name === e.target.value)?.graph;
            if (g) void loadGraph(structuredClone(g));
          }}
        >
          <option value="">载入示例…</option>
          {examples.map((x) => (
            <option key={x.name} value={x.name}>
              {x.graph.name}
            </option>
          ))}
        </select>
        <select
          value=""
          onChange={(e) => {
            const g = savedGraphs.find((x) => x.id === e.target.value);
            if (g) loadGraph(structuredClone(g));
          }}
        >
          <option value="">已保存…</option>
          {savedGraphs.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <button className='spawn-btn' onClick={() => setShowSpawn(true)}>✦ 创建会话</button>
        <button onClick={addNode}>+ 节点</button>
        <select className='edge-type-pick' title='连线样式' value={edgeType} onChange={(e) => setEdgeType(e.target.value)}>
          <option value='tapered'>✦ 棱镜光带</option><option value='default'>∿ 贝塞尔</option>
          <option value='smoothstep'>⌐ 圆角折线</option>
          <option value='straight'>╱ 直线</option>
          <option value='step'>⊓ 直角折线</option>
        </select>
        <button onClick={() => setShowSetup(true)}>⚙ 安装 skill</button>
        <button
          title="Desktop 的会话宿主进程把每个打开过的会话冻在内存里永不刷新——重置它，下次打开即为最新。注意：Desktop 里正在跑 active 回合的会话会中断，请在它们空闲时使用"
          onClick={() => {
            if (!window.confirm('重置 Devin Desktop 的会话记忆？\n\nDesktop 本体不受影响，但正在跑 active 回合的会话会中断。\n确定没有重要会话在运行吗？')) return;
            void fetch('/api/devin/reload-acp', { method: 'POST' })
              .then((r) => r.json())
              .then((j: { hint?: string; error?: string }) => window.alert(j.hint ?? j.error ?? '完成'));
          }}
        >⟳ 刷新会话记忆</button>
        <button onClick={() => void persist()}>保存</button>
        {running ? (
          <button className="danger" onClick={() => {
            if (!run) return;
            void stopRun(run.id).then(async () => {
              // reconcile with server truth: if the run was already finished (or
              // never existed server-side), the stop is a no-op and no broadcast
              // follows — without this re-fetch the UI would wait forever.
              try {
                const runs = await (await fetch('/api/runs')).json() as RunState[];
                const mine = runs.find((r) => r.id === run.id);
                if (mine) setRun(mine);
                else setRun((prev) => (prev?.id === run.id ? { ...prev, status: 'done' } : prev));
              } catch { /* server unreachable — the ws watchdog will heal */ }
            });
          }}>
            ■ 停止
          </button>
        ) : (
          <button className="primary" onClick={() => void runFlow()}>
            ▶ 运行
          </button>
        )}
        {run ? (
          <span className={`run-status ${run.status}`}>
            {run.status === 'running' ? `运行中 · ${run.steps} 步` : `${run.status} · ${run.steps} 步`}
          </span>
        ) : null}
      </header>

      <div className="input-bar">
        <span>INPUT //</span>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="本次运行的总目标，模板中用 {{input}} 引用"
        />
      </div>

      <div className="main">
        <SessionsSidebar refreshKey={sessionsKey} />
        <div className="canvas" onDrop={onDrop} onDragOver={(e) => e.preventDefault()}>
          <ReactFlow
            nodes={displayNodes}
            edges={rfEdges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={(_, node) => setSelection({ kind: 'node', id: node.id })}
            onEdgeClick={(_, edge) => setSelection({ kind: 'edge', id: edge.id })}
            onEdgeContextMenu={(e, edge) => {
              // right-click an edge deletes it outright — re-dragging is cheap,
              // and hunting the delete button in the sidebar was friction
              e.preventDefault();
              setRfEdges((eds) => eds.filter((x) => x.id !== edge.id));
              setSelection((sel) => (sel?.kind === 'edge' && sel.id === edge.id ? null : sel));
            }}
            onPaneClick={() => setSelection(null)}
            onNodeContextMenu={(e, node) => openCtxMenu(e, node.id)}
            onPaneContextMenu={(e) => openCtxMenu(e as MouseEvent)}
            panOnDrag={[0, 1]}
            fitView
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={18} color="#D5DDD9" />
            <Controls />
            <MiniMap pannable zoomable className="minimap" />
          </ReactFlow>
          {rfNodes.length === 0 ? (
            <div className="empty-guide">
              <div className="eg-step"><span className="eg-no">01</span> 从左侧拖入 agent 会话，或点「✦ 创建会话」造一个新的</div>
              <div className="eg-step"><span className="eg-no">02</span> 拖出连线箭头编排顺序，trigger 模式听 agent 指令</div>
              <div className="eg-step"><span className="eg-no">03</span> 填上目标 input，点「▶ 运行」</div>
            </div>
          ) : null}
          {ctxMenu ? (
            <div className="ctx-menu" style={{ left: ctxMenu.x, top: ctxMenu.y }} onClick={(e) => e.stopPropagation()}>
              <button onClick={() => { copySelection(false); setCtxMenu(null); }}>复制<span className="ctx-key">Ctrl+C</span></button>
              <button onClick={() => { copySelection(true); setCtxMenu(null); }}>剪切<span className="ctx-key">Ctrl+X</span></button>
              <button onClick={() => { pasteClipboard(); setCtxMenu(null); }}>粘贴<span className="ctx-key">Ctrl+V</span></button>
              <button className="ctx-danger" onClick={() => { deleteSelection(); setCtxMenu(null); }}>删除<span className="ctx-key">Del</span></button>
            </div>
          ) : null}
          {marquee ? createPortal(
            <div
              className="marquee-rect"
              style={{
                left: Math.min(marquee.x1, marquee.x2),
                top: Math.min(marquee.y1, marquee.y2),
                width: Math.abs(marquee.x2 - marquee.x1),
                height: Math.abs(marquee.y2 - marquee.y1),
              }}
            />,
            document.body,
          ) : null}
        </div>
        {(selection || run) ? (
        <div className="side">
          {selectedNode ? (
            <NodeInspector
              node={selectedNode}
              run={run?.nodes[selectedNode.id]}
              adapterInfo={adapterInfo}
              outgoingTriggers={outgoingTriggers}
              onChange={updateNode}
              onDelete={() => {
                nodeDetails.current.delete(selectedNode.id);
                setRfNodes((ns) => ns.filter((n) => n.id !== selectedNode.id));
                setRfEdges((es) => es.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id));
                setSelection(null);
              }}
            />
          ) : selectedEdge ? (
            <EdgeInspector
              edge={selectedEdge}
              onChange={updateEdge}
              onDelete={() => {
                setRfEdges((es) => es.filter((e) => e.id !== selectedEdge.id));
                setSelection(null);
              }}
            />
          ) : (
            <div className="inspector hint">
              <h3>循环控制</h3>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <label style={{ flex: 1, fontSize: 12 }}>
                  单节点次数上限
                  <input
                    type="number" min={0} style={{ width: '100%' }}
                    value={graph.maxVisitsPerNode ?? 10}
                    onChange={(e) => setGraph((g) => ({ ...g, maxVisitsPerNode: Number(e.target.value) }))}
                  />
                </label>
                <label style={{ flex: 1, fontSize: 12 }}>
                  总步数上限
                  <input
                    type="number" min={0} style={{ width: '100%' }}
                    value={graph.maxTotalSteps ?? 100}
                    onChange={(e) => setGraph((g) => ({ ...g, maxTotalSteps: Number(e.target.value) }))}
                  />
                </label>
              </div>
              <p style={{ fontSize: 11, opacity: 0.7, marginTop: -6 }}>填 0 = 不限（回环流程慎用，注意 token 成本）</p>
              <h3>用法</h3>
              <p>1. 从左侧把 agent 会话<b>拖进画布</b>生成节点（继承会话名，可改）</p>
              <p>2. 或在会话里输入 <code>/trigger create</code> 让节点自己出现</p>
              <p>3. 拖线连箭头；点箭头可改成 trigger 模式——agent 输出 [[trigger:名]] 或调用 trigger_done 才沿此箭头走</p>
              <p>4. 会话节点点开后「生成接入文本」，粘贴进对应会话完成接入</p>
              <p>5. 先点「⚙ 安装 skill」把 trigger 协议装进各 agent</p>
            </div>
          )}
          <EventLog run={run} />
        </div>
        ) : null}
      </div>

      {showSetup ? <SetupModal onClose={() => setShowSetup(false)} /> : null}
      {showSpawn ? <CreateSpawnDialog onClose={() => setShowSpawn(false)} onSpawn={handleSpawn} /> : null}
    </div>
  );
}

export default function App() {
  return (
    <ReactFlowProvider>
      <Panel />
    </ReactFlowProvider>
  );
}
