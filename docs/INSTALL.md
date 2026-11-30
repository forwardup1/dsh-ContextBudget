# 安装与分发

官方依据（核对于 2026-11-30）：
- https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.md
- https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/plugin-market.md

官方文档支持从 GitHub 直接安装，不要求先发 npm；没有在该流程发现发布前必须提交官方审核的要求。自定义插件索引是可选发现渠道，格式检查不等于官方认证。pnpm 的安装脚本许可也不是 DeepSeek 的插件审核。本项目不需要安装时编译。

## 安装本地发布包

```sh
dsh plugin --profile web add ./dsh-context-budget-0.1.0.tgz
dsh web
```

开发阶段先 `npm pack` 生成包。GitHub 更新发布后可运行 README 的 GitHub 安装命令。Desktop 用户应通过它自己的插件管理入口安装 GitHub 来源，不要把 CLI 的 web profile 当作 Desktop profile。

## 端口与管理数据

默认面板仅监听 127.0.0.1:4319。默认管理数据位于 `$DSH_HOME/plugins/context-budget`，未设置 DSH_HOME 时为 `~/.dsh/plugins/context-budget`。数据不写入 node_modules，因此升级安装包不会覆盖它。旧源码演示数据仍在仓库 .state，两个入口互不迁移。

端口冲突或需要多个 profile 同时运行时，为每个 profile 配置独立的端口和 dataDir。在该 profile 的 cordis.patch.yml 加入：

```yaml
- id: context-budget
  config:
    port: 4329
    dataDir: /absolute/path/to/contextbudget-data
```

配置是整段替换，修改后重启 Harness。卸载：

```sh
dsh plugin --profile web remove dsh-context-budget
```

卸载保留管理数据；不要在未恢复所需原文时删除数据目录。

## 开源发布检查

发布前：测试通过；本地 tarball 安装启动通过；真实模型闭环验收完成；确认不包含 .state、凭据、实际会话日志。然后推送仓库、创建测试版 Release，附安装命令及包。可给仓库添加 dsh-plugin topic 方便社区搜索；topic 不代表官方收录或认证。
