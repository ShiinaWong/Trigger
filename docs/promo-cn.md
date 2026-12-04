# Trigger：我把 devin / codex / DeepSeek 的会话串成了流水线，它们现在还不知道自己被编排了

> 一个开源的多 agent 编排面板：把各厂商 AI agent 的**真实会话**拖上画布当节点，
> 你画的箭头就是它们之间真实的信息流。并行、循环、分支、跨厂商混编——
> 全程可以在各家桌面版里围观它们干活，随时手动接管。
>
> GitHub: https://github.com/Yfimar/Trigger

---

## 先说痛点

现在手头的 agent 越来越多：devin、codex、DeepSeek Harness……每个都挺强，但它们是**孤岛**：

- 想让 codex 写的东西交给 devin 审？复制粘贴。
- 想让两个 agent 互相挑刺迭代收敛？复制粘贴 × N。
- 想三条线并行最后汇总？复制粘贴 × N²，还要自己记着谁等谁。

市面上不是没有编排框架——AutoGen、CrewAI、LangGraph 一大堆。但它们编排的是 **API 调用**：
起一堆无状态的一次性 completion，拼一个叫"multi-agent"的黑盒。你在桌面版里精心养出来的那些会话
——有上下文、有记忆、有工作区状态的——它们碰都不碰。

Trigger 走了条没人走的路：**直接编排各家厂商的真实会话**。

## 它是怎么做到的（技术狠活，一句话版）

每家厂商的桌面版都不是魔法——它们背后都有一个**控制面协议**，桌面版自己就是靠这个协议驱动会话的。
我把三家的协议全逆向了，统一到同一个流程引擎后面：

| 厂商 | 控制面 | 怎么发现的 |
|---|---|---|
| devin | ACP（`devin acp`，Agent Client Protocol） | 逆向 Rust 二进制 + 黑匣子日志 |
| codex | app-server（`codex app-server`） | 桌面版安装目录里翻出来的 stdio JSON-RPC |
| dsh（DeepSeek Harness） | ACP（`dsh --profile acp`） | 官方插件市场里躺着 `dsh-acp-app`，写明"automation-only" |

因为说的是和桌面版**同一种语言**，所以：

- **Trigger 创建的会话，下一秒就出现在 codex 桌面版的会话列表里**，身份完全正规
- **你在桌面版里亲手养的会话，拖进画布就能被编排**——上下文、记忆全部继承
- 面板"借用"会话跑流程，跑完**归还**——你在桌面版里随时可以打开接着聊
- agent 的推理过程、工具调用，实时流进面板的节点里，**也能同时在桌面版里围观**

不是截图识别，不是剪贴板 hack，不是平行宇宙的会话副本。同一个会话，两个窗口。

## 能干什么：三个真实场景

### 场景一：论文双审循环——让 agent 互相折磨直到收敛

```
写作者 A ──complete──► 审稿人 B（严苛·专挑逻辑漏洞）──┐
   ▲                                                 │
   │              ┌──complete── 审稿人 C（温和·建设性）◄─┤
   │              ▼                                  │
   │          总编辑 D（裁决）◄───────────────────────┘ (join: 等B、C都到齐)
   │                 │
   └── trigger:needs-revision ──┐
                                │
   排版归档 E ◄── trigger:published ┘
```

A 写完 → B、C 并行审 → D 裁决：有料就打回（needs-revision）重写，过了就放行（published）。
关键在循环：**不用你写终止条件**——处于循环里的节点会被自动教会 `[[trigger:break]]` 词汇，
agent 判断"已经收敛、再磨不出新东西了"就自己 break 跳出循环。

### 场景二：全栈团队流水线——跨厂商混编

规划师（codex）出方案 → 扇出三线并行：前端（devin）、后端（dsh）、文案（codex）→
join 节点等三家全部到齐 → 集成审查。

**三家厂商的 agent 在同一张图里协作**，互相不知道对方是不同物种。
每个节点都是真实会话：你可以打开 devin 桌面版看前端小哥写组件，
同时切到 codex 桌面版看文案润色——它们以为自己在单打独斗。

### 场景三：经济分析多轮评审（作者自用实况）

调查节点（codex）→ 审阅节点（codex）→ 输出节点（dsh），循环打磨。
跑到第 6 轮，审阅 agent 在输出里写"建议流程在此终止，不再重复审阅"——
然后真的就自己 break 了。**语义收敛，不是撞上限硬停**。

## 细节里的魔鬼

- **右键箭头直接删**——编排工具该有的样子
- **循环保温**：循环第二轮起复用同一条协议连接，codex 一回合 2 秒、dsh 一回合 1.2 秒
- **思考过程可视化**：deepseek max 档思考几分钟？推理流实时滚进节点尾巴，不装死
- **写者锁物理尊重**：桌面版开着标签的会话会快速失败+明确提示，而不是装死或抢锁
- **无人值守**：agent 执行命令需要的批准自动应答——编排本来就没人盯着点
- **按节点推理档位**：编排循环配 medium 档提速，单个重任务节点可以单独拉满

## 快速开始

```
1. Releases 下载 trigger-portable.exe（便携版双击即用，或 Setup 安装版）
2. 前提：本机至少装好一家 vendor CLI（devin / codex / dsh）并登录
   ——codex 用 deepseek 等自定义 provider 也行，不需要 OpenAI 账号
3. 侧栏拖会话上画布 → 画箭头 → 点运行
```

想验证自己的环境通了没：

```bash
git clone https://github.com/Yfimar/Trigger
node e2e-verify.mjs   # 健康环境 15/15 全绿
```

## 现状与 roadmap

- ✅ devin / codex / dsh 三家控制面全通，e2e 15/15
- ✅ Windows 桌面版（Electron 便携+安装包）
- 🚧 antigravity：目前只能在会话内 `/trigger join` 手动接入，控制面逆向进行中
- 🔮 想做：macOS/Linux 打包、Gemini/ChatGPT 网页版桥接、更多厂商

逆向笔记全在仓库的 `AGENTS.md` 里——三周考古的全部结论：写者锁的物理本质、
为什么 codex 的写者必须连接死亡才释放、dsh 会话文件的 end-seed 健康约束……
搞 agent 工具链的应该能挖出不少东西。

---

**License: MIT**  ·  Star 一个就当给 agent 们随份子了 🌟

[截图占位：流程图全景] [截图占位：桌面版里实时围观] [截图占位：循环 break 事件日志]
