# 独立研究环境

本轮按用户要求从空配置建立新环境，不复用 DS_API_KEY、DeepSeek/OpenAI 的环境密钥、旧 DSH_HOME 或旧 profile。仅复用本项目旁已构建的 Harness 程序。

## 启动

在 dsh-ContextBudget 目录运行：

```powershell
./Start-Research.ps1
```

- 面板：http://127.0.0.1:4319/
- Harness：http://127.0.0.1:4320/；首次登录使用启动终端打印的本地 token 链接，不分享该链接。
- 工作目录：`.state/research/workspace`。
- 配置、会话和面板状态：`.state/research`，被 Git 忽略；与 4318 演示、旧 harness-home 分开。
- 没有配置模型时仍能启动界面，但不能进行模型对话。

## 填写研究模型

首次启动会创建 `.state/research/model.json`。编辑以下字段，不要在此文件写密钥：

| 字段 | 填写内容 |
| --- | --- |
| baseURL | 课题组部署的实际 API 根地址，Chat Completions 部署通常包含 /v1，以服务端说明为准 |
| model | 服务器接受的精确模型 ID |
| api | OpenAI Chat Completions 填 openai-completions；Anthropic Messages 兼容接口填 anthropic-messages |
| contextWindow | 部署的真实上下文窗口；模板的 131072 仅占位，不是检测结果 |

重新运行 Start-Research.ps1，在终端的隐藏输入中输入专用密钥。密钥只进入本次子进程的 CONTEXTBUDGET_API_KEY，脚本结束后恢复原环境，不写进 JSON、overlay 或仓库。不通过聊天发送密钥。

在 Harness 模型选择器选择 **ContextBudget Research** 及配置的模型。脚本不会自动验证 endpoint 的协议兼容性；先进行一个短对话，再进行工具任务。默认禁用自定义提供方重试，避免配置错误时反复调用。

## 当前已验证

`node scripts/verify-runtime.mjs` 会启动真实 dsh SDK profile、加载插件、创建专用空会话，并验证面板 API 能读取该实时会话。结束后清理子进程。它不调用模型，证据保存为 `.state/research-smoke/verification.json`。

此检查通过不代表真实模型端到端已通过。`npm test` 另检查专用进程不会继承 DS_API_KEY、DEEPSEEK_API_KEY、OPENAI_API_KEY、旧 DSH_HOME 和 NODE_OPTIONS。

## 接入模型后的验收顺序

1. 在隔离工作目录放一份无敏感信息的长测试日志，在 Harness 新会话请求读取它，等待 Agent 完成。
2. 面板刷新并选择对应 Harness 实时会话，确认出现真实纯文本工具结果。
3. 压缩一段工具结果，预览后应用；在同一 Harness 会话继续提问。
4. 查看请求快照，确认后续 llm/stream 观测中该工具结果变成摘录。
5. 恢复原文后再继续提问，确认对应完整文本重新进入请求。
6. 测试固定内容跨任务、运行中拒绝修改、预览过期拒绝提交。

只有完成第 3–5 步，才可以声称实际模型输入链路验证通过。文本估算不能作为服务商账单；首次联调暂不运行大规模评测，也不同时启用其他压缩插件。

## 本轮边界与续接

目前缺少部署地址、模型 ID、协议与专用密钥，因此真实模型调用与压缩/恢复三阶段对照尚待完成。面板仍包含演示入口，实时会话必须从下拉框选择；不能把演示请求草稿当作模型调用证据。
