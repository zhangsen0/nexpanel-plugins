# Nginx Manager

`example.nginx-manager` 插件，由 NexPanel SDK 的 `service-manager` 模板创建，提供服务列表与启停/重启操作。

## 权限

- `system.service.read` — 只读服务列表
- `system.service.control` — 高风险，执行前核心会要求确认并审计

插件不执行任何命令，所有操作都通过 `panel.core.invoke` 交给核心 OS Adapter。

## 开发命令

```bash
nexpanel plugin test
nexpanel plugin dev
nexpanel plugin build
nexpanel plugin validate dist/example.nginx-manager-1.0.0.nxp
```
