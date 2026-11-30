# ContextBudget

在 DeepSeek Harness 中，自己决定哪些上下文继续携带、哪些暂时收起。

这是一个研究生课程实践项目。重点是直观、可操作的上下文管理：查看原文、编辑摘录、固定重要内容、切换任务工作集，并在提交前预览变化。Token 为文本估算，用于界面反馈，不承担 API 账单测量。

## 安装到桌面 App

在「插件 → 添加插件」输入以下内容，安装完成后点击「立即启用」：

```text
github:forwardup1/dsh-ContextBudget#v0.1.1
```

打开 http://127.0.0.1:4319/ ，在桌面 App 新建会话并发送消息，再到面板刷新、选择实时会话。面板仍是独立网页。课堂演示步骤见 [COURSE-DEMO](docs/COURSE-DEMO.md)。旧版 v0.1.0 只支持 0.2.3-alpha.2，不能安装到 0.2.2-rc.5。

## 安装到 CLI Harness

已验证：Windows 桌面 App **DSH 0.2.2-rc.5**（安装、启用及真实对话压缩/恢复），以及开发环境 **0.2.3-alpha.2**。CLI 使用 Node.js 24+；桌面 App 使用自带运行环境。只声明这两个已测试版本。

安装 v0.1.1 公开测试版：

```sh
dsh plugin --profile web add github:forwardup1/dsh-ContextBudget#v0.1.1
dsh web
```

重启正在运行的 Harness，打开 **http://127.0.0.1:4319/**，刷新并选择真实会话。使用自己已经配置好的 Harness 模型；ContextBudget 本身无需 API key。

也支持克隆后安装，不要求旁边有 Harness 源码：

```sh
git clone https://github.com/forwardup1/dsh-ContextBudget.git
dsh plugin --profile web add ./dsh-ContextBudget
dsh web
```

插件为可直接执行的 JavaScript，无构建步骤和安装脚本。正式分享时建议固定 Release 标签或 commit。更多安装、卸载、端口与数据目录说明见 [INSTALL](docs/INSTALL.md)。

## 可以做什么

- **压缩与恢复**：将长工具输出变成可编辑摘录，保留完整原文；查看原文不会改变后续模型输入。
- **固定内容**：重要内容跨任务保留，禁止本插件自动移出。
- **任务工作集**：切换任务时，只携带当前任务、共同约束和固定内容；其他内容保留引用。
- **预览与撤销**：先看变化再应用，最多保留 20 个管理撤销点。
- **请求快照**：区分演示草稿与真实 Harness 请求钩子观测。

真实模式目前只编辑纯文本工具结果，系统、用户、助手及非文本内容只读。操作在 Agent 回合结束后进行，过期预览会被拒绝。

## 先体验演示

克隆本仓库后运行 `npm start`，打开 http://127.0.0.1:4318/ 。不需要 API key，不调用模型。与真实插件入口 4319 区分。

## 当前限制

- 摘录使用本地规则加人工编辑，尚无 AI 自动摘要或 Agent 自动检索归档工具。
- Token 为字符启发式估算，不含工具定义、图片和输出预留。
- 固定规则仅约束本插件；初版不建议与其他上下文改写插件同时启用。
- 数据为本地明文，导出包含原文。Harness 历史写入与管理状态保存不是跨文件事务，异常退出恢复尚需完善。
- 面板是独立浏览器页面，尚未嵌入 Harness 原生导航。
- 已通过官方 API 的读取日志 → 压缩后继续对话 → 恢复后继续对话验收（2026-11-30）；请求钩子确认恢复后的工具文本与原文逐字一致。此为单次工程验收，不代表所有模型或版本兼容。

## 开发与课程演示

`npm test` 检查核心与 HTTP 行为。`npm run test:harness`、`npm run test:runtime` 以及 `node scripts/verify-package.mjs` 需要相邻已构建的 `deepseek-harness` 开发检出；普通插件用户不需要它。

开发者可运行 `Start-Official.ps1`，在终端隐藏输入官方 API key，进入独立官方测试环境。密钥不写入配置文件、不提交 Git。测试 Harness 为 4330，面板为 4331。详见 [课程验收](docs/COURSE-DEMO.md)。

MIT License。项目仓库：https://github.com/forwardup1/dsh-ContextBudget
