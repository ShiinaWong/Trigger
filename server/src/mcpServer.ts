import { randomUUID } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import type { InboxBridge } from './inbox.js';
import { loadMcpBindings, saveMcpBinding } from './store.js';

// Minimal but spec-conformant MCP endpoint (streamable-HTTP flavor):
// single POST route handling JSON-RPC, plain-JSON responses.
// Exposes the trigger control-plane tools to any agent that supports MCP.

const PROTOCOL_VERSION = '2025-03-26';

const TOOLS = [
  {
    name: 'trigger_join',
    description:
      '将此会话接入 Trigger 编排面板。有配对码时绑定到对应节点；无配对码时会在面板上创建一个新节点（即 /trigger create）。',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: '面板节点显示的 4 位配对码（可选）' },
        label: { type: 'string', description: '这个会话/角色的名字，会显示在面板节点上' },
      },
    },
  },
  {
    name: 'trigger_done',
    description:
      '报告当前任务完成。trigger 参数填面板要求的触发名（如 approved / needs-revision），决定流程沿哪条箭头走；' +
      '可填多个（英文逗号分隔，如 approved,publish），每条匹配的箭头都会触发——由你判断信息该流向哪些下游。' +
      '在循环结构中，trigger 填 break 表示迭代已收敛——本次完成后不再触发下游，循环终止。' +
      '如果返回里有下一个任务，立即开始执行它，不要再询问用户。',
    inputSchema: {
      type: 'object',
      properties: {
        trigger: { type: 'string', description: '触发名（可选，无分支决策时省略；多个用英文逗号分隔）' },
        summary: { type: 'string', description: '给下游 agent 的交接内容：你的完整产出/结论' },
      },
    },
  },
  {
    name: 'trigger_await',
    description:
      '长轮询等待下一个任务。若返回 again，立即再次调用本工具继续等待，不要输出其他内容、不要结束回合。' +
      '若返回任务，立即执行该任务。',
    inputSchema: {
      type: 'object',
      properties: {
        holdSeconds: { type: 'number', description: '本次最长等待秒数，默认 100' },
      },
    },
  },
  {
    name: 'trigger_check',
    description: '非阻塞检查是否有等待中的任务。仅在长轮询中断后恢复时使用。',
    inputSchema: { type: 'object', properties: {} },
  },
];

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number;
  method?: string;
  params?: {
    name?: string;
    arguments?: Record<string, unknown>;
    [k: string]: unknown;
  };
}

function rpcResult(id: string | number | undefined, result: unknown) {
  return { jsonrpc: '2.0', id: id ?? null, result };
}

function rpcError(id: string | number | undefined, code: number, message: string) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}

function toolText(id: string | number | undefined, obj: unknown) {
  return rpcResult(id, {
    content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2) }],
  });
}

export function mountMcp(app: Express, inbox: InboxBridge, nodeLabelOf: (nodeId: string) => string | undefined) {
  // bindings are keyed by MCP session id (Mcp-Session-Id header) so multiple
  // agents can drive different nodes concurrently over the one endpoint.
  // Hydrate persisted bindings on boot so running stdio bridges survive panel restarts.
  const clientNodes = new Map<string, string>(Object.entries(loadMcpBindings()));
  for (const nodeId of new Set(clientNodes.values())) {
    if (nodeLabelOf(nodeId) !== undefined) {
      inbox.bindNode(nodeId, 'restored');
    }
  }

  function clientKey(req: Request): string {
    return (req.headers['mcp-session-id'] as string) ?? 'anonymous';
  }

  function headerNodeId(req: Request): string | undefined {
    const raw = req.headers['x-trigger-node-id'];
    const val = Array.isArray(raw) ? raw[0] : raw;
    return val?.trim() || undefined;
  }

  function resolveNodeId(req: Request, params: Record<string, unknown> | undefined): string | undefined {
    const explicit = params?.nodeId as string | undefined;
    if (explicit) return explicit;
    const fromHeader = headerNodeId(req);
    if (fromHeader) {
      inbox.bindNode(fromHeader, 'session-mcp');
      const key = clientKey(req);
      if (key !== 'anonymous') {
        clientNodes.set(key, fromHeader);
        saveMcpBinding(key, fromHeader);
      }
      return fromHeader;
    }
    const restored = clientNodes.get(clientKey(req));
    if (restored) inbox.bindNode(restored, 'bridge');
    return restored;
  }

  app.post('/mcp', async (req: Request, res: Response) => {
    const body = req.body as JsonRpcRequest | JsonRpcRequest[];
    if (Array.isArray(body)) {
      res.status(400).json(rpcError(undefined, -32600, 'batch not supported'));
      return;
    }
    const { id, method, params } = body;

    switch (method) {
      case 'initialize': {
        // issue a session id unless the client already brings one (the stdio
        // bridge generates its own per-process id so agents stay distinct)
        let sid = req.headers['mcp-session-id'] as string | undefined;
        if (!sid) {
          sid = randomUUID();
          res.setHeader('mcp-session-id', sid);
        }
        const fromHeader = headerNodeId(req);
        if (fromHeader) {
          inbox.bindNode(fromHeader, 'session-mcp');
          clientNodes.set(sid, fromHeader);
          saveMcpBinding(sid, fromHeader);
        }
        res.json(
          rpcResult(id, {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: { name: 'trigger-panel', version: '0.2.0' },
            instructions:
              '你是 Trigger 多 agent 编排面板的一个节点。任务完成后调用 trigger_done 提交完整 summary（与可选 trigger 分支名）；若返回下一个任务则继续执行。',
          }),
        );
        return;
      }
      case 'notifications/initialized':
      case 'initialized': {
        res.status(202).end();
        return;
      }
      case 'ping': {
        res.json(rpcResult(id, {}));
        return;
      }
      case 'tools/list': {
        res.json(rpcResult(id, { tools: TOOLS }));
        return;
      }
      case 'tools/call': {
        const name = params?.name;
        const args = (params?.arguments ?? {}) as Record<string, unknown>;
        try {
          switch (name) {
            case 'trigger_join': {
              const prebound = headerNodeId(req);
              if (prebound && !args.code) {
                inbox.bindNode(prebound, (args.label as string | undefined) ?? 'session-mcp');
                const key = clientKey(req);
                clientNodes.set(key, prebound);
                saveMcpBinding(key, prebound);
                res.json(
                  toolText(id, {
                    ok: true,
                    nodeId: prebound,
                    nodeLabel: nodeLabelOf(prebound),
                    created: false,
                    next: '此会话已自动绑定到面板节点。若当前消息已包含任务，直接执行并在完成后调用 trigger_done；否则调用 trigger_await 等待任务。',
                  }),
                );
                return;
              }
              const result = inbox.join({ code: args.code as string | undefined, label: args.label as string | undefined });
              if (result.error) {
                if (prebound) {
                  inbox.bindNode(prebound, (args.label as string | undefined) ?? 'session-mcp');
                  const key = clientKey(req);
                  clientNodes.set(key, prebound);
                  saveMcpBinding(key, prebound);
                  res.json(
                    toolText(id, {
                      ok: true,
                      nodeId: prebound,
                      nodeLabel: nodeLabelOf(prebound),
                      created: false,
                      next: '此会话已通过传输层身份绑定到面板节点。若当前消息已包含任务，请立即执行并在完成后调用 trigger_done。',
                    }),
                  );
                  return;
                }
                res.json(toolText(id, { error: result.error }));
                return;
              }
              if (result.nodeId) {
                const key = clientKey(req);
                clientNodes.set(key, result.nodeId);
                saveMcpBinding(key, result.nodeId);
              }
              const label = result.nodeId ? nodeLabelOf(result.nodeId) : undefined;
              res.json(
                toolText(id, {
                  ok: true,
                  nodeId: result.nodeId,
                  nodeLabel: label,
                  created: result.created ?? false,
                  next: '若当前消息已包含任务内容，请直接执行该任务并在完成后调用 trigger_done（不要先调用 trigger_await）；若当前无任务，再调用 trigger_await 接收。',
                }),
              );
              return;
            }
            case 'trigger_done': {
              const nodeId = resolveNodeId(req, args);
              if (!nodeId) {
                res.json(toolText(id, { error: '尚未 trigger_join 绑定节点' }));
                return;
              }
              const out = await inbox.done(nodeId, {
                trigger: args.trigger as string | undefined,
                summary: args.summary as string | undefined,
              });
              if (out.status === 'next-task') {
                res.json(toolText(id, { status: 'next-task', instruction: '立即执行以下任务，完成后再次调用 trigger_done', task: out.task.text }));
              } else {
                res.json(toolText(id, { status: 'idle', instruction: '当前无后续任务。调用 trigger_await 长轮询等待下一任务，不要结束回合。' }));
              }
              return;
            }
            case 'trigger_await': {
              const nodeId = resolveNodeId(req, args);
              if (!nodeId) {
                res.json(toolText(id, { error: '尚未 trigger_join 绑定节点' }));
                return;
              }
              const holdMs = Math.min(Math.max(Number(args.holdSeconds ?? 100), 5), 600) * 1000;
              const out = await inbox.awaitTask(nodeId, holdMs);
              if (out.status === 'next-task') {
                res.json(toolText(id, { status: 'next-task', instruction: '立即执行以下任务，完成后调用 trigger_done', task: out.task.text }));
              } else {
                res.json(toolText(id, { status: 'again', instruction: '立即再次调用 trigger_await 继续等待。' }));
              }
              return;
            }
            case 'trigger_check': {
              const nodeId = resolveNodeId(req, args);
              if (!nodeId) {
                res.json(toolText(id, { error: '尚未 trigger_join 绑定节点' }));
                return;
              }
              const out = inbox.check(nodeId);
              if (out.status === 'next-task') {
                res.json(toolText(id, { status: 'next-task', instruction: '立即执行以下任务，完成后调用 trigger_done', task: out.task.text }));
              } else {
                res.json(toolText(id, { status: 'idle', instruction: '无等待任务。调用 trigger_await 继续。' }));
              }
              return;
            }
            default:
              res.json(rpcError(id, -32601, `unknown tool: ${name}`));
              return;
          }
        } catch (err) {
          res.json(rpcError(id, -32000, err instanceof Error ? err.message : String(err)));
          return;
        }
      }
      default: {
        // notifications without id need no response
        if (id === undefined) {
          res.status(202).end();
          return;
        }
        res.json(rpcError(id, -32601, `method not supported: ${method}`));
      }
    }
  });

  // some clients probe with GET for SSE — we don't stream, say so cleanly
  app.get('/mcp', (_req, res) => {
    res.status(405).json({ error: 'streamable-http POST only' });
  });
}
