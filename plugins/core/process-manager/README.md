# core.process-manager

内置进程与服务管理插件。

- `list_processes` → `system.process.read` / `list`
- `signal_process` → `system.process.signal` / `signal`
- `list_services` → `system.service.read` / `list`
- `control_service` → `system.service.control` / `control`

能力声明：`system.process.read`、`system.process.signal`、
`system.service.read`、`system.service.control`。信号发送和服务控制属于高风险操作，
核心会在执行前要求确认并审计；插件不执行任何命令。

`module.nvm` 由 `source/main.nxs` 编译生成，请勿手改：

```bash
# 在插件单仓库根目录执行
./scripts/build-one.sh plugins/core/process-manager
```
