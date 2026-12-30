# Provider Inventory（Phase 0）

> 状态说明（2026-12-30 更新）：本文件为 Phase 0/2/3 阶段历史基线；WebSSH 已由核心 `ssh.session` + `server.ssh-hosts` WebSSH 终端完整实现，`monitor.log-center` 已接入核心 `logs.read`，测试服务器已配置插件 `plugin_file_roots` 授权，19 个插件已发布至官方市场 1.1.x。当前状态见 [V3.1 交付索引](../README.md) 与 [能力补齐与覆盖报告](../phase1/capability-gap-report.md)。

## A. 已存在且可直接复用（官方 Provider，无需新建）

| Provider 插件 | 版本 | 提供 capability | 底层 Host API | 状态 |
|---|---|---|---|---|
| `core.container-service` | 1.0.0 | `container.read`@1.0.0, `container.control`@1.0.0, `container.create`@1.0.0 | container.runtime | installed / tested |
| `core.database-service` | 1.0.0 | `database.read`@1.0.0, `database.manage`@1.0.0 | database.client | installed / tested |
| `core.user-service` | 1.0.0 | `system.user.read`@1.0.0, `system.user.write`@1.0.0, `system.group.read`@1.0.0, `system.group.write`@1.0.0 | system.account.read, system.account.write | installed / tested |
| `core.backup-service` | 1.0.0 | `backup.stream`@1.0.0, `backup.archive`@1.0.0, `backup.copy`@1.0.0, `backup.hash`@1.0.0, `backup.transfer`@1.0.0 | filesystem.stream, filesystem.archive, filesystem.copy, filesystem.hash, filesystem.transfer | installed / tested |

## B. 仅用当前 Core 原语及 provider:true capability 可新建的 Provider

- **无**。当前 Core `sdk/host-api.schema.json` 只有上表 14 个 capability 标记 `provider: true`，且已由 4 个官方 Provider 插件全部提供。没有可合法新建并导出的 Provider capability，因此 Phase 1 不新增 Provider 插件（不伪造 capability）。

## C. 缺少底层 Host 原语或 Schema 未允许导出（不可实现 / 降级）

| 缺口 | 影响插件 | 现状/降级 |
|---|---|---|
| WebSSH PTY/SSH session、远程命令执行 | 插件 1 WebSSH | Core 无 PTY / ssh.session / 终端 websocket 原语；不以 Shell/子进程/Socket 伪造。降级为 `server.ssh-hosts`（仅维护非敏感 SSH 主机清单与跳转信息）。详见 `docs/plugin-reports/webssh-feasibility.md` |
| `logs.read`（结构化日志查询） | 插件 17 日志中心 | Core 返回 `UNSUPPORTED: 不支持的插件能力: logs.read`；UI 明确横幅提示能力不可用，降级为具备授权文件根时浏览 `/var/log` 等授权目录（本测试未授权文件根时返回 `CAPABILITY_DENIED`） |
| `web.server.*` / `tls.cert.*` / `dns.record.*` / `system.firewall.*` Provider 组合 | 网站/SSL/DNS/防火墙等 | Core 没有对应 `provider:true` 能力；当前使用既有核心原语（`filesystem.*`、`system.service.*`、`system.firewall.read/apply`、`package.*`）并在各自文档说明“文件编辑不等于配置校验/重载” |
| 文件系统根授权（测试服务器未配置插件 file roots） | 日志中心、网站管理、证书、反向代理、Git 部署、备份 | Core 返回 `CAPABILITY_DENIED: 当前插件未获得文件系统根目录授权`；插件按错误原样提示，不绕过授权 |
| 容器运行时（测试机为 podman 5.8.5，无 Docker 守护进程） | Docker 管理 / 应用商店 | 通过 `core.container-service` 探测到 `podman`，在界面/报告如实显示实际 runtime，不谎称 Docker |
