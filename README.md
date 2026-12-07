# ContextBudget

在 DeepSeek Harness 内管理下一轮请求携带的工具返回材料：按任务组织、固定重要信息、收起暂时无关内容，并随时恢复原文。

## 安装

公开预发布版 **v0.2.0-beta.9**。支持 **Harness 0.2.2-rc.5**；其他版本暂不声明兼容，请勿绕过版本检查。

在 Harness「插件 → 添加插件」中输入：

```text
github:forwardup1/dsh-ContextBudget#v0.2.0-beta.9
```

也可从 [Releases](https://github.com/forwardup1/dsh-ContextBudget/releases/tag/v0.2.0-beta.9) 下载预构建的 `dsh-context-budget-0.2.0-beta.9.tgz`，在安装框填写下载文件的完整本地路径。安装并启用后完整重启 Harness，在对话右侧边栏选择 ContextBudget。

**无需另开管理网页，也无需为插件单独填写 API key。** 模型调用沿用 Harness 的配置；本地摘录不调用模型。

[安装与升级](docs/INSTALL.md) · [使用指南](docs/USER-GUIDE.md) · [工作集速查](docs/WORKSETS-QUICKSTART.md) · [更新记录](CHANGELOG.md)

## 能做什么

- 按任务归类材料，切换下一轮工作集；固定内容跨任务保留。
- 生成本地规则摘录并人工审查，或填写自己的摘要。
- 暂时收起内容；完整原文保留，需要时恢复。
- 修改先预览再确认，支持撤销，拒绝过期预览及运行中修改。
- 查看估算预算、请求观测和操作记录。
- 用文件名、命令、来源描述材料，支持搜索与筛选；调用 ID 保留在技术详情。

只管理纯文本工具结果。系统、用户、助手消息、调用结构和非文本消息保持只读。切换工作集不会删除聊天历史，也不会清除旧助手回答中的信息。

## 兼容性与边界

| 项目 | 范围 |
| --- | --- |
| Harness | 0.2.2-rc.5 |
| 安装包 | 附带预构建面板；使用者无需自行构建 |
| 开发环境 | Node.js 24+ |
| 其他平台或 Harness 版本 | 尚未完整验证 |

Token 数量是文本估算，不是服务端账单。预算是人工管理目标，不会改变模型上限或触发自动压缩。没有 AI 自动摘要、自动检索或自动恢复。

请求投影只调整后续请求，不改写历史会话事件。请求钩子会重新进入公开模型接口；其他改写请求的插件叠加，以及准备请求期间切换模型/路由仍未验证。预发布阶段请保持模型配置稳定，仅启用一个上下文改写插件。轨迹查看与本插件在工作流程上互补，不代表已完成跨插件兼容认证。

管理状态在本地明文保存，含原文副本。最近请求观测仅保存在内存，重启后可能消失。内部服务默认绑定本机端口 4319；多个实例需配置不同端口。

## 开发与反馈

`npm install`、`npm run build` 生成面板；`npm test` 运行核心测试。`npm start` 打开独立示例，地址 http://127.0.0.1:4318/ 。运行时集成测试需本地 Harness 环境，见 tests 与 scripts。

问题反馈：[GitHub Issues](https://github.com/forwardup1/dsh-ContextBudget/issues)。请附插件与 Harness 版本、复现步骤，避免上传密钥或私人会话。

MIT License · 社区插件，非 DeepSeek 官方产品。
