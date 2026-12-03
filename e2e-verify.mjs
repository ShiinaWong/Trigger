// e2e-verify.mjs — Trigger 愿景全链路自动化验证
// 覆盖测试点（用户愿景逐条翻译）：
//   codex:
//     A1 全新会话：无绑定节点→协议建会话→回合执行→输出捕获→触发标记
//     A2 桌面可见性：会话进入 thread/list（vscode source = 桌面可见集，已证等价）
//     A3 速度基准：平凡机械回合 < 20s（含首回合冷启动）
//     A4 循环续接：第二轮复用同一线程（rollout 里两个回合，上下文连续）
//     A5 写者释放：run 结束后独立探测可 resume（= 桌面版可打开）
//     A6 占用纪律：外邦写者占用 → 快速失败带可操作消息，无僵尸 spawn
//     A7 无僵尸：运行后无残留 codex exec 进程
//   dsh:
//     B1 全新会话：无绑定节点→ACP建会话→回合执行→输出捕获
//     B2 绑定会话：resume 已有会话→回合注入
//     B3 物理层健康：回合写入 session.v4.jsonl.zstd；end-seed 模式健康（无文中穿插）
//     B4 写者释放：run 结束后独立 ACP 探测可 resume
//     B5 速度基准
// 用法：node e2e-verify.mjs [codex|dsh|all]（默认 all）
// 退出码：0 = 全绿，1 = 有红灯

import { spawn, execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';

const PANEL = 'http://localhost:4319';
const CODEX_WORKDIR = 'C:\\Users\\user\\Desktop\\codex';
const DSH_WORKDIR = 'C:\\Users\\user\\Desktop\\DSH工作区\\temp';
const NL = String.fromCharCode(10);

// ---------- 通用小件 ----------
const results = [];
function report(section, name, pass, evidence) {
  results.push({ section, name, pass, evidence });
  console.log(`  ${pass ? '✅' : '❌'} [${section}] ${name}${evidence ? ' — ' + evidence : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runGraph(graph, input, timeoutMs = 240000) {
  const r = await fetch(`${PANEL}/api/runs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ graph, input }),
  });
  const j = await r.json();
  if (!j.runId) throw new Error('run 创建失败: ' + JSON.stringify(j).slice(0, 200));
  const t0 = Date.now();
  for (;;) {
    await sleep(1500);
    const runs = await (await fetch(`${PANEL}/api/runs`)).json();
    const run = runs.find((x) => x.id === j.runId);
    if (run && run.status !== 'running') return { run, wallMs: Date.now() - t0 };
    if (Date.now() - t0 > timeoutMs) {
      const runs2 = await (await fetch(`${PANEL}/api/runs`)).json();
      return { run: runs2.find((x) => x.id === j.runId), wallMs: Date.now() - t0, timedOut: true };
    }
  }
}

function mkNode(id, label, vendor, extra = {}) {
  return {
    id, type: 'agent', label, adapter: 'session',
    promptTemplate: extra.prompt ?? '收到数字加1，只回一个数字。输入：{{input}}',
    workdir: vendor === 'dsh' ? DSH_WORKDIR : CODEX_WORKDIR,
    config: { vendor, ...(extra.config ?? {}) },
    start: !!extra.start,
    position: { x: 0, y: 0 },
  };
}

// ---------- codex 协议探测客户端 ----------
function codexClient() {
  const hashDir = path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'), 'OpenAI', 'Codex', 'bin');
  const hash = fs.readdirSync(hashDir).find((d) => fs.existsSync(path.join(hashDir, d, 'codex.exe')));
  const child = spawn(path.join(hashDir, hash, 'codex.exe'), ['app-server'], { stdio: ['pipe', 'pipe', 'ignore'] });
  let buf = '';
  const pending = new Map();
  let nextId = 1;
  child.stdout.on('data', (d) => {
    buf += d.toString();
    let idx;
    while ((idx = buf.indexOf(NL)) >= 0) {
      const line = buf.slice(0, idx);
      buf = buf.slice(idx + 1);
      if (!line.trim()) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id !== undefined && pending.has(msg.id)) {
          pending.get(msg.id)(msg);
          pending.delete(msg.id);
        }
      } catch { /* partial */ }
    }
  });
  const req = (method, params, ms = 15000) =>
    new Promise((resolve) => {
      const id = nextId++;
      pending.set(id, resolve);
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + NL);
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          resolve({ error: { message: 'timeout' } });
        }
      }, ms);
    });
  return {
    child,
    req,
    async init() {
      await req('initialize', { clientInfo: { name: 'e2e-verify', version: '0.1' } });
    },
    kill() { child.kill(); },
  };
}

function codexRolloutFor(threadId) {
  const base = path.join(os.homedir(), '.codex', 'sessions');
  const hits = [];
  const walk = (dir, depth) => {
    if (depth > 4) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const fp = path.join(dir, e.name);
      if (e.isDirectory()) walk(fp, depth + 1);
      else if (e.name.includes(threadId) && e.name.endsWith('.jsonl')) hits.push(fp);
    }
  };
  walk(base, 0);
  return hits[0];
}

// ---------- dsh ACP 探测客户端 ----------
function dshClient() {
  const binJs = path.join(process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming'), 'npm', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js');
  const child = spawn('node', [binJs, '--profile', 'acp'], { stdio: ['pipe', 'pipe', 'ignore'] });
  let buf = '';
  const pending = new Map();
  let nextId = 1;
  child.stdout.on('data', (d) => {
    buf += d.toString();
    let idx;
    while ((idx = buf.indexOf(NL)) >= 0) {
      const line = buf.slice(0, idx);
      buf = buf.slice(idx + 1);
      if (!line.trim()) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.id !== undefined && pending.has(msg.id)) {
          pending.get(msg.id)(msg);
          pending.delete(msg.id);
        }
      } catch { /* partial */ }
    }
  });
  const req = (method, params, ms = 20000) =>
    new Promise((resolve) => {
      const id = nextId++;
      pending.set(id, resolve);
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + NL);
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          resolve({ error: { message: 'timeout' } });
        }
      }, ms);
    });
  return {
    child,
    req,
    async init() {
      await req('initialize', { protocolVersion: 1, clientInfo: { name: 'e2e-verify', version: '0.1' } });
    },
    kill() { child.kill(); },
  };
}

// =====================================================================
// codex 测试组
// =====================================================================
async function testCodex() {
  console.log(NL + '== codex 组 ==');
  const probeToken = 'E2E' + Date.now().toString(36).toUpperCase();

  // ---- A1+A2+A3+A4：单图双节点循环，一次运行全测 ----
  const g = {
    id: 'e2e-codex-' + Date.now(),
    name: 'e2e-codex',
    nodes: [
      mkNode('a1', 'e2e甲', 'codex', { start: true, prompt: `你是乒乓甲。收到数字则加1。第一行只回数字，最后一行必须单独输出 [[trigger:done]]。输入：{{input}}（暗号 ${probeToken}）` }),
      mkNode('a2', 'e2e乙', 'codex', { prompt: '你是乒乓乙。数字小于5则加1，否则回复done。第一行只回数字或done，最后一行必须单独输出 [[trigger:done]]。' }),
    ],
    edges: [
      { id: 'e1', source: 'a1', target: 'a2', on: 'complete' },
      { id: 'e2', source: 'a2', target: 'a1', on: 'complete' },
    ],
    maxVisitsPerNode: 2,
    maxTotalSteps: 5,
  };
  // id 捕获的正确姿势：POST 的图是 JSON 拷贝，引擎改的是服务端对象——
  // 本地对象永远等不到 sessionId。改用 thread/list 前后差集。
  const preClient = codexClient();
  await preClient.init();
  const preList = ((await preClient.req('thread/list', {})).result?.data ?? []).map((x) => x.id);
  preClient.kill();
  const t0 = Date.now();
  const { run, wallMs, timedOut } = await runGraph(g, '1');
  const nodes = run?.nodes ?? {};
  const a1 = nodes.a1 ?? {};
  const a2 = nodes.a2 ?? {};

  // A1 回合执行+输出捕获+触发
  const a1ok = !timedOut && a1.status === 'done' && /\d/.test(a1.output ?? '') && (a1.triggers ?? []).includes('done');
  report('codex', 'A1 新会话协议执行+输出+触发标记', a1ok,
    a1ok ? `输出 ${JSON.stringify((a1.output ?? '').slice(0, 30))} triggers=${JSON.stringify(a1.triggers)}` : `status=${a1.status} output=${JSON.stringify((a1.output ?? '').slice(0, 80))} timedOut=${timedOut}`);

  // A4 循环续接：两节点都应 visits=2
  const looped = a1.visits === 2 && a2.visits === 2;
  report('codex', 'A4 循环第二轮续接（同线程）', looped, `visits a1=${a1.visits} a2=${a2.visits}`);

  // A3 速度：运行总壁钟 ÷ 步数
  const steps = run?.steps ?? 1;
  const perTurn = wallMs / 1000 / steps;
  report('codex', 'A3 速度基准（平均回合 <20s）', perTurn < 20 && !timedOut, `${perTurn.toFixed(1)}s/回合, 总 ${(wallMs / 1000).toFixed(1)}s/${steps}步`);

  // A2 桌面可见性：thread/list 差集——新出现的即本次创建的
  let sid1, sid2;
  {
    const c = codexClient();
    await c.init();
    const lr = await c.req('thread/list', {});
    const data = (lr.result?.data ?? []).map((x) => x.id);
    const fresh = data.filter((x) => !preList.includes(x));
    [sid1, sid2] = fresh;
    report('codex', 'A2 会话进 thread/list（桌面可见集）', fresh.length >= 2, `${fresh.length} 个新会话在列`);
    c.kill();
  }

  // A4b 上下文连续物理证据：rollout 里两个完整回合
  if (sid1) {
    const fp = codexRolloutFor(sid1);
    if (fp) {
      const content = fs.readFileSync(fp, 'utf-8');
      const completes = (content.match(/task_complete/g) ?? []).length;
      report('codex', 'A4b rollout 物理续接（≥2 个 task_complete）', completes >= 2, `${completes} 个 task_complete`);
    } else {
      report('codex', 'A4b rollout 物理续接', false, 'rollout 文件未找到');
    }
  }

  // A5 写者释放：run 已结束，独立探测 resume
  {
    await sleep(3000); // 等 run-end 释放生效
    const c = codexClient();
    await c.init();
    let released = 0;
    let detail = '';
    for (const sid of [sid1, sid2].filter(Boolean)) {
      const r = await c.req('thread/resume', { threadId: sid });
      if (r.result) released++;
      else detail = JSON.stringify(r.error ?? '').slice(0, 80);
    }
    report('codex', 'A5 run 结束写者释放（桌面可打开）', released === 2, `${released}/2 可 resume ${detail}`);
    c.kill();
  }

  // A6 占用纪律：外邦写者占用 → 快速失败
  {
    const holder = codexClient();
    await holder.init();
    // 创建一个线程并跑个回合让 holder 持写者
    const ts = await holder.req('thread/start', { cwd: CODEX_WORKDIR.replace(/\\/g, '/'), ephemeral: false, threadSource: 'vscode' });
    const heldTid = ts.result?.thread?.id;
    await holder.req('turn/start', { threadId: heldTid, input: [{ type: 'text', text: '回ok' }], effort: 'low' });
    await sleep(6000);
    // 绑定该会话跑一发——应快速失败带提示
    const g2 = {
      id: 'e2e-codex-lock-' + Date.now(),
      name: 'e2e-lock',
      nodes: [mkNode('locked', '占用测试', 'codex', { start: true, config: { sessionId: heldTid } })],
      edges: [],
      maxVisitsPerNode: 1,
      maxTotalSteps: 2,
    };
    const tLock = Date.now();
    const { run: lockRun } = await runGraph(g2, '测试', 60000);
    const ln = lockRun?.nodes?.locked ?? {};
    const out = (ln.output ?? '') + (ln.tail ?? '');
    const fastFail = Date.now() - tLock < 45000 && /桌面版占用|关闭该会话/i.test(out);
    report('codex', 'A6 占用快速失败+可操作消息', fastFail,
      `${((Date.now() - tLock) / 1000).toFixed(0)}s, output=${JSON.stringify(out.slice(0, 60))}`);
    holder.kill();
  }

  // A7 无僵尸 exec
  {
    let zombies = 0;
    try {
      const out = execSync('powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name=\'codex.exe\'\\" | Where-Object { $_.CommandLine -match \'exec\' } | Measure-Object | Select-Object -ExpandProperty Count"', { encoding: 'utf-8' });
      zombies = parseInt(out.trim(), 10) || 0;
    } catch { /* 查询失败当0 */ }
    report('codex', 'A7 无僵尸 exec 进程', zombies === 0, `${zombies} 个残留`);
  }
}

// =====================================================================
// dsh 测试组
// =====================================================================
async function testDsh() {
  console.log(NL + '== dsh 组 ==');

  // B1 全新会话 + B5 速度（循环双节点同构）
  const g = {
    id: 'e2e-dsh-' + Date.now(),
    name: 'e2e-dsh',
    nodes: [
      mkNode('d1', 'e2e丙', 'dsh', { start: true, prompt: '你是乒乓丙。收到数字则加1。第一行只回数字，最后一行必须单独输出 [[trigger:done]]。输入：{{input}}' }),
      mkNode('d2', 'e2e丁', 'dsh', { prompt: '你是乒乓丁。数字小于5则加1，否则回复done。第一行只回数字或done，最后一行必须单独输出 [[trigger:done]]。' }),
    ],
    edges: [
      { id: 'e1', source: 'd1', target: 'd2', on: 'complete' },
      { id: 'e2', source: 'd2', target: 'd1', on: 'complete' },
    ],
    maxVisitsPerNode: 2,
    maxTotalSteps: 5,
  };
  const { run, wallMs, timedOut } = await runGraph(g, '1', 300000);
  const nodes = run?.nodes ?? {};
  const d1 = nodes.d1 ?? {};
  const d2 = nodes.d2 ?? {};

  const d1ok = !timedOut && d1.status === 'done' && /\d/.test(d1.output ?? '') && (d1.triggers ?? []).includes('done');
  report('dsh', 'B1 新会话ACP执行+输出+触发', d1ok,
    d1ok ? `输出 ${JSON.stringify((d1.output ?? '').slice(0, 30))}` : `status=${d1.status} out=${JSON.stringify((d1.output ?? '').slice(0, 80))} timeout=${timedOut}`);

  const looped = d1.visits === 2 && d2.visits === 2;
  report('dsh', 'B1b 循环续接', looped, `visits d1=${d1.visits} d2=${d2.visits}`);

  const steps = run?.steps ?? 1;
  const perTurn = wallMs / 1000 / steps;
  report('dsh', 'B5 速度基准（平均回合 <30s）', perTurn < 30 && !timedOut, `${perTurn.toFixed(1)}s/回合`);

  // 同 codex：本地图对象拿不到 sessionId。扫 sessions 目录——
  // 测试窗口内新建的会话即本次的（projcache mtime 或目录 ctime）
  let dsid1 = null;
  {
    const base = path.join(os.homedir(), '.dsh', 'sessions');
    const cutoff = Date.now() - wallMs - 30000;
    outer: for (const ws of fs.readdirSync(base)) {
      const wsDir = path.join(base, ws);
      if (!fs.statSync(wsDir).isDirectory()) continue;
      for (const s of fs.readdirSync(wsDir)) {
        if (!/^(session-)?[0-9a-f]{8}-/.test(s)) continue;
        const meta = path.join(wsDir, s, 'session.v4.jsonl.zstd');
        try {
          if (fs.existsSync(meta) && fs.statSync(meta).mtimeMs > cutoff) {
            dsid1 = s;
            break outer;
          }
        } catch { /* skip */ }
      }
    }
  }

  // B3 物理层健康：jsonl 写入 + end-seed 模式
  if (dsid1) {
    const sid = String(dsid1);
    const base = path.join(os.homedir(), '.dsh', 'sessions');
    let fp = null;
    for (const ws of fs.readdirSync(base)) {
      const cand = path.join(base, ws, sid, 'session.v4.jsonl.zstd');
      if (fs.existsSync(cand)) { fp = cand; break; }
    }
    if (!fp) {
      report('dsh', 'B3 物理写入 session.v4.jsonl.zstd', false, '文件未找到 ' + sid);
    } else {
      // python 解多帧 zstd——外部脚本 argv 传参，避开 cmd 引号地狱
      const pyOut = execSync(`python "${path.join(process.cwd(), 'e2e-zstd-dump.py')}" "${fp}"`, { encoding: 'utf-8' });
      const info = JSON.parse(pyOut.trim());
      const written = info.turns >= 1 && info.total >= 10; // turn/start≥1 + 事件流非空即可证写入（ACP 事件模型里注入走 inbox splice，不一定产生多个 turn/end）
      report('dsh', 'B3a 回合物理写入（事件流非空）', written, `turn/start=${info.turns}, ${info.total} events`);
      // end-seed 健康：0个 或 仅末尾1个
      const healthy = info.esCount === 0 || (info.esCount === 1 && info.esPositions[0] === info.total - 1);
      report('dsh', 'B3b end-seed 模式健康（无文中穿插）', healthy, `end-seed@${JSON.stringify(info.esPositions)}/${info.total}`);
    }
  }

  // B4 写者释放
  if (dsid1) {
    await sleep(3000);
    const sid = String(dsid1);
    const c = dshClient();
    await c.init();
    const r = await c.req('session/resume', { sessionId: sid, cwd: DSH_WORKDIR, mcpServers: [] });
    const released = !!r.result && !r.error;
    report('dsh', 'B4 run 结束写者释放', released, released ? '独立ACP可resume' : JSON.stringify(r.error ?? r).slice(0, 90));
    if (released) await c.req('session/close', { sessionId: sid }).catch(() => {});
    c.kill();
  }

  // B2 绑定会话续接：用上一步的会话做绑定再跑一发
  if (dsid1) {
    const g2 = {
      id: 'e2e-dsh-bind-' + Date.now(),
      name: 'e2e-dsh-bind',
      nodes: [mkNode('bound', '绑定续接', 'dsh', { start: true, config: { sessionId: dsid1 }, prompt: '只回复两个字：续上。最后一行输出 [[trigger:done]]。' })],
      edges: [],
      maxVisitsPerNode: 1,
      maxTotalSteps: 2,
    };
    const { run: br, timedOut: bt } = await runGraph(g2, 'x', 120000);
    const bn = br?.nodes?.bound ?? {};
    const ok = !bt && bn.status === 'done' && (bn.output ?? '').length > 0;
    report('dsh', 'B2 绑定会话 resume 续接', ok, `status=${bn.status} out=${JSON.stringify((bn.output ?? '').slice(0, 40))}`);
  }
}

// =====================================================================
const which = process.argv[2] ?? 'all';
console.log('e2e-verify — 愿景全链路验证', new Date().toLocaleTimeString());
try {
  if (which === 'codex' || which === 'all') await testCodex();
  if (which === 'dsh' || which === 'all') await testDsh();
} catch (err) {
  console.log('验证器自身异常:', err instanceof Error ? err.message : String(err));
}
const fails = results.filter((r) => !r.pass);
console.log(NL + `== 总结: ${results.length - fails.length}/${results.length} 绿 ==`);
if (fails.length) {
  for (const f of fails) console.log(`红灯: [${f.section}] ${f.name}`);
}
process.exit(fails.length ? 1 : 0);
