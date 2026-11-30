# 官方 API 工程验收 · 2026-11-30

结果：通过一次三轮真实对话的压缩与恢复闭环。

环境：本地 DeepSeek Harness 0.2.3-alpha.2，ContextBudget 0.1.0，Harness 内置 DeepSeek API 提供方，页面显示模型为 DeepSeek-V4.1-Flash。API key 由使用者在本地终端输入，未写入本记录。测试材料仅为仓库中的合成 CSV 测试日志。

| 阶段（北京时间） | 操作与观察 |
| --- | --- |
| 21:53 首轮 | 模型读取样例日志，正确回答失败测试 `test_embedded_newline` 与证据编号 `CB-CSV-042`。 |
| 21:58 压缩后 | 通过与面板相同的预览、提交 HTTP 接口，把重复 PASS 日志压缩为人工摘录。下一轮 llm/stream 快照的工具文本包含摘录及 `CB-MANUAL-EXCERPT-01` 标记，不再包含重复日志；模型读到标记并正确解释错误和约束。 |
| 22:02 恢复后 | 通过插件恢复原文，再继续对话。请求快照中的工具结果与首轮保存的 8,279 字符原文逐字一致；模型准确抄出 `PASS batch 120` 和 `Expected:` 行，无需再次读取文件。 |

管理操作未改动原始日志文件。最终会话保留完整原文，方便后续演示。压缩与恢复针对同一工具结果，系统、用户和助手消息保持只读。

本地证据：`.state/official/before-compress.json`、`after-compress.json`、`compressed-request.json`、`after-restore.json`、`restored-request.json` 和 `live-verification.json`。这些文件不提交、不分发；公开记录只保留验收结论和无敏感信息的样例标记。

范围：这是工程应用验收，不是效果基准、API 费用证明或所有模型的兼容性保证。请求证据来自 Harness 的 llm/stream 钩子，不是服务商回执。此次通过本机 HTTP 接口执行管理操作，UI 样式及交互检查另见 UI-REFRESH-PROGRESS.md。
