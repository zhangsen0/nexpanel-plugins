# core.file-manager

内置文件管理插件。所有方法都接收一个 `args` map 并转发给核心能力代理：

- `list` → `filesystem.list` / `list`
- `read` → `filesystem.read` / `read`
- `write` → `filesystem.write` / `write`
- `mkdir` → `filesystem.mkdir` / `mkdir`
- `delete` → `filesystem.delete` / `delete`
- `rename` → `filesystem.rename` / `rename`

能力声明：`filesystem.list`、`filesystem.read`、`filesystem.write`、
`filesystem.mkdir`、`filesystem.delete`、`filesystem.rename`。
写入、删除等高风险操作需要管理员审批和参数范围授权；插件无法绕过核心直接访问文件系统。

`module.nvm` 由 `source/main.nxs` 编译生成，请勿手改：

```bash
# 在插件单仓库根目录执行
./scripts/build-one.sh plugins/core/file-manager
```
