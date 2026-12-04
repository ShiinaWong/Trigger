import { useEffect, useState } from 'react';
import type { AgentNode, NodeRun } from '../types';

// Session-node controls: pairing/kick text for bringing the real session
// under panel control, binding status, and manual completion fallback.

interface InboxState {
  queue: { id: string; text: string }[];
  bound: boolean;
  binding?: { clientLabel: string; boundAt: number };
  pending: boolean;
}

export function SessionControls(props: {
  node: AgentNode;
  run?: NodeRun;
  outgoingTriggers: { name: string; targetLabel: string; edgeLabel?: string }[];
}) {
  const { node, outgoingTriggers } = props;
  const [kick, setKick] = useState<{ code: string; text: string } | null>(null);
  const [inbox, setInbox] = useState<InboxState | null>(null);
  const [copied, setCopied] = useState(false);
  const [manualTrigger, setManualTrigger] = useState('');
  const [manualSummary, setManualSummary] = useState('');

  const refreshInbox = () => {
    void fetch(`/api/nodes/${node.id}/inbox`)
      .then((r) => r.json())
      .then((j) => setInbox(j as InboxState));
  };

  useEffect(() => {
    refreshInbox();
    const t = setInterval(refreshInbox, 3000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node.id]);

  const genKick = async () => {
    const r = await fetch(`/api/nodes/${node.id}/kick`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: node.label, triggers: outgoingTriggers }),
    });
    const j = (await r.json()) as { code: string; text: string };
    setKick(j);
  };

  const copyKick = async () => {
    if (!kick) return;
    try {
      await navigator.clipboard.writeText(kick.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard api may fail in some contexts — user can select manually
    }
  };

  // devin sessions can be injected directly through the ACP control plane —
  // no clipboard, no paste: the pairing text lands in the session as a user message
  const vendor = node.config?.vendor as string | undefined;
  const vendorSessionId = node.config?.sessionId as string | undefined;
  const canInject = vendor === 'devin' && !!vendorSessionId;
  const [injectState, setInjectState] = useState<'idle' | 'sending' | 'ok' | 'fail'>('idle');
  const [injectError, setInjectError] = useState('');

  const injectKick = async () => {
    setInjectState('sending');
    setInjectError('');
    const r = await fetch(`/api/nodes/${node.id}/kick`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: node.label, triggers: outgoingTriggers }),
    });
    const j = (await r.json()) as { code: string; text: string };
    const res = await fetch('/api/inject', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vendor: 'devin', sessionId: vendorSessionId, text: j.text, nodeId: node.id }),
    });
    const out = (await res.json()) as { ok?: boolean; error?: string };
    if (out.ok) {
      setInjectState('ok');
      setTimeout(() => setInjectState('idle'), 2500);
    } else {
      setInjectState('fail');
      setInjectError(out.error ?? '未知错误');
    }
  };

  const completeManual = async () => {
    await fetch(`/api/nodes/${node.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        trigger: manualTrigger || undefined,
        summary: manualSummary || undefined,
      }),
    });
    setManualSummary('');
    refreshInbox();
  };

  const waiting = props.run?.status === 'running';

  return (
    <div className="session-controls">
      <div className="binding-row">
        接入状态：
        {inbox?.bound ? (
          <span className="install-chip ok">✓ 已接入（{inbox.binding?.clientLabel ?? 'agent'}）</span>
        ) : (
          <span className="install-chip missing">未接入</span>
        )}
        {inbox && inbox.queue.length > 0 ? <span className="install-chip warn-chip">队列 {inbox.queue.length}</span> : null}
      </div>

      {canInject ? (
        <div className="inject-row">
          <button className="primary" onClick={() => void injectKick()} disabled={injectState === 'sending'}>
            {injectState === 'sending' ? '注入中…' : injectState === 'ok' ? '✓ 已注入到会话' : '⚡ 一键注入接入指令'}
          </button>
          {injectState === 'fail' ? <span className="inject-error">{injectError}</span> : null}
          <div className="kick-hint">直接以用户消息发送到该 Devin 会话——不用复制粘贴。会话收到后自行 trigger_join 接入。</div>
        </div>
      ) : null}

      {!kick ? (
        <button onClick={() => void genKick()}>{canInject ? '改用剪贴板文本' : '生成接入文本（含配对码）'}</button>
      ) : (
        <div className="kick-box">
          <div className="kick-header">
            配对码 <b>{kick.code}</b>
            <button onClick={() => void copyKick()}>{copied ? '✓ 已复制' : '复制'}</button>
          </div>
          <pre>{kick.text}</pre>
          <div className="kick-hint">粘贴到该 agent 会话中发送，会话即接入面板。之后流程自动驱动它。</div>
        </div>
      )}

      {waiting ? (
        <div className="manual-complete">
          <h4>手动完成（兜底）</h4>
          {outgoingTriggers.length > 0 ? (
            <label>
              触发方向
              <select value={manualTrigger} onChange={(e) => setManualTrigger(e.target.value)}>
                <option value="">（无触发 — 仅完成）</option>
                {outgoingTriggers.map((t) => (
                  <option key={t.name} value={t.name}>
                    [[trigger:{t.name}]] → {t.targetLabel}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label>
            产出/交接内容
            <textarea rows={3} value={manualSummary} onChange={(e) => setManualSummary(e.target.value)} placeholder="粘贴 agent 的输出，或手写交接摘要" />
          </label>
          {props.run?.tail ? (
            <button onClick={() => setManualSummary(props.run?.tail ?? '')}>⤵ 填入 agent 当前输出</button>
          ) : null}
          <button className="primary" onClick={() => void completeManual()}>
            标记完成并路由
          </button>
          <div className="kick-hint">
            留空点击 = 自动回填 agent 当前的真实产出（antigravity 读转录）。注意：标记完成只结束面板等待——agent 在厂商应用里会把当前回合跑完，这是正常的。
          </div>
        </div>
      ) : null}
    </div>
  );
}
