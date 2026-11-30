# 真实会话接入执行记录 · 2026-11-30

范围：先完成独立运行环境与真实 Harness 会话接入，再由用户配置研究部署。用户要求不复用旧密钥和配置。

- [x] 阅读当前桥接、SDK 与 provider 配置接口。
- [x] 新增 scripts/research-env.mjs：环境白名单、独立 home/workspace、无密钥 overlay。
- [x] 新增 Start-Research.ps1 与 scripts/start-research.mjs：启动专用环境，密钥隐藏输入且只在当前进程使用。
- [x] 新增 scripts/verify-runtime.mjs：验证真正 SDK 子进程中的会话被面板读取，模型调用数为零。
- [x] 增加环境隔离回归检查。
- [ ] 用户填写部署配置，验证真实模型请求。
- [ ] 对比压缩前、压缩后、恢复后的模型请求，记录内容与实际 usage。

不更改此前 UI 编辑，不修改上游 Harness，不自动启用未知 endpoint。

历史计划更新：研究部署路线已取消；改用官方 API，三轮压缩与恢复验收已通过。无需 usage 或费用对比，见 LIVE-VALIDATION.md。
