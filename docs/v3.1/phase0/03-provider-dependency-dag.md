# Provider Dependency DAG（Phase 0）

## 结构

```text
Host API Schema (Core, 不可绕过)
  ├─ container.runtime ──> core.container-service ──> container.read / container.control / container.create
  ├─ database.client ─────> core.database-service ──> database.read / database.manage
  ├─ system.account.* ────> core.user-service ───────> system.user.read / system.user.write / system.group.read / system.group.write
  └─ filesystem.* ────────> core.backup-service ─────> backup.stream / backup.archive / backup.copy / backup.hash / backup.transfer
                                                        │
                                                        └─ 业务插件（仅通过 panel.core.invoke 正式路由消费）

业务插件 ──(直接核心原语 capabilities，非 Provider 路由)──> Core Host API
例如：filesystem.list/stat/read/write、system.service.read/control、system.firewall.read/apply、
package.query/install、system.process.read、system.metrics.read、system.disk.read 等
```

## 无环声明

- Provider 之间依赖：**无**（4 个官方 Provider 的 manifest `requires` 均为空）。
- Provider → Consumer 边全部为单向：Consumer `requires` Provider capability，Provider 不依赖任何业务插件。
- 业务插件之间无 `requires` 依赖（全部只依赖 Core / 官方 Provider）。
- 因此依赖 DAG 无环；Cycle check：PASS（自动遍历 manifest `requires` 图，无环）。

## 依赖层级说明

1. Core Host API 是唯一执行边界与审计主体。
2. 官方 Provider 仅把已有 Core 原语封装为稳定 capability；不访问其他插件私有数据。
3. 业务插件在 `requires` 声明 Provider capability（版本 1.0.0），在 `capabilities` 同时声明调用该能力所需授权；经 `panel.core.invoke()` 调用。
4. 业务插件对无 Provider 的能力（如 Web 配置、防火墙）只调用 Core 现有 `capabilities` 原语，不绕过权限，不修改 Core。
