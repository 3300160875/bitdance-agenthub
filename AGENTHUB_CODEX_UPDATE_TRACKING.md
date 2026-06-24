# AgentHub Codex 适配功能更新追踪

更新时间：2026-06-18

本文档用于追踪本轮会话中相对初始项目完成的功能变更、设计调整和遗留风险，方便后续维护时避免按旧逻辑回退。

## 1. 项目运行与基础部署

### 初始状态

- 项目从 GitHub 拉取到本地后，页面可以打开，但部分功能点击无反应。
- 前端页面存在开发环境 WebSocket 报错，但核心问题不在 HMR，而在后端 Agent / Codex / MCP 调用链路。
- Codex Agent 在执行任务时多次失败，包括上下文溢出、工具调用被取消、任务结果无法上报等问题。

### 已完成变更

- 项目部署目录确定为：
  - `/home/devops-ubuntu/Developer/bitdance-agenthub`
- 服务已在本机运行：
  - `http://127.0.0.1:3000`
- 修复并验证了主要交互路径：
  - 新建对话
  - Orchestrator 分配任务
  - 子 Agent 接收任务
  - 子 Agent 上报结果
  - Orchestrator 汇总结果

## 2. 内置 Agent 底座切换为 Codex

### 初始状态

- 系统内置 Agent 原本按 API key / provider / model 的普通模型调用逻辑设计。
- Orchestrator / PM / UI 设计师 / 前端工程师 / Reviewer 等角色存在默认模型配置混乱问题。
- 页面中 Agent 曾错误声称自己是 Claude，因为初始提示词或默认模型语义仍保留 Claude 风格。

### 已完成变更

- 内置 Agent 已统一切换为 Codex adapter。
- 内置 Agent 不再强绑具体模型 ID。
- `modelId = null` 表示使用 Codex SDK 默认模型。
- 内置角色保留各自 AgentHub MCP 工具权限，不再因为切换到 Codex 就清空工具。

### 当前目标设计

| 角色 | Adapter | Provider | Model |
| --- | --- | --- | --- |
| Orchestrator | codex | sdk-default | sdk-default |
| PM | codex | sdk-default | sdk-default |
| UI 设计师 | codex | sdk-default | sdk-default |
| 前端工程师 | codex | sdk-default | sdk-default |
| Reviewer | codex | sdk-default | sdk-default |

### 关键设计结论

- Codex 不是普通 OpenAI-compatible provider。
- DeepSeek API key 仍应走 `custom + deepseek`。
- Codex adapter 应走 Codex SDK / 本地登录态。
- 不应把 DeepSeek API key 塞给 Codex adapter 使用。

## 3. AgentHub 工具权限与 Codex 原生权限分层

### 初始状态

- 项目旧逻辑假设：
  - 非 custom adapter 不需要 `toolNames`
  - 切到 Codex / Claude Code 后可以清空工具权限
- 这导致 Codex Agent 虽然能执行自身命令，但可能失去 AgentHub 平台工具：
  - `plan_tasks`
  - `report_task_result`
  - `write_artifact`
  - `read_artifact`
  - `deploy_workspace`
  - `ask_user`

### 已完成变更

- Codex adapter 不再默认清空 `toolNames`。
- `toolNames` 继续作为 AgentHub MCP 工具白名单。
- Codex 的命令执行、文件修改、沙箱权限与 AgentHub MCP 工具权限分开理解。

### 当前权限模型

| 权限层 | 控制内容 | 示例 |
| --- | --- | --- |
| AgentHub MCP 工具权限 | 平台协作工具 | `plan_tasks`、`report_task_result`、`write_artifact` |
| Codex sandbox 权限 | Codex 原生命令和文件能力 | `codex_command`、`codex_file_change` |
| 会话权限模式 | 子 Agent 是否默认最大权限 | read-only / workspace-write / full-access 等 |

### 用户目标

- 子 Agent 执行任务时默认最大权限。
- 尽量避免频繁审批。
- 让 Codex 在子任务工作区中可以自主读写、运行命令、完成任务。

## 4. Codex 认证与登录态隔离

### 初始状态

- 项目可能隐式注入 `OPENAI_API_KEY` 或 `CODEX_API_KEY`。
- 这会造成歧义：
  - 到底使用本机 Codex 登录态？
  - 还是使用 API key？
- 用户期望复用本机 Codex Agent 登录认证，而不是单独配置 OpenAI API key。

### 已完成变更

- AgentHub 使用隔离的 Codex home：
  - `.agenthub-data/codex-home`
- 避免直接污染用户真实目录：
  - `~/.codex`
- 新增 Codex 登录状态检测。
- 新增从本机 `~/.codex` 导入登录态的能力。
- 新增复制登录命令：
  - `CODEX_HOME='/home/devops-ubuntu/Developer/bitdance-agenthub/.agenthub-data/codex-home' codex login`
- 新增刷新登录状态反馈。

### UI 行为

- 设置页新增 Codex 标签。
- 显示：
  - AgentHub `CODEX_HOME`
  - 本机 Codex 目录
  - AgentHub 登录态
  - 本机 `~/.codex` 是否可导入
  - 已导入文件列表
- 支持：
  - 从 `~/.codex` 导入
  - 复制登录命令
  - 刷新登录状态
  - 淡色系 hover 提示

## 5. 子 Agent 任务分配链路修复

### 初始问题

- 用户要求 Orchestrator 分发任务，但 Orchestrator 有时自己直接完成任务。
- 原因包括：
  - Codex 模型对工具调用 JSON schema 不够稳定。
  - `plan_tasks` 参数不符合后端期望。
  - 子 Agent 没有正确提交 `report_task_result`。
  - completion gate 依赖任务上报，未上报会被判定失败。

### 已完成变更

- 修复 `plan_tasks` 参数结构兼容问题。
- 强化 Orchestrator 提示词，让其明确：
  - 需要分配任务时必须调用 `plan_tasks`
  - 不应绕过子 Agent 自己完成实现
- 强化子 Agent 提示词，让其明确：
  - 完成任务后必须调用 `report_task_result`
  - 否则任务会被判定未完成
- 测试案例中已看到：
  - PM / UI 设计师 / 前端工程师 / Reviewer 均可作为子 Agent 接收任务并回复。

## 6. UI 体验增强

### 6.1 Codex 设置页反馈

已完成：

- 导入按钮有明确反馈。
- 刷新按钮有明确反馈。
- 复制登录命令按钮风格与导入按钮统一。
- hover 提示使用淡色系底色。
- 复制登录命令后可提示用户到终端执行。

### 6.2 消息复制按钮

### 初始状态

- 聊天消息右侧已有引用、Pin、编辑、撤回等操作。
- 但没有统一复制按钮。
- 用户希望所有消息都能方便复制文本，不想每种消息组件单独改。

### 已完成变更

- 在通用 `MessageItem` action 区新增复制按钮。
- 覆盖：
  - 用户消息
  - Orchestrator 消息
  - PM / UI 设计师 / 前端工程师 / Reviewer 等子 Agent 消息
- 复制内容包括：
  - 普通文本
  - 代码块
- 不复制：
  - thinking
  - tool_use
  - tool_result
  - artifact 引用
  - deploy 状态
- 复制成功后图标短暂变为绿色对勾。

## 7. 文档与 Spec 更新

### 初始状态

旧 spec 中仍保留过期假设：

- Codex 默认模型写死为 `gpt-5-codex`
- Codex `toolNames` 强制为空

这与当前目标架构冲突。

### 已完成变更方向

文档语义已调整为：

- Codex `modelId = null` 表示 SDK 默认模型。
- Codex 仍需要 `toolNames` 控制 AgentHub MCP 工具白名单。
- Codex 原生命令能力由会话 Codex 权限模式控制。
- AgentHub 工具权限和 Codex sandbox 权限是两层不同权限。

## 8. 当前已知行为与注意事项

### 8.1 子 Agent 显示 `sdk-default`

当前子 Agent 汇报：

- `adapter = codex`
- `provider = sdk-default`
- `model = sdk-default`

这是预期行为。

原因：

- 现在没有写死具体 Codex 模型。
- 实际模型由 Codex SDK / 登录账号 / 当前 Codex runtime 决定。
- 应避免让 Agent 自称 Claude、DeepSeek 或某个固定模型。

### 8.2 DeepSeek 与 Codex 的边界

DeepSeek 密钥仍可用于普通 API key 模式：

- `adapterName = custom`
- `modelProvider = deepseek`
- `modelId = deepseek-v4-flash` 或其他 DeepSeek 模型

但全 Codex 底座不应复用 DeepSeek API key。

### 8.3 Codex 审批弹窗

AgentHub 页面内目前不能直接审批 Codex 原生权限弹窗。

当前策略是：

- 给子 Agent 默认最大权限。
- 尽量让 Codex 执行过程不触发频繁审批。
- 如果 Codex runtime 本身强制要求审批，这属于 Codex 原生权限模型，不是 AgentHub MCP 工具权限。

## 9. 主要变更文件索引

本轮会话涉及的核心文件类型如下：

| 范围 | 说明 |
| --- | --- |
| `src/db/builtin-agents.ts` | 内置 Agent adapter / model / toolNames 配置 |
| `src/server/agent-service.ts` | Agent 创建、编辑时的 adapter 与 toolNames 处理 |
| `src/server/agent-runner.ts` | Agent 运行时 Codex 凭据、权限、环境注入 |
| `src/server/adapters/adapter-utils.ts` | Codex home、登录态、认证初始化相关逻辑 |
| `src/components/create-agent-dialog.tsx` | Agent 创建 UI 文案与权限说明 |
| `src/components/settings-dialog.tsx` | 设置页 Codex 登录态、导入、刷新、复制命令 |
| `src/components/message-item.tsx` | 通用消息 action 区，新增复制消息正文按钮 |
| `specs/01-core-entities.md` | Codex adapter 与 toolNames 设计说明更新 |

## 10. 当前功能状态总览

| 功能 | 状态 | 说明 |
| --- | --- | --- |
| 本地项目部署 | 已完成 | 已可访问 `127.0.0.1:3000` |
| Codex 登录态隔离 | 已完成 | 使用 `.agenthub-data/codex-home` |
| 从 `~/.codex` 导入 | 已完成 | 设置页可操作 |
| 复制 Codex 登录命令 | 已完成 | 设置页可复制 |
| 刷新登录状态反馈 | 已完成 | UI 有反馈 |
| 内置 Agent 切 Codex | 已完成 | 使用 SDK 默认模型 |
| Codex 保留 AgentHub 工具权限 | 已完成 | 不再默认清空 `toolNames` |
| 子 Agent 最大权限方向 | 已完成 | 子 Agent 继承会话 Codex 权限模式 |
| Orchestrator 任务分发 | 已修复 | 已能分发给子 Agent |
| 子 Agent 任务上报 | 已修复 | 已能调用 `report_task_result` |
| Orchestrator 补救防循环 | 已完成 | 同一父 run 最多 2 轮补救，重复补救签名会停止继续派发 |
| plan_tasks 输入输出兼容 | 已完成 | 下游 inputs 引用上游漏声明的 outputId 时，编译阶段自动补 `document required:false` 文本交接产物 |
| 消息复制按钮 | 已完成 | 所有消息统一可用 |
| 页面内审批 Codex 原生权限 | 未实现 | 目前依赖权限模式绕开审批 |

## 11. 后续建议

### 优先级 P0

- 保持 Codex adapter 与 custom adapter 的语义隔离。
- 不要把 DeepSeek API key 当作 Codex adapter 的凭据。
- 不要再次把 Codex `toolNames` 清空。

### 优先级 P1

- 增加运行时诊断面板：
  - 当前 adapter
  - provider
  - model
  - Codex home
  - 权限模式
  - 可用 AgentHub MCP 工具
- 增加一键健康检查：
  - Codex 登录态是否可用
  - Orchestrator 是否能 `plan_tasks`
  - 子 Agent 是否能 `report_task_result`

### 优先级 P2

- 增强 Orchestrator 的任务意图识别：
  - “开发一个功能”默认走分发流程
  - “你自己实现”才允许 Orchestrator 直接执行
- 增加 UI 上的任务分发模式开关：
  - 自动判断
  - 强制分发
  - 单 Agent 执行

## 12. 维护原则

后续继续改这个项目时，建议遵守以下原则：

1. Codex adapter 是执行底座，不是普通 provider。
2. `toolNames` 控制 AgentHub MCP 工具，不控制 Codex 原生命令能力。
3. Codex 原生命令和文件权限由会话 Codex 权限模式控制。
4. 内置 Agent 使用 `modelId = null`，避免写死不可用模型。
5. DeepSeek 保留在 custom adapter 路径，继续服务 API key 模式。
6. 子 Agent 完成任务必须调用 `report_task_result`。
7. Orchestrator 需要协作时必须调用 `plan_tasks`，不应自己绕过子 Agent。
8. Orchestrator 补救 plan 不能无限循环；同一父 run 达到补救轮次上限或检测到连续重复补救时，应停止继续 `plan_tasks` 并进入最终聚合。
9. Orchestrator 生成补救 plan 时，若下游 `inputs` 引用了上游 `outputId` 但上游漏写 `expectedOutputs`，系统会把该 output 视为非强制的文本交接产物，不应因此中断整轮调度。
