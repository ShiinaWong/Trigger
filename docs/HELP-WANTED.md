# Trigger 编排面板 — 外援求援档案（已全部定位并解决）

> 原写于 2026-11-28，同日通过对 `devin.exe`（Rust `chisel` 3000.14.30833）、Devin Desktop ACP 连接器与 `%APPDATA%\devin\cli\logs\` 黑匣子日志的逆向与实测，**6 个问题已全部查明根因并在代码中落地解决**。

---

## 逐项真相与已落地解法

### 问题 1：Devin ACP 会话跨进程接管——为什么 `session/load` 报 `Session not found`？

**实测真相（3 个问题逐一回答）**：
1. **命名空间**：ACP 的 `sessionId` 就是人类可读代号（如 `fabulous-microwave`，与 `sessions.db` 主键完全一致），**不是进程私有句柄**，设计上完全支持跨进程 `session/load`。
2. **`cognition.ai/pickup` 是什么**：**不是**本地跨进程接管！它是 **Devin Cloud → 本地会话接力（`/handoff` 反向拉回本地）** 能力，配合 `session/new` 的 `_meta["cognition.ai/pickupFrom"] = { sessionId, pullRequests, context }` 使用（`chisel` 源码报错原文：`this agent cannot pick up a cloud session (no cognition.ai/pickup)`）。
3. **为什么之前报 `Session not found`（`-32016` / `session_not_found`）**：两个叠加根因：
   - **默认 `session/new` 不立即落盘**：不传 `_meta: { "cognition.ai/persistOnCreate": true }` 时，`session/new` 创建的会话纯在内存中，直到首轮回合写 `message_nodes` 时才写入 `sessions.db`。一旦首轮保存前子进程退出或报错（如日志里的 `bevel-cornflower`，库里实查 0 行），后续进程 `session/load` 必报 `Session not found`。
   - **存档未及时回写旧 `sessionId`**：自愈重建新会话（如 `fabulous-microwave`）后，若面板在 4s 自动保存前关闭或服务端未同步写盘，`graphs.json` 仍保留死掉的旧代号，下次启动又去 load 已不存在的旧代号。

**已落地修复**：
- `acpClient.sessionNew` 默认携带 `_meta: { "cognition.ai/persistOnCreate": true }`，创建瞬间同步写入 `sessions.db`，跨进程 `session/load` 实测 100% 秒通（`acpClient.ts`）。
- 服务端 `/api/spawn` 与 `session-reassigned` 事件触发时立即通过 `updateNodeSessionInGraphs` 同步更新 `%APPDATA%/trigger/data/graphs.json`，前端 `App.tsx` 亦即时落盘。

---

### 问题 2：单进程所有权互斥与 `session/close` 的真实语义

**实测真相**：
1. **所有权模型**：本地 `devin.exe acp` 默认以 `in-process` 模式运行，通过 `%APPDATA%/devin/cli/.session_locks/<id>.lock` 文件锁互斥（同一时刻单进程写，无 codex 式的 follower IPC 镜像连接；Devin Desktop 的“Force open”本质也是按 `cognition.ai/lockHolderPid` 杀掉持有进程后重开）。
2. **`session/close` 的隐藏大坑（核心发现！）**：
   - 普通 `session/close({ sessionId })` **即使返回 `{ ok: true }`，只要会话还挂着 MCP 连接或驻留状态，并不会立即释放跨进程锁**！另一进程紧接着 `session/load` 仍报 `-32015: Session '...' is already open in another process`（`session_locked`）。这就是此前等 45s 归还后 Desktop 仍经常打不开的真凶。
   - **正确做法**：由**持有该会话的 ACP 客户端自身**调用 `session/close` 并携带 `_meta: { "cognition.ai/force": true }`（对应 `initialize` 能力中的 `sessionCapabilities.close._meta["cognition.ai/force"]: true`）。注意 `force: true` 不能跨进程抢别人的锁，而是命令本进程立即卸载该会话的 MCP/后台句柄并当场释放 `.lock` 文件锁，`sessions.db` 历史完好无损。
3. **只读观察模式**：无需经过 ACP 抢锁，直接只读查询 `sessions.db`（`vendors/devin.ts` 已实现）即可零锁观察转录。

**已落地修复**：
- `acpClient.sessionClose` 默认携带 `_meta: { "cognition.ai/force": true }`（实测持有进程存活状态下外部进程可立即 `session/load` 成功）。
- Devin ACP 节点空闲不再进入 `trigger_await` 长轮询，节点单次访问结束（成功或失败）后 8 秒即归还会话锁，并新增 `POST /api/session/release` 按需立即归还接口。

---

### 问题 3：`session/rename` 在活跃回合期间响应永不到达（实为 `stderr` 管道死锁！）

**实测真相（黑匣子日志实锤）**：
1. **方法名错了**：标准 ACP 没有 `session/rename`，Devin 的真实重命名扩展方法是 **`_cognition.ai/session/rename`**（参数 `{ sessionId, title }`，对应能力 `cognition.ai/sessionRename: true`）。
2. **为什么空转秒报错、有活跃回合却永久挂死**：
   - `acpClient.ts` 原先以 `stdio: ['pipe', 'pipe', 'pipe']` 启动 `devin.exe acp`，**只消费了 `stdout`，从未消费 `stderr`**！
   - `devin.exe` 会把所有 `tracing` 日志同步写往文件与 `stderr`。更致命的是，`agent_client_protocol::jsonrpc::incoming_actor` 在收到未知方法 `session/rename` 时，会把 20 多层嵌套 handler 组合子做多层 Debug 字符串转义，打出**单行长达 `66,598` 字节**的指数级反斜杠 `WARN` 日志（见 `devin_20261128-001504_42328.log` 第 83 行与第 291 行）！
   - 第 1 次空转调用写入 `~76KB`，尚能塞进 Node Readable（64KB）+ Windows 内核匿名管道（64KB）合计 `128KB` 的缓冲区，因此秒回 `Method not found`；
   - 随后活跃回合产生数万字节 `INFO` 日志（累计达 `114KB`），第 2 次调用 `session/rename` 再写 `66.6KB`（合计 `180.6KB > 128KB`），直接把无人读取的 `stderr` 管道彻底塞满！Rust tokio 工作线程在回包前同步阻塞在 `Stderr::write_all` 系统调用上，连带整个进程的日志锁全部死锁，25 秒后被看门狗 `child.kill()` 处决（`code=null`）！

**已落地修复**：
- `acpClient.ts` 持续排空 `child.stderr`（实测连续写入 350KB+ 毫秒级秒回，彻底根除长跑死锁隐患）。
- `sessionRename` 改为调用 `_cognition.ai/session/rename`，并在 `spawn.ts` 中恢复节点创建时自动同步会话标题。

---

### 问题 4：agent 多步协议遵循率不稳定 & “读桥接代码探索环境 10 分钟不干活”

**实测真相**：
1. **“读桥接代码 10 分钟不干活”其实是面板工作区 Bug**：
   - `CreateSpawnDialog` 把用户选的工作目录（如 `C:\Users\...\SchoolStuff`）存在了 `node.config.cwd`，而 `node.workdir` 为空；
   - `engine.ts` 原先写的是 `node.workdir || process.cwd()`，完全漏读了 `node.config.cwd`！在便携版中 `process.cwd()` 是 `%TEMP%\3MirBa...`（便携版自身的临时解压目录，里面放着 `resources/server/mcp-stdio-bridge.mjs`）！
   - 结果 agent 被派去读 `mathagent.md` 时，出生在 `%TEMP%\3MirBa...` 里找不到目标文件，只搜到了旁边的 `mcp-stdio-bridge.mjs`，于是花了 10 分钟读桥接源码试图搞懂自己在哪！
2. **多步协议脆弱性**：要求模型依次执行 `trigger_join(code)` → 干活 → `trigger_done` → `trigger_await` 四步状态机，任何一步漏调或提前 `end_turn`，引擎就会傻等 30 分钟超时。

**已落地修复**：
- **修复工作目录解析**：`engine.ts`、`spawn.ts` 与 `App.tsx` 统一读取并同步 `node.workdir` 与 `node.config.cwd`，并对已失效的 `%TEMP%` 路径做存在性回退校验。
- **降维成单步协议（零配对码、零 `trigger_await`）**：利用问题 6 的会话级 MCP 请求头预绑定节点身份后，注入提示词直接**任务前置**，明确告知无需 `trigger_join` / `trigger_await`，干完活只需调一次 `trigger_done`。
- **ACP 回合结束守护网（`onTurnComplete` + `onChunk`）**：引擎实时监听 `session/update` 流式输出（同步刷新面板 `tail` 预览）与 `session/prompt` 回合结束事件。若回合结束 1.5s 后仍未收到 `trigger_done`：① 若正文含 `[[trigger:xxx]]` 自动提取完成；② 否则自动补发一轮简短追问催调 `trigger_done`；③ 二次仍未调则在无分支时用正文兜底完成或快速报错，彻底消灭 30 分钟死等。

---

### 问题 5：`devin.exe acp` 间歇性死亡（`code=null`）

**实测真相**：
1. **`devin.exe` 不是 Electron 应用**：经 PE 头与符号验证，`devin.exe` 是纯原生 Rust x86-64 控制台程序（`chisel`），自身不读取 `ELECTRON_RUN_AS_NODE`；扫描本机全部 233 份 `%APPDATA%\devin\cli\logs\devin_*.log`，`devin.exe` **零次 panic / 崩溃**。
2. **`code=null` 的真正来源**：在 Windows Node.js 中，进程被 `TerminateProcess` 强杀时 `exit` 事件的 `code` 即为 `null`。此前的间歇性 `code=null` 来自两处：
   - **主因**：问题 3 中未消费 `child.stderr` 管道——面板环境下 `probeConfigOptions` + `session/new` + `session/rename` + `session/prompt` 快速刷出 >128KB stderr 日志阻塞进程，随后触发 `acpClient` 的 25s 看门狗执行 `this.child?.kill()`（隔离纯 node 脚本只跑单会话 ~20KB，未触及 128KB 阈值，故 75 秒不死）。
   - **次因**：`electron/main.cjs` 原先在 `!gotLock` 时只调了异步的 `app.quit()` 未立即 `process.exit(0)`，重复启动时仍拉起内嵌后端触发 `EADDRINUSE` 异常（`server.log` 中有十余次记录）；此外清理全部 `ELECTRON_*` 与 `NODE_OPTIONS` 可防止 agent 在会话内通过工具/hook 拉起 VSCode/Windsurf 等 Electron 子进程时被污染成纯 Node 模式。

**已落地修复**：
- `acpClient.ts` 排空 `stderr` + 剥离全部 `ELECTRON_*` 与 `NODE_OPTIONS` 环境变量；
- `electron/main.cjs` 在 `!gotLock` 时立即 `process.exit(0)`。

---

### 问题 6：免配对码会话身份传递 & 面板重启后 MCP 桥重连

**实测真相**：
1. **ACP 原生支持会话级 `mcpServers` 注入身份**：`devin.exe acp` 在 `initialize` 中声明了 `mcpCapabilities: { http: true, sse: true }`，且 `session/new` 与 `session/load` 均接受 `mcpServers` 数组。传入同名 `"trigger"` 的 HTTP MCP 配置（附带自定义 Header `x-trigger-node-id: <nodeId>`）会**按会话覆盖全局 `trigger` 配置**，使该会话发出的每一次 MCP 请求天生携带 `nodeId`，完全不再需要配对码！
2. **stdio 桥天然支持面板重启重连**：`mcp-stdio-bridge.mjs` 对每条请求使用无状态 HTTP `fetch` 并自带进程级固定 `mcp-session-id`；面板重启后桥进程并未断开，此前失效仅仅是因为 `mcpServer.ts` 的 `clientNodes` 映射只存在内存里。

**已落地修复**：
- `acpClient.ts` 在 `session/new` 和 `session/load` 中自动注入带 `x-trigger-node-id` 的 Streamable-HTTP MCP 配置；
- `mcpServer.ts` 支持从 `x-trigger-node-id` 请求头自动识别并绑定节点，同时将 `mcp-session-id -> nodeId` 映射持久化到 `%APPDATA%/trigger/data/mcp-bindings.json`，启动自动恢复；
- `mcp-stdio-bridge.mjs` 增加 `TRIGGER_NODE_ID` 环境变量透传与面板重启瞬间的指数退避重试（4 次共 ~4s），实现重启零感无缝衔接。
