# 20 个业务插件 → Provider capability 依赖矩阵（Phase 0）

> 状态说明（2026-12-30 更新）：本文件为 Phase 0/2/3 阶段历史基线；WebSSH 已由核心 `ssh.session` + `server.ssh-hosts` WebSSH 终端完整实现，`monitor.log-center` 已接入核心 `logs.read`，测试服务器已配置插件 `plugin_file_roots` 授权，19 个插件已发布至官方市场 1.1.x。当前状态见 [V3.1 交付索引](../README.md) 与 [能力补齐与覆盖报告](../phase1/capability-gap-report.md)。

> 说明：`requires` 列是必须通过官方 Provider 路由的能力（含最低版本）；`其他 Core capabilities` 是直接消费的 Core Host API 原语，不是 Provider。插件 1（WebSSH）诚实降级，不提供终端/命令执行。

| 指南编号与插件 | 实现插件 ID / 路径 | 版本 | Provider requires（最低版本） | 其他 Core capabilities | 真实集成/降级结论 |
|---|---|---|---|---|---|
| 插件 2：SSH 主机管理（并承接插件 1 WebSSH 的诚实降级） | `server.ssh-hosts`<br>`plugins/system/ssh-hosts` | 1.0.0 | — | — | 0 capability；KV 主机清单。WebSSH #1 不可实现（无 PTY/SSH session），由本插件清单页降级。真实安装+`list` 通过。 |
| 插件 3：服务管理增强 | `server.service-manager`<br>`plugins/system/service-manager` | 1.0.0 | — | `system.service.read`, `system.service.control`, `system.capabilities.read` | 真实安装+`list_services`/`capabilities` 通过（测试机 116 个 systemd unit）。 |
| 插件 4：网站管理 | `web.site-manager`<br>`plugins/web/site-manager` | 1.0.0 | — | `filesystem.list`, `filesystem.stat`, `filesystem.read`, `filesystem.write`, `filesystem.mkdir`, `filesystem.delete`, `filesystem.rename`, `system.service.read`, `system.service.control` | 真实安装+`list_sites` 通过；文件/服务操作受 file roots 与权限约束。 |
| 插件 5：SSL 证书管理 | `web.ssl-manager`<br>`plugins/web/ssl-manager` | 1.0.0 | — | `filesystem.list`, `filesystem.stat`, `filesystem.read`, `filesystem.write` | 真实安装+`list_records` 通过；证书文件读写依赖授权文件根。 |
| 插件 6：PHP 多版本管理 | `web.php-manager`<br>`plugins/web/php-manager` | 1.0.0 | — | `package.query`, `package.install`, `system.service.read`, `system.service.control`, `filesystem.list`, `filesystem.stat`, `filesystem.read`, `filesystem.write` | 真实安装+`package_managers`（dnf/yum）与 `list_services` 通过；本机 `package.install=false`，安装路径会诚实报不支持/权限错误。 |
| 插件 7：DNS 管理 | `network.dns-manager`<br>`plugins/network/dns-manager` | 1.0.0 | — | `tasks.read` | 真实安装+`list_accounts` 通过；Cloudflare 调用走 `panel.http.request`，不存密钥明文。 |
| 插件 8：MySQL / MariaDB 管理 | `database.mysql-manager`<br>`plugins/database/mysql-manager` | 1.0.0 | `database.read` >= 1.0.0 [core.database-service]<br>`database.manage` >= 1.0.0 [core.database-service] | `database.read`, `database.manage` | 真实安装+`list_engines` 通过（通过 core.database-service，检测到 mariadb/mysql 客户端）。 |
| 插件 9：PostgreSQL 管理 | `database.postgres-manager`<br>`plugins/database/postgres-manager` | 1.0.0 | `database.read` >= 1.0.0 [core.database-service]<br>`database.manage` >= 1.0.0 [core.database-service] | `database.read`, `database.manage` | 真实安装+`list_engines` 通过（与 MySQL 共用 database.read/manage 契约）。 |
| 插件 10：Redis 管理 | `database.redis-manager`<br>`plugins/database/redis-manager` | 1.0.0 | — | `system.service.read`, `system.service.control` | 真实安装+`list_services` 通过；无 redis Provider，仅用 service 原语做服务管理降级。 |
| 插件 11：Docker 管理（runtime 由 Core Provider 探测，本测试机为 podman） | `containers.manager`<br>`plugins/containers/manager` | 1.0.0 | `container.read` >= 1.0.0 [core.container-service]<br>`container.control` >= 1.0.0 [core.container-service]<br>`container.create` >= 1.0.0 [core.container-service] | `container.read`, `container.control`, `container.create` | 真实安装+`status` 通过（Runtime: podman 5.8.5）；通过 core.container-service 完整契约。 |
| 插件 12：应用商店 / 一键部署 | `containers.app-store`<br>`plugins/containers/app-store` | 1.0.0 | `container.read` >= 1.0.0 [core.container-service]<br>`container.control` >= 1.0.0 [core.container-service]<br>`container.create` >= 1.0.0 [core.container-service] | `container.read`, `container.control`, `container.create` | 真实安装+`status`/`list_records` 通过（podman）；模板化部署，不存密码/env。 |
| 插件 13：Git 项目部署 | `deploy.git-deployer`<br>`plugins/deploy/git-deployer` | 1.0.0 | `backup.stream` >= 1.0.0 [core.backup-service]<br>`backup.archive` >= 1.0.0 [core.backup-service]<br>`backup.hash` >= 1.0.0 [core.backup-service] | `filesystem.stat`, `filesystem.mkdir`, `filesystem.delete`, `backup.stream`, `backup.archive`, `backup.hash` | 真实安装+`list_projects` 通过；归档下载→backup.stream→backup.hash→backup.archive→filesystem.delete 链路，文件操作受 file roots 限制。 |
| 插件 14：防火墙管理 | `security.firewall-manager`<br>`plugins/security/firewall-manager` | 1.0.0 | — | `system.firewall.read`, `system.firewall.apply` | 真实安装+`status` 通过（nftables, enabled=true, 63 rules）；APPLY 确认/120s 回滚机制，只在明确确认后应用。 |
| 插件 15：入侵防护 | `security.intrusion-guard`<br>`plugins/security/intrusion-guard` | 1.0.0 | — | `system.process.read`, `system.service.read`, `system.firewall.read`, `system.firewall.apply`, `tasks.read` | 真实安装+`scan_processes`(124 进程/2 findings)、`scan_services`(116 服务/40 槽 findings)、`scan_firewall`(nftables/63 rules/0 findings) 通过。 |
| 插件 16：服务器监控增强 | `monitor.metrics-center`<br>`plugins/monitor/metrics-center` | 1.0.0 | — | `system.metrics.read`, `system.disk.read`, `system.process.read`, `system.network.read`, `tasks.read` | 真实安装+`scan_disks`(1 盘)、`sample_now`、`get_state` 通过（KV 环 120 点、阈值告警）。 |
| 插件 17：日志中心 | `monitor.log-center`<br>`plugins/monitor/log-center` | 1.0.0 | — | `logs.read`, `filesystem.list`, `filesystem.stat`, `filesystem.read` | 真实安装+`list_logs` 返回 `UNSUPPORTED: 不支持的插件能力: logs.read`（诚实降级横幅）；`list_dir` 返回 `CAPABILITY_DENIED`（未授权 file roots），未绕过。 |
| 插件 18：备份管理增强 | `files.backup-manager`<br>`plugins/files/backup-manager` | 1.0.0 | `backup.stream` >= 1.0.0 [core.backup-service]<br>`backup.archive` >= 1.0.0 [core.backup-service]<br>`backup.transfer` >= 1.0.0 [core.backup-service]<br>`backup.copy` >= 1.0.0 [core.backup-service]<br>`backup.hash` >= 1.0.0 [core.backup-service] | `backup.stream`, `backup.archive`, `backup.transfer`, `backup.copy`, `backup.hash`, `tasks.read` | 真实安装+`get_data` 通过；`hash_path` 返回 `CAPABILITY_DENIED`（未授权 file roots），按权限提示。5 个 backup Provider capability 全覆盖。 |
| 插件 19：FTP / SFTP 管理 | `system.ftp-sftp-manager`<br>`plugins/system/ftp-sftp-manager` | 1.0.0 | `system.user.read` >= 1.0.0 [core.user-service]<br>`system.user.write` >= 1.0.0 [core.user-service]<br>`system.group.read` >= 1.0.0 [core.user-service]<br>`system.group.write` >= 1.0.0 [core.user-service] | `system.user.read`, `system.user.write`, `system.group.read`, `system.group.write` | 真实安装+`list_users`(26 用户)/`list_groups`(46 组) 通过（通过 core.user-service 真实系统账号）。 |
| 插件 20：反向代理管理 | `web.reverse-proxy`<br>`plugins/web/reverse-proxy` | 1.0.0 | — | `filesystem.list`, `filesystem.stat`, `filesystem.read`, `filesystem.write`, `system.service.read`, `system.service.control` | 真实安装+`services_list`(116 服务)/`list_sites` 通过；文件编辑需显式 SAVE 且不自动 reload。 |
| 插件 1：WebSSH 网页 SSH 终端 | **未实现（不可实现）** | — | — | — | 见 `docs/plugin-reports/webssh-feasibility.md`；降级至 `server.ssh-hosts`，不提供伪终端/远程执行。 |

## 统计

- 指南 20 项：**19 项交付业务插件**，1 项（WebSSH）提供可行性结论并诚实降级。
- 独立 Provider capability 依赖插件：7 个（mysql / postgres / containers.manager / containers.app-store / git-deployer / backup-manager / ftp-sftp-manager）。
- 无 Provider 依赖、仅用 Core 原语插件：11 个。
- 全部 19 个插件 `provides` 为空；所有 `requires` 均指向已冻结的官方 Provider capability `1.0.0`。
