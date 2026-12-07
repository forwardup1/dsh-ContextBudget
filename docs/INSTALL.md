# 安装与升级

版本：v0.2.0-beta.9（预发布）。当前安装约束为 Harness 0.2.2-rc.5，其他版本暂未验证。

1. 在 Harness「插件 → 添加插件」中填写 `github:forwardup1/dsh-ContextBudget#v0.2.0-beta.9`。
2. 或从 GitHub Release 下载 `dsh-context-budget-0.2.0-beta.9.tgz`，填写下载后的完整本地文件路径。
3. 安装后启用，完整退出并重新打开 Harness；在对话右侧边栏打开 ContextBudget。

发行包已包含构建产物，不需要另装编译工具。没有发布 npm 包，请使用带版本的 GitHub 地址或 tgz。插件无需独立 API key，模型配置沿用 Harness。

升级旧插件建议先卸载旧包再安装新包；保留 .dsh 数据。若安装已成功但提示 root Include entry，完整退出并重启。不要用 CLI 强制修改桌面 profile。

版本不兼容时先确认 Harness 版本，不要关闭引擎检查。默认内部端口4319；同时运行多个实例需改用不同端口。远程网页入口经 Harness 网关访问面板，其他平台尚未完整验收。

v0.1.x 的历史写入缺陷不会因升级自动修复。遇到历史损坏先备份，再进行单独修复。

操作见 [使用指南](USER-GUIDE.md) 和 [工作集速查](WORKSETS-QUICKSTART.md)。
