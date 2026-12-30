# core.plugin-center

内置插件中心插件。

- `market_plugins` → `market.read` / `plugins`
- `installed` → `plugin.read` / `list`
- `sources` → `market.read` / `sources`
- `refresh` → `market.refresh` / `refresh`
- `install` → `plugin.install` / `install`
- `update` → `plugin.update` / `update`
- `rollback` → `plugin.update` / `rollback`
- `enable` / `disable` → `plugin.update` / `enable` / `disable`
- `uninstall` → `plugin.update` / `uninstall`（仅非核心插件；核心插件与内置插件受保护）
- `add_source` / `remove_source` → `market.manage` / `add_source` / `remove_source`
- `update_check` → `update.read` / `check`
- `update_apply` → `update.apply` / `apply`

能力声明：`market.read`、`market.manage`、`market.refresh`、`plugin.read`、
`plugin.install`、`plugin.update`、`update.read`、`update.apply`。
安装与更新包必须通过签名、清单和哈希校验；插件源码不包含任何签名私钥。

`module.nvm` 由 `source/main.nxs` 编译生成，请勿手改：

```bash
# 在插件单仓库根目录执行
./scripts/build-one.sh plugins/core/plugin-center
```
