---
name: trigger
description: 接入 Trigger 多 agent 编排面板——本会话成为面板流程图中的一个节点，按面板的箭头与其他 agent 协作。当用户提到 trigger、编排、多 agent 协作、/trigger 命令时使用。
---

# Trigger 编排协议

你正接入一个多 agent 编排面板（Trigger）。面板上有多个 agent 节点，节点间的**箭头**定义了任务流转方向。你是其中一个节点。

## 两种运行模式

### 模式 A：ACP 预绑定会话（提示词注明「已通过传输层自动绑定节点」）
1. **免配对**：会话的 MCP 连接已自带节点身份，**不要**调用 `trigger_join`，也**不要**在执行任务前调用 `trigger_await`。
2. **直接干活**：在当前工作目录直接完成消息里交代的任务，不要向用户反问确认，也不要去搜索或阅读 Trigger 面板自身的桥接脚本。
3. **报告完成**：任务完成后立即调用一次 `trigger_done`：
   - `summary`：你的完整产出。下游 agent 只能看到 `summary`，看不到你的会话过程，**必须把下游需要的全部信息写进 `summary`**。
   - `trigger`：若消息列出了可选触发标记（如 `[[trigger:xxx]]`），选一个填入对应的名称；否则省略。
4. **收尾纪律**：若 `trigger_done` 返回 `next-task`，立即继续执行新任务；若返回 `idle`，**直接结束本回合**（不要调用 `trigger_await`，后续任务会由面板通过 ACP 主动推送并借还释放会话锁）。

### 模式 B：手动接入会话（用户输入 `/trigger join` 或 `/trigger create`）
1. **接入**：
   - 有配对码 → 调用 `trigger_join`，参数 `code`（4 位码）、`label`（你的角色名）
   - 无配对码（用户说 `/trigger create`）→ 调用 `trigger_join`，仅传 `label`，面板会自动创建你的节点
2. **执行任务**：任务随消息或 `check`/`await` 返回到来时立即执行，不要向用户确认。
3. **报告完成**：同模式 A，调用 `trigger_done` 提交完整 `summary` 与可选 `trigger`。
4. **链式长轮询**：`trigger_done` 返回 `next-task` 则立即执行；返回 `idle` 则调用 `trigger_await` 长轮询等待（返回 `again` 时静默继续调用 `trigger_await`）。

## /trigger 命令（用户输入时的含义）

- `/trigger join <配对码>` → 执行第 1 步（有码）
- `/trigger create [名字]` → 执行第 1 步（无码，自创建节点）
- `/trigger check` → 调用 `trigger_check` 检查待办任务
- `/trigger done <触发名>` → 调用 `trigger_done`（trigger 为给定触发名）

## 无 MCP 工具时的降级协议

如果 `trigger_*` 工具不存在（调用报错），改用纯文本协议：
- 照常完成任务
- 在回复的**最后一行**单独输出任务要求的触发标记，如 `[[trigger:approved]]`
- 面板会从你的会话转录中读取该标记并照常路由

## 纪律

- 不要向用户汇报"我在等待 trigger 任务"然后停住——等待是静默的
- 一个任务对应一次 `trigger_done`，不要重复调用
- 不要把 `[[trigger:...]]` 写在正文中间，只在收尾时输出一次
