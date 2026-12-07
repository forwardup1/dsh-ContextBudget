# GitHub 测试版准备记录 · 2026-11-30

定位：开源插件的安装与使用验证，优先可安装、可操作、可演示；Token 估算保留说明，不做费用证明或科研评测。

已完成：
- 官方发布与插件索引文档核对：GitHub 可直接分发，不以 npm 或官方审核为前提；不宣称官方认证。
- 包 metadata、仓库链接、dsh-plugin keyword、已测 DSH 版本约束。
- 生产插件默认数据目录移到 DSH_HOME/plugins/context-budget，显式 dataDir 兼容保留。
- 本地 tarball 通过官方 dsh plugin add 安装到全新 profile，完整 SDK 启动并读到真实会话。
- npm test 8/8、test:harness 3/3；安装验证 modelRequests=0。
- 官方 API 开发验收入口 Start-Official.ps1：本地隐藏输入 key、独立 home，沿用 Harness 内置官方提供方。
- README、INSTALL、COURSE-DEMO、无敏感示例日志。

已通过真实官方 API 闭环（2026-11-30）：读取示例日志、压缩后继续对话、恢复后继续对话。恢复后的请求工具文本与原始工具结果逐字一致，模型正确读到摘要标记与恢复后的日志细节。详见 LIVE-VALIDATION.md；本地证据在 .state/official/。

发布目标：main 分支与 v0.1.0 标签；GitHub Release 标记为预发布，不发布 npm。最终包重新通过官方安装与 SDK 启动验证。实际远端发布状态以 GitHub 为准。

官方来源见 docs/INSTALL.md。安装验证详见 .state/package-check/verification.json。

