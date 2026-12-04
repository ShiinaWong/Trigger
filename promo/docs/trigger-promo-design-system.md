# Trigger 宣传片 · 设计系统与制作规格（v2）

> **v2 · 2026-12-04｜同步 antigravity 控制面接入（v0.2.0 / v0.2.1），厂商由三家升级为四家**
> - §2.1 新增 `ANTIGRAVITY` 厂商色标（黛紫 `#9A85A4`）与 `trust` 信任边界色（青瓷 `#5E8B74`）
> - §4.2 新增 `SFX-18` 插件卡扣声（S4-2 正门槽卡入）
> - §5.1 / §5.3 / §5.9 同步 `TriggerPromoVertical`（竖屏）、`TriggerCover`（16:10 封面母版）与自动化导出脚本（SRT / DAW Marker / QA 联系表）
> - §6.1 / §6.2 / §6.3 更新四厂商脱敏会话、`GRAPH_FULLSTACK`（规划师 `ANTIGRAVITY`）、幽灵窗口文本
> - §7 / §8 发布物料与风险清单全面同步四厂商（devin / codex / DeepSeek / Antigravity）

> 配套主脚本：[trigger-promo-script.md](file:///C:/Users/lmy91/.gemini/antigravity/brain/59ed36cc-34ff-4b85-ae1f-20b90a441408/trigger-promo-script.md)（项目内副本：[promo/docs/trigger-promo-script.md](file:///E:/Devin/temp/trigger/promo/docs/trigger-promo-script.md)）
> 本文件涵盖：脱敏、视觉、动效、声音、Remotion 工程、Mock 数据、发布物料和风险清单。

---

## 1. 脱敏

### 1.1 参考图（已脱敏版）

原脱敏参考图位于 `C:/Users/lmy91/.gemini/antigravity/brain/f2a2f1da-db82-4ff2-a85b-fe09549aed7f/reference_desensitized.png`，重绘脚本为 `desensitize.py`。原图没有改动，也没有复制到别处。

### 1.2 替换表

| 位置 | 原内容类型 | 风险 | 替换为 |
|---|---|---|---|
| DEVIN 分组 5 条会话标题 | 私人任务（隐私排查、游戏、B 站卡顿、示波器作业……） | 暴露个人生活、兴趣和工作内容 | 重构支付模块的重试逻辑 / 为 CLI 工具补齐单元测试 / 调研向量数据库选型对比 / 修复移动端导航栏布局错位 / 整理 Q3 用户反馈并归类 |
| CODEX 分组会话 ID | 真实会话 ID 前缀 | 可关联到账号和本地文件 | `7f3e91c0` `7f3e8a42` `7f3e6d15` `7f3e5b03` `7f3e4c9e`（虚构） |
| ANTIGRAVITY 分组会话标题 | 真实项目会话标题 | 暴露本地项目与私人工作 | 多端架构方案拆解与评审 / 自动生成发布说明与变更日志 / 梳理设计系统 Token 规范（虚构，计数 6） |
| DEEPSEEK 分组标题和工作区名 | 测试任务名 · 本地目录名 `temp` | 暴露本地目录结构 | 接口文档自动生成 · demo 等 5 条，工作区统一叫 `demo` |
| 各分组计数（125 / 12 / 37 / 56） | 使用量 | 暴露个人使用习惯 | 48 / 9 / 6 / 14 |
| 节点「调查中国经济形式」 | 个人研究主题，且属于宏观经济话题 | 平台审核敏感，原文还有错别字 | 「市场调研」（静态图）/「行业调研」（视频 S8） |

### 1.3 以后录屏或截图也按这套规则

1. **单独建一个演示环境**：用新的 Windows 用户或干净的 profile，所有会话都用 §6.1 的虚构标题，工作目录统一放在 `D:\demo\…`。
2. 右侧 Inspector 的**工作目录字段**会显示本地绝对路径，必须改成 `D:\demo\paper-loop` 这类路径。
3. 「创建会话」弹窗里有 **API Key 输入行**：录制时不要展开，后期也要整块遮掉，不要只打马赛克，要用纯色块覆盖。
4. 节点推理流里可能带出真实文件路径或用户名，视频里一律使用 §6.3 的预制文本，不要用真实输出。
5. 时间戳统一用虚构时间（§6.4 从 14:02 开始），不要暴露真实作息。
6. 截图里出现过的所有字段都要过一遍：标题、ID、计数、路径、主题、时间。

---

## 2. 视觉系统

> 设计原则是**片子就是 UI 本身的延伸**。亮场的所有颜色、字体、圆角、阴影都直接取自 `web/src/styles.css`（水墨秋意 · Autumn Ink）。暗场是从同一套墨色推导出来的「墨夜」。
> 注意：`index.css` 和 `hud-layer.css`（玉绿、朱砂「触」）是废弃方案，没有被 import，**不要参考**。

### 2.1 色板

**亮场 · 水墨秋意**（与 `styles.css :root` 1:1 对应）

| Token | 色值 | 用途 |
|---|---|---|
| `mist` | `#F3EEE4` | 画布底 |
| `ivory` | `#FAF7F1` | 浮岛、闪白 |
| `card` | `#FCF9F3` | 节点卡 |
| `parchment` | `#EAE3D5` | 计数胶囊、输入框 |
| `inset` | `#F5F0E6` | hover 底、日志底 |
| `ink` | `#1C1917` | 标题、主按钮 |
| `stone` | `#575049` | 正文 |
| `ash` | `#8F867C` | 辅助文字、时间戳 |
| `maple` | `#C45C1C` | **强调**：关键词、删除线、印章框、选中 |
| `amber` | `#E08E2C` | **运行中**：光带、彗星、光晕 |
| `celadon` | `#5E8B74` | 完成、官方正门 / 信任边界（`trust`） |
| `ochre` | `#B88635` | 排队、START 角标字 |
| `hairline` | `rgba(34,29,24,0.11)` | 发丝边 |

**暗场 · 墨夜**（视频专用，从 ink 推导）

| Token | 色值 | 用途 |
|---|---|---|
| `night` | `#0E0C0B` | 背景 |
| `night-panel` | `rgba(28,25,23,0.72)` ＋ `blur(16px)` | 深色玻璃窗口 |
| `night-line` | `rgba(250,247,241,0.08)` | 窗口边框、网格 |
| `night-text` | `#FAF7F1` | 大字 |
| `night-dim` | `#8F867C` | 小字 |
| `scribble` | `rgba(250,247,241,0.12)` | 复制粘贴的脏拖尾 |

**厂商色标**（视频专用，全部落在秋墨色板内；只用 2px 竖线或下划线，**不用于大面积填充**）

| 厂商 | 色值 | 说明 |
|---|---|---|
| DEVIN | `#7EA892` | celadon-soft（青瓷） |
| CODEX | `#CFC6B8` | 骨白 |
| DSH | `#8193A6` | 石青，由 slate `#4A5560` 提亮 |
| ANTIGRAVITY 🆕 | `#9A85A4` | 黛紫（muted wisteria），与青瓷/石青/骨白/琥珀清晰区分，暗亮场皆稳 |
| Trigger（自己） | `#E08E2C → #C45C1C` | 琥珀到枫红的渐变，只有 Trigger 用 |

**语义功能色（S4 正门通道）**

| Token | 色值 | 说明 |
|---|---|---|
| `trust` 🆕 | `#5E8B74` | 信任边界虚线框、`trigger-bridge` 实线槽、正门双线框（与 celadon 同源，传达「官方/合规/稳」） |

**节点状态色**（与 `AgentNodeView.tsx` 的 `STATUS_COLOR` 一致）：idle `#D8CFC0` · queued `#B88635` · running `#E08E2C` · done `#5E8B74` · failed `#C45C1C`

### 2.2 字体（全部 OFL，可免费商用）

| 角色 | 字体 | 字重 |
|---|---|---|
| 大标题、Logo、节点标题 | Noto Serif SC | 600 / 700 / 900 |
| 正文、副标题 | Noto Sans SC（拉丁字母用 Inter） | 400 / 500 / 700 |
| 标签、代码、计数、时间码 | JetBrains Mono | 500 / 600 |

### 2.3 字幕样式（1920×1080 基准）

| 样式 | 字体 | 字号 / 字距 / 行高 | 亮场色 | 暗场色 | 用法 |
|---|---|---|---|---|---|
| `H0` | Serif 900 | 128px / 0.04em / 1.15 | ink | night-text | 一屏一句的金句 |
| `H1` | Serif 700 | 76px / 0.04em / 1.25 | ink | night-text | 主文案 |
| `H2` | Sans 500 | 32px / 0.02em / 1.5 | stone | night-dim | 补充说明 |
| `KICKER` | Mono 500 大写 | 18px / 0.18em | maple | amber | 「01 // 痛点」这类段落角标 |
| `CODE` | Mono 600 | 96px / 0 | maple ＋ 发光 | amber ＋ 发光 | `[[trigger:break]]` |

- `KICKER` 的格式统一为「`编号 // 名称`」，与 UI 里的 `INPUT //` 同一套语言，竖分隔线 1px、高 12px。
- 强调词只用 maple 一种颜色（S4-2「正门」例外，使用 `trust` 青瓷色呼应官方边界），**一句里最多一个强调词**。
- 中文大字不要用斜体，也不要描边，只靠字重和颜色拉开层级。

### 2.4 网格与安全区

- 12 栏网格，左右边距 160px，栏间距 24px。
- 文字安全区：上下各 80px，左右各 160px。B 站进度条和弹幕会压住底部，所以**底部 120px 内（y > 960）不放任何关键信息**。
- 竖屏安全区见主脚本「V」段（x 80–940、y 240–1540）。

### 2.5 常驻 HUD（贯穿全片，透明度 40%，制造「工程感」）

| 位置 | 内容 | 样式 |
|---|---|---|
| 左上 (40, 36) | `TRIGGER // 多 AGENT 编排面板` | Mono 12px，0.14em |
| 右上 | `T+00:32.40`，实时时间码 | Mono 12px，等宽数字 |
| 左下 | `03 / 10`，当前段落 | Mono 12px |
| 右下 | `github.com/Yfimar/Trigger` | Mono 12px |
| 四角 | 6px 的 L 形角标，1px 线 | 墨色或象牙色 |

- 暗场用象牙色，亮场用墨色。S3 揭幕期间（f1930–1995）HUD 颜色平滑插值切换，避免硬跳。
- S8 静音那一段 HUD 也要淡到 15%，不要分散注意力。

### 2.6 质感层

- **纸纹**：沿用 UI 的 `feTurbulence baseFrequency=0.78 numOctaves=4`，透明度 3.5%。视频里每 2 帧换一次 seed，产生「活」的颗粒感。
- **暗角**：仅暗场使用，径向渐变，边缘压暗 35%。
- **光晕**：亮场沿用 UI 画布背景的两团光，右上琥珀、左下青瓷。镜头移动时光晕做 0.3 倍视差。

---

## 3. 动效系统

### 3.1 缓动曲线

| 名称 | 定义 | 用途 |
|---|---|---|
| `EASE_OUT` | `cubic-bezier(0.22, 1, 0.36, 1)` | **默认**，与 UI `--ease` 一致，用于进场和画线 |
| `EASE_INOUT` | `cubic-bezier(0.65, 0, 0.35, 1)` | 摄像机移动、推移转场 |
| `EASE_IN` | `cubic-bezier(0.55, 0, 1, 0.45)` | 退场（少用） |
| `LINEAR` | — | **只用于**冷开慢推、彗星匀速段、文本滚动 |

### 3.2 弹簧（Remotion `spring()` 的 config）

| 名称 | damping | stiffness | mass | 感觉 | 用途 |
|---|---|---|---|---|---|
| `SPRING_UI` | 18 | 180 | 0.8 | 干脆 | 窗口、面板、卡片翻转 |
| `SPRING_SOFT` | 26 | 90 | 1 | 柔和 | 落定、堆栈升起、钥匙弹回 |
| `SPRING_POP` | 11 | 220 | 0.6 | 有过冲 | 节点弹出、印章、键帽、上标、插件卡入 |

### 3.3 文字动画

| 名称 | 规格 |
|---|---|
| `InkBleed`（墨晕显字，默认） | 逐字：`opacity 0→1`、`blur 12px→0`、`translateY 18px→0`，每字 16 帧 `EASE_OUT`，字间错开 2 帧。标点不单独动画，跟着前一个字走 |
| `Typewriter` | 等宽字逐字出现，1 字 / 2 帧（郑重时 3 帧）。光标是 2px 宽的琥珀竖条，30 帧一个闪烁周期 |
| `SlashWipe` | 用 `clip-path inset` 从左往右擦出或擦除，14 帧 `EASE_OUT` |
| `TrackIn` | 字距从 0.3–0.4em 收到目标值，配合 `blur 10→0`，30–60 帧。只给 Logo 和段落标题用 |
| 退场 | `opacity → 0`、`blur → 8px`，10 帧。或者在拍上硬切 |

### 3.4 摄像机规则

- 所有内容放在一个 `<World>` 容器里，摄像机就是对这个容器做 `translate` 和 `scale`，需要 3D 时加 `rotateX/Y`，统一用 `perspective: 1600px`。
- 摄像机移动一律用 `EASE_INOUT`，每次 60–90 帧。只有冷开的慢推可以用线性。
- **呼吸**：镜头静止的时候也叠一层 ±0.4% 的缓慢缩放，周期 240 帧，画面就不会「死」。
- 摄像机移动时，宣纸光晕层做 0.3 倍视差，点阵层做 1 倍。

### 3.5 转场

| 类型 | 用在哪 | 规格 |
|---|---|---|
| 硬切 | 大部分段落内部 | 必须落在拍上 |
| 墨晕揭幕 | 仅 S3 一次 | 见 §5.6 |
| 推移 | S7 入场、S9 快切 | 12–40 帧 `EASE_INOUT` ＋ motion blur |
| 冻结 ＋ 碎裂 | 仅 S1-4 | 去饱和后多边形碎片炸开 |
| 闪白 | DROP、S9 | 象牙色，透明度 ≤30%，≤2 帧 |

### 3.6 「无形的手」：不显示鼠标时，拖拽和点击怎么表现

| 操作 | 表现 |
|---|---|
| hover | 按 UI 真实的 hover 态变化：卡片 inset 底色加左侧 2px 枫红线，按钮变 maple 色 |
| 拎起 | `scale 1.04`，阴影加深，旋转 −1.5° |
| 拖动 | 沿贝塞尔路径飞行，`EASE_INOUT`，开 motion blur，**不画轨迹线** |
| 放下 | `SPRING_SOFT` 落定，y 方向 −4→0 |
| 点击 | 按钮 `scale 0.985` 再回弹，伴随 1 帧亮度 +5% |
| 打字 | 输入框聚焦时边框变 `rgba(196,92,28,0.55)`（与 UI `:focus-within` 一致），文字逐字出现 |

### 3.7 3D 键帽（S1）

- 尺寸 120×120（`Ctrl` 键 180×120），圆角 14px，顶面 `#2A2522`，侧面深 10px、颜色 `#151210`。
- 字符：JetBrains Mono 600，36px，象牙色。
- 按下：`translateY 6px`，侧面深 10→4px，同时阴影收缩，4 帧。回弹用 `SPRING_POP`。

### 3.8 运动模糊

- 高速片段（S1 幽灵块、S5 拖拽、S7 推移、S9 转场、S10 光带回收）可用残影拖尾或 `@remotion/motion-blur` 的 `<CameraMotionBlur samples={8} shutterAngle={180}>`；不要全片包裹以免渲染耗时翻倍。

---

## 4. 声音设计

### 4.1 音乐需求说明（找曲或委托作曲时直接发这一段）

> **120 BPM，4/4，D 小调，DROP 后转 F 大调。** 风格是电影感极简电子，带东方的有机质感：底鼓加次低频，干净的电子律动上叠**古筝或琵琶拨弦**和弦乐长音，呼应 UI 的「水墨秋意」。
> 结构（小节号从 1 开始，1 小节 = 2 秒）：
>
> | 小节 | 内容 |
> |---|---|
> | 1–4 | 暗氛围垫音 ＋ 次低频，第 4 小节进底鼓 |
> | 5–10 | 逐步加密：闷军鼓 → 踩镲 → 16 分音符 ＋ 上升音 |
> | 11 | **骤停** |
> | 12–16 | 半速极简律动，15–16 小节上升音 ＋ 反向镲 |
> | **17** | **DROP**：全编制，古筝主题第一次出现 |
> | 17–32 | 主段 |
> | 33–47 | 第二次抬升：加弦乐，42–47 小节最满 |
> | 49 | 低通扫频 |
> | **50–51** | **完全静音** |
> | 52–55 | 回归，最密的打击乐 |
> | 56–60 | 收束，终止和弦落在 59 小节第 3 拍，混响尾音拖到第 60 小节结束 |

- **找不到完全吻合的曲子怎么办**：整条时间线都按「小节」定义（§5.2）。选一首 120 BPM 左右、DROP 清晰的曲子，把 `BPM` 和各段起始小节改成曲子的实际值，全片自动重新对齐。
- **找曲关键词**（Artlist / Epidemic Sound / Musicbed）：`cinematic minimal tech 120bpm`、`oriental electronic`、`guzheng electronic`、`product launch build drop`。
- **授权**：B 站和 YouTube 都有版权识别，**必须用有商用或平台授权的曲子**。AI 生成的音乐要确认服务条款允许商用。

### 4.2 音效清单

| 编号 | 名称 | 描述 | 首次出现 |
|---|---|---|---|
| SFX-01 | 次低频底鸣 | 40Hz 正弦加轻微失真，渐入 | S0 |
| SFX-02 | 玻璃显形 | 高频闪烁加短混响，四个音高构成上行琶音 | S0 |
| SFX-03a/b | 拉线 / 碎裂 | 电流嗡鸣接嘶嘶粒子声（三次渐快） | S0 |
| SFX-04 | 机械键帽 | 茶轴或青轴，C 和 V 两种音色 | S1 |
| SFX-05 | 呼啸 | 长短两版，可以做声像扫动 | S1 起 |
| SFX-06 | 宣纸展开 | 纸张沙沙声，约 1 秒 | S3 |
| SFX-07 | 冲击 | 低频 boom，分轻、中、重三档 | S3 起 |
| SFX-08 | UI 滴答 | 极短，可以变调（含钥匙轻弹回音） | 全片 |
| SFX-09 | 啵 | 弹出、气泡 | 全片 |
| SFX-10 | 打字 | 软轴、轻，需要可循环的版本 | S5 起 |
| SFX-11 | 数据哔 | 彗星光点、数据流 | S4 起 |
| SFX-12 | 断裂 / 划纸 | 拨断一根弦的清脆声，也用于删除线 | S1-4、S6、S8 |
| SFX-13 | 盖章 | 金属加木质的下压声 | S4、S9 |
| SFX-14 | 木鱼 | 温暖短促，「完成」的标志音 | S3 起 |
| SFX-15 | 磁带骤停 | 降速停止 | S1-4 |
| SFX-16 | 上升音 | 白噪声加音高上扬 | S1、S2 |
| SFX-17 | 反向镲 | — | S2 |
| SFX-18 🆕 | 插件卡扣 | 轻脆机械卡扣接柔和铃音，表现 sidecar 正门卡入，与盖章的「硬」形成对比 | S4-2 |

来源：Freesound（CC0）、Epidemic SFX，也可以自己录。键帽、纸张和木鱼都很容易实录，而且实录的质感更好。

### 4.3 混音与响度

- 成片整体响度 **−14 LUFS**（YouTube 和 B 站通用），真峰值 ≤ **−1 dBTP**。
- 冲击点的音效比音乐高 2–3dB；打字类音效压在音乐下 6dB 左右（S8 除外）。
- **建议在 DAW 里混成一条 WAV**（放 `public/mix.wav`），再通过 `<Audio>` 放进 Remotion。不要在 Remotion 里叠几十个音效轨。
- 通过 `npm run export:meta` 可一键导出 `out/daw-markers.csv`（含帧号、秒数、时间码、SFX 编号与说明）以及中英双语字幕 `out/subtitles-zh.srt` / `out/subtitles-en.srt`。

---

## 5. Remotion 工程规格

### 5.1 目录结构

```
promo/
  docs/
    trigger-promo-script.md          # v2 分镜脚本
    trigger-promo-design-system.md   # v2 设计系统与规格
  scripts/
    export-meta.mjs                  # 导出中英 SRT 字幕 + DAW Marker CSV
    render-qa.mjs                    # 批量渲染关键帧 + ffmpeg 拼装 QA 联系表
  src/
    Root.tsx                         # 注册 TriggerPromo(1920x1080) + TriggerPromoVertical(1080x1920) + TriggerCover(1920x1200)
    tokens.ts                        # 颜色/字体/缓动/弹簧（§2、§3，含 antigravity 与 trust）
    timeline.ts                      # BPM 驱动的段落表（§5.2）
    data.ts                          # 四厂商脱敏会话、三张图、流式文本、事件日志（§6）
    metadata.ts                      # 中英双语字幕表 + DAW 声音标记表（单一数据源）
    fonts.ts                         # 本地 woff2 字体预加载
    scenes/
      S0.tsx … S10.tsx               # 主片 11 段落
      VPromo.tsx                     # 竖屏短版 V0–V5（1080×1920, 40s）
      Cover.tsx                      # 16:10 封面母版（1920×1200）
    components/
      World.tsx  Hud.tsx  Grain.tsx  CanvasBg.tsx
      Ribbon.tsx  AgentNode.tsx  ui.tsx  text.tsx
  public/
    fonts/                           # 本地 Noto Serif/Sans SC + JetBrains Mono woff2
    mix.wav                          # （可选）DAW 混音轨
```

### 5.2 BPM 驱动的时间线

```ts
// timeline.ts
export const FPS = 60;
export const BPM = 120;
export const BEAT = (60 / BPM) * FPS;      // 30 帧
export const BAR = BEAT * 4;                // 120 帧
export const bar = (n: number) => Math.round((n - 1) * BAR);   // 第 n 小节起始帧（1 起）
export const beat = (b: number) => Math.round(b * BEAT);

export const SECTIONS = {
  S0:  { from: bar(1),  bars: 4 },
  S1:  { from: bar(5),  bars: 7 },
  S2:  { from: bar(12), bars: 5 },
  S3:  { from: bar(17), bars: 4 },   // DROP
  S4:  { from: bar(21), bars: 7 },
  S5:  { from: bar(28), bars: 5 },
  S6:  { from: bar(33), bars: 9 },
  S7:  { from: bar(42), bars: 6 },
  S8:  { from: bar(48), bars: 4 },   // 静音高光
  S9:  { from: bar(52), bars: 4 },
  S10: { from: bar(56), bars: 5 },
} as const;
export const TOTAL = bar(61);            // 7200
export const VERTICAL_TOTAL = bar(21);   // 2400 (40s)
```

### 5.3 Tokens

```ts
// tokens.ts
import { Easing } from 'remotion';
export const C = {
  mist: '#F3EEE4', ivory: '#FAF7F1', card: '#FCF9F3', parchment: '#EAE3D5', inset: '#F5F0E6',
  ink: '#1C1917', stone: '#575049', ash: '#8F867C',
  maple: '#C45C1C', amber: '#E08E2C', celadon: '#5E8B74', ochre: '#B88635',
  trust: '#5E8B74',
  hairline: 'rgba(34,29,24,0.11)', hairlineStrong: 'rgba(28,25,23,0.16)', nodeLine: 'rgba(28,25,23,0.14)',
  night: '#0E0C0B', nightPanel: 'rgba(28,25,23,0.72)', nightLine: 'rgba(250,247,241,0.08)',
  nightText: '#FAF7F1', nightDim: '#8F867C', scribble: 'rgba(250,247,241,0.12)',
  vendor: {
    devin: '#7EA892',
    codex: '#CFC6B8',
    dsh: '#8193A6',
    antigravity: '#9A85A4',
    trigger: '#E08E2C',
  },
  status: { idle: '#D8CFC0', queued: '#B88635', running: '#E08E2C', done: '#5E8B74', failed: '#C45C1C' },
};
export const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
export const EASE_INOUT = Easing.bezier(0.65, 0, 0.35, 1);
export const EASE_IN = Easing.bezier(0.55, 0, 1, 0.45);
export const SPRING_UI = { damping: 18, stiffness: 180, mass: 0.8 };
export const SPRING_SOFT = { damping: 26, stiffness: 90, mass: 1 };
export const SPRING_POP = { damping: 11, stiffness: 220, mass: 0.6 };
```

### 5.4 棱镜光带：可逐帧绘制版

几何直接来自 `TaperedEdge.tsx`，支持 `progress`（画到哪里）、头部尖端收窄、`gap`（中点断裂回缩）、`color`（`amber` / `grey` / `maple` / `celadon`）和 `trigger` 流动虚线。渐变 id 必须使用 React `useId()`（禁止 `Math.random()`）。

### 5.5 彗星光点

- 位置：`bez(p0, p1, p2, p3, t)`，内核 4px 象牙白，叠琥珀双层 drop-shadow，6 帧衰减拖尾。

### 5.6 墨晕揭幕（S3）

- 以破夜光带 7 个采样点为圆心，在 SVG `<mask>` 里绘制经 `feTurbulence(0.012)` + `feDisplacementMap(60)` + `feGaussianBlur(6)` 扰动的扩张圆；配合外圈 20px 墨色羽化边。

### 5.7 运行态（替代 CSS 动画）

- 光晕随拍呼吸（±15%）；底部熔光扫过 `ambersweep` 周期可配（默认 75 帧；S9-⑥ `max` 档位更慢、更强）。

### 5.8 坑位清单（重要）

1. **禁止 CSS `animation` / `transition`**，全部由 `useCurrentFrame()` 驱动。
2. **`EventLog` 不要同时缩放 `fontSize * scale` 和 CSS `transform: scale(scale)`**，否则产生平方级过度放大；应按目标宽高校准单层排版并实现超长自动滚动。
3. **中文字体加载**：本地 `public/fonts/*.woff2` 配合 `FontFace` + `delayRender` / `continueRender`，零网络依赖、零首帧闪烁。
4. **`backdrop-filter: blur()`** 同屏浮岛 ≤4 个，减少无头 Chrome 合成开销。
5. **严禁渲染路径用 `Math.random()`**，一律使用 Remotion `random(seed)`。
6. **印章 / 双线框必须跟关键词 inline 绑定**，禁止用硬编码绝对坐标去对准居中文本。

### 5.9 渲染与导出

```bash
# 导出中英字幕 + DAW 音效标记表
npm run export:meta
# 快速视觉 QA（关键帧 + 联系表）
npm run qa
# 专栏配图 + 封面母版
npm run render:stills
# 预览版（540p 快速审节奏）
npm run render:preview
# 主片 4K（1080p × 2）
npm run render:4k
# 竖屏短版（1080×1920, 40s）
npm run render:vertical
```

- B 站上传 **4K 60fps**；YouTube 上传时附 `out/subtitles-en.srt` 与 `out/subtitles-zh.srt`。

---

## 6. Mock 数据（全部虚构，可直接作为 `src/data.ts` 使用）

### 6.1 侧栏会话 🆕

```ts
export const SESSIONS = {
  devin: { count: 48, items: [
    ['重构支付模块的重试逻辑', '2小时前'], ['为 CLI 工具补齐单元测试', '3小时前'],
    ['调研向量数据库选型对比', '9小时前'], ['修复移动端导航栏布局错位', '1天前'], ['整理 Q3 用户反馈并归类', '1天前'] ] },
  codex: { count: 9, items: [
    ['codex 7f3e91c0', '4小时前'], ['codex 7f3e8a42', '6小时前'], ['codex 7f3e6d15', '6小时前'],
    ['codex 7f3e5b03', '8小时前'], ['codex 7f3e4c9e', '9小时前'] ] },
  antigravity: { count: 6, collapsed: false, items: [
    ['多端架构方案拆解与评审', '1小时前'], ['自动生成发布说明与变更日志', '5小时前'],
    ['梳理设计系统 Token 规范', '1天前'] ] },
  dsh: { label: 'DEEPSEEK (DSH)', count: 14, items: [
    ['接口文档自动生成 · demo', '11小时前'], ['日志聚合脚本优化 · demo', '11小时前'],
    ['数据清洗流水线 · demo', '12小时前'], ['落地页文案迭代 · demo', '12小时前'], ['周报摘要生成 · demo', '13小时前'] ] },
};
```

### 6.2 三张图（世界坐标；节点 200×64，左右端口在垂直中点） 🆕

```ts
export const GRAPH_PAPER = {   // S6 论文双审循环
  nodes: [
    { id: 'A', label: '写作者',       vendor: 'codex', x: 300,  y: 470, start: true },
    { id: 'B', label: '审稿人·严苛', vendor: 'devin', x: 720,  y: 300 },
    { id: 'C', label: '审稿人·温和', vendor: 'dsh',   x: 720,  y: 640 },
    { id: 'D', label: '总编辑',       vendor: 'codex', x: 1140, y: 470, join: 'all' },
    { id: 'E', label: '排版归档',     vendor: 'dsh',   x: 1560, y: 470 },
  ],
  edges: [
    { s: 'A', t: 'B', on: 'complete' }, { s: 'A', t: 'C', on: 'complete' },
    { s: 'B', t: 'D', on: 'complete' }, { s: 'C', t: 'D', on: 'complete' },
    { s: 'D', t: 'E', on: 'trigger:published' },
    { s: 'D', t: 'A', on: 'trigger:needs-revision', loopArc: true },
  ],
};
export const GRAPH_FULLSTACK = {   // S7 四厂商跨厂商混编
  nodes: [
    { id: 'P', label: '规划师',   vendor: 'antigravity', x: 250,  y: 500, start: true },
    { id: 'F', label: '前端',     vendor: 'devin',       x: 780,  y: 280 },
    { id: 'B', label: '后端',     vendor: 'dsh',         x: 780,  y: 500 },
    { id: 'W', label: '文案',     vendor: 'codex',       x: 780,  y: 720 },
    { id: 'R', label: '集成审查', vendor: 'codex',       x: 1320, y: 500, join: 'all' },
  ],
  edges: [['P','F'],['P','B'],['P','W'],['F','R'],['B','R'],['W','R']].map(([s, t]) => ({ s, t, on: 'complete' })),
};
export const GRAPH_RESEARCH = {   // S8 实况（与参考截图同构，主题已脱敏）
  nodes: [
    { id: 'R', label: '行业调研', vendor: 'codex', x: 140, y: 380, start: true },
    { id: 'V', label: '审阅',     vendor: 'codex', x: 460, y: 600 },
    { id: 'O', label: '输出',     vendor: 'dsh',   x: 800, y: 400 },
  ],
  edges: [
    { s: 'R', t: 'V', on: 'complete' },
    { s: 'V', t: 'R', on: 'trigger:revise', loopArc: true },
    { s: 'V', t: 'O', on: 'complete' },
  ],
};
```

### 6.3 流式文本 🆕

```ts
export const STREAM_PAYMENT =   // S5-2 两窗同步
  '先读一下 src/payment/retry.ts……现在是固定 3 次、间隔 500ms 的重试，没有区分幂等与非幂等请求。\n' +
  '计划：① 指数退避 + 抖动；② 只对幂等请求自动重试；③ 抽出可注入的 RetryPolicy。\n开始修改。';
export const STREAM_EDITOR =    // S6-3 总编辑
  '两位审稿人本轮意见已无实质新增，论证链完整，判定已收敛。\n[[trigger:break]]';
export const STREAM_REVIEW_R6 = '建议流程在此终止，不再重复审阅。';   // S8-2
export const GHOST = {           // S7-2 幽灵窗口
  antigravity: ['// 架构拆解 · 3 条并行轨道', '1. 前端 PricingCard 组件 (devin)', '2. 后端 orders 表与重试接口 (dsh)', '3. 落地页核心文案润色 (codex)'],
  devin: ['export function PricingCard({ plan }: Props) {', '  return (', '    <Card tone="warm">', '      <Price value={plan.price} />'],
  dsh:   ['CREATE TABLE orders (', '  id BIGINT PRIMARY KEY,', '  status TEXT NOT NULL,', '  retry_count INT DEFAULT 0', ');'],
  codex: ['~~让你的 agent 们一起工作~~', '把真实会话，串成一条流水线。', '~~支持多种厂商~~', '四家厂商，同一张图。'],
};
export const NIGHT_LINES = [     // S0 暗场终端（与各厂商真实输出格式无关的通用文本）
  '▸ reading src/…', '▸ planning 3 steps', '✓ 12 tests passed', '… thinking', '▸ editing 2 files', '✓ done',
];
```

### 6.4 事件日志（S8）

| 时间 | 类型 | 消息 |
|---|---|---|
| 14:02:10 | run-start | 运行开始 · 行业调研多轮评审 |
| 14:02:10 | node-start | 行业调研 · 第 1 轮 |
| 14:03:41 | node-done | 行业调研 · 2,814 字 |
| 14:03:41 | edge-fire | 行业调研 → 审阅 |
| 14:04:22 | node-done | 审阅 · 指出 4 处论据不足 |
| 14:04:22 | trigger | revise · 审阅 → 行业调研 |
| …… | …… | 第 2–5 轮依次为：3 处 → 2 处 → 1 处 → 仅措辞建议 |
| 14:19:05 | node-done | 审阅 · 第 6 轮 · 无实质新增 |
| 14:19:05 | **trigger** | **break · 审阅 · 第 6 轮** |
| 14:19:05 | edge-fire | 审阅 → 输出 |
| 14:19:48 | node-done | 输出 · 终稿 |
| 14:19:48 | run-end | 运行结束 · 6 轮 · 语义收敛 |

类型颜色：run-start / run-end 用 ash，node-start 用 amber，node-done 用 celadon，edge-fire 用 ochre，trigger 用 maple。

---

## 7. 发布物料 🆕

### 7.1 标题备选

- **B 站**：
  1. 我把 devin / codex / DeepSeek / Antigravity 的会话串成了流水线，它们还不知道自己被编排了
  2. 逆向三家控制面 ＋ 接通第四家官方 Sidecar，做了个编排**真实会话**的开源面板
  3. 让四家 AI agent 互相审稿，直到它们自己说「够了」
- **YouTube**：
  - I chained devin, codex, DeepSeek & Antigravity's REAL sessions into one pipeline (they don't know)

### 7.2 封面（`TriggerCover` 1920×1200）

- **尺寸**：母版 1920×1200（16:10）。关键内容同时落在 16:9 和 4:3 两种裁切的安全区内。
- **构图**：
  - 左侧 45%：四个节点（ANTIGRAVITY、DEVIN、CODEX、DSH）加琥珀棱镜光带回环，厂商徽章与 2px 色标清晰可见。
  - 右侧：两行衬线黑体「它们还不知道 / 自己被编排了」，字高至少占画面高度的 1/3，「被编排了」用枫红。
  - 左上：等宽小字 `OPEN SOURCE · MIT`。
  - 右下：Trigger 字标 ＋ 迷你光带下划线。
- **不要做的**：不放厂商 logo；不要「震惊」体；不要用红箭头和红圈。

### 7.3 简介

```
Trigger —— 开源多 agent 编排面板（v0.2.1）。
把 devin / codex / DeepSeek Harness / Antigravity 的「真实会话」拖上画布当节点，箭头就是它们之间真实的信息流。
前三家协议直连，第四家走官方 sidecar 插件通道（凭据不出信任边界）。
并行、循环、汇合、四厂商混编；循环里的 agent 会自己判断收敛并 break。
全程可以在各家桌面版里围观，随时接管。

GitHub：https://github.com/Yfimar/Trigger（MIT）
下载：Releases → trigger-portable.exe

00:00 孤岛与复制粘贴地狱
00:22 另一条路
00:40 原理：三家逆向 ＋ 第四家走正门
00:54 同一个会话，两个窗口
01:04 场景一：论文双审循环
01:22 场景二：四厂商跨厂混编
01:34 场景三与细节
01:50 快速开始

Trigger 为独立开源项目，与片中提及的各厂商无隶属或背书关系。
```

- 章节已经按 YouTube「每章 ≥10 秒」的规则合并过（S3、S8、S9 单独都不够 10 秒）。
- **标签**：AI Agent、多智能体、编排、Codex、Devin、DeepSeek、Antigravity、开源、效率工具、逆向工程、Electron。

### 7.4 置顶评论

> 逆向与集成笔记全在仓库 `AGENTS.md`：写者锁的物理本质、为什么 codex 的写者必须等连接死亡才释放、dsh 会话文件的 end-seed 约束，以及最新 v0.2.1 如何通过官方 sidecar 插件通道（`trigger-bridge`）在零令牌外泄前提下接入 Antigravity……搞 agent 工具链的应该能挖出不少东西。环境自检：`node e2e-verify.mjs`。Star 一个，就当给 agent 们随份子了 🌟

---

## 8. 风险清单 🆕

| # | 风险 | 处理 |
|---|---|---|
| 1 | **商标**：devin、codex、DeepSeek、Antigravity 的名字和 logo | 只用文字名称（指示性使用），全片**不出现任何官方 logo 或桌面版真实界面**，「桌面版」都是通用抽象窗口；片尾和简介加免责声明 |
| 2 | **「逆向」措辞**：可能涉及厂商的服务条款 | v2 对比叙事（「三家协议逆向，第四家走官方 sidecar 正门」）兼顾技术爽点与合规边界；如需更稳，S4-2 第一行可换「三家的协议，我全摸透了。」、T19 换 "I figured out three protocols."。片中只展示公开命令名（`devin acp` 等）和官方插件通道，不展示内部协议细节 |
| 3 | **数据准确**：`e2e-verify.mjs` 测的是 15/15 = codex 8/8 + dsh 7/7，devin 与 antigravity 均在生产流程和专项探针（`test-agy-engine.mjs`）中验证通过 | 片中终端主行显示 `codex 8/8 · dsh 7/7 · 15/15 ✓`，辅行显示 `devin acp · antigravity sidecar · ready ✓`，**不写成「四家 e2e 15/15」** |
| 4 | **性能数字**：2s / 1.2s 每回合 | 确认这是热态可复现的典型值；如仅作最优值可在 S9-② 角标补「热态」 |
| 5 | **隐私** | 见 §1；所有录屏和截图都要过 §1.3 |
| 6 | **音乐版权** | 只用有授权的曲子，保留授权凭证 |
| 7 | **光敏** | 闪白透明度 ≤30%、≤2 帧，每秒不超过 3 次闪烁，已满足 |
| 8 | **平台审核** | 经济类话题已替换成「行业调研」；不出现政治、宏观经济相关文本 |

---

## 9. 制作清单

1. 锁定音乐 → 标出实际 BPM 和各段小节 → 填进 `timeline.ts`
2. 搭 Remotion 工程，写好 `tokens.ts`、`World`、`Hud`、`Grain`
3. 写核心组件：`Ribbon`、`Comet`、`AgentNode`、`MiniMap`、四种文字动画
4. 搬 UI：Toolbar、InputBar、Sidebar、EventLog，填入 §6 四厂商脱敏数据
5. 实现 S0–S10（含 S4 四厂商「三逆向＋一正门」重写、S7 四厂商混编）、竖屏短版 `VPromo`、封面母版 `Cover`
6. 运行 `npm run export:meta` 导出中英 SRT 字幕与 DAW Marker CSV
7. 运行 `npm run qa` 生成关键帧与联系表，逐帧肉眼复检排版与安全区
8. 在 DAW 里按 `out/daw-markers.csv` 配音效与音乐，混成一条 `public/mix.wav`
9. 渲染主片 4K、竖屏版、专栏配图和封面母版
10. 发布前过一遍 §8 风险清单
