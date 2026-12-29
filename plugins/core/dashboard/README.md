# core.dashboard

内置首页概览插件，只读。

- 入口：`api` → `get_dashboard`（NVM 零参数函数）
- 能力：`system.info.read`、`system.metrics.read`、`tasks.read`、`logs.read`
- 源码：`source/main.nxs`
- 产物：`module.nvm`（由 `nxc` 从源码生成，请勿手改）

`get_dashboard` 通过 `panel.core.invoke` 读取系统身份、指标和最近 5 个任务，
汇总后返回给 UI。所有数据都经过核心能力代理和权限检查，插件本身不访问宿主系统。

## 重新编译

```bash
# 在插件单仓库根目录执行
./scripts/build-one.sh plugins/core/dashboard
```

构建产物 `module.nvm` 仅供核心离线快照同步；不要提交到本仓库。
