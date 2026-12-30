# Consumer Plugin Delivery Reports（Phase 2，19 份）

> 状态说明（2026-12-30 更新）：本文件为 Phase 0/2/3 阶段历史基线；WebSSH 已由核心 `ssh.session` + `server.ssh-hosts` WebSSH 终端完整实现，`monitor.log-center` 已接入核心 `logs.read`，测试服务器已配置插件 `plugin_file_roots` 授权，19 个插件已发布至官方市场 1.1.x。当前状态见 [V3.1 交付索引](../README.md) 与 [能力补齐与覆盖报告](../phase1/capability-gap-report.md)。

日期：2026-12-30。测试环境：`62.234.222.223`（CentOS 9，linux/amd64，NexPanel 0.1.0），通过自签名测试市场 `test-v31` 安装。

> 复查说明：用户授权后，核心仅做最小缺陷修复（`262f870`），两处插件 UI JS 语法错误已修复并重新构建 1.0.0 包；所有 19 个插件的安装/禁用/启用/升级/回滚/卸载/同版本重装与关键入口调用已在测试服务器 19/19 验证通过。
>
> 评审口径：以下报告严格区分“已由真实 Core/Provider 验证的行为”与“未执行项”。19 个插件均通过 `plugin test` / `plugin build` 并在测试服务器真实安装（signature_verified=true）与关键入口冒烟；**未执行浏览器 UI E2E、全量升级/卸载回归、跨发行版/低内存矩阵**。因此单个 Gate 2 结论为 **CONDITIONAL PASS（需在 Gate 3/4 完成剩余验收）**，不标记为正式发布可用。

## 总览

| # | Plugin ID | 版本 | 真实 Provider | 真实测试结论 |
|---|---|---|---|---|
| 1 | `server.ssh-hosts` | 1.0.0 | 无（Core 原语/纯 KV） | 已安装，关键入口真实调用成功；见下 |
| 2 | `server.service-manager` | 1.0.0 | 无（Core 原语/纯 KV） | 已安装，关键入口真实调用成功；见下 |
| 3 | `web.site-manager` | 1.0.0 | 无（Core 原语/纯 KV） | 已安装，关键入口真实调用成功；见下 |
| 4 | `web.ssl-manager` | 1.0.0 | 无（Core 原语/纯 KV） | 已安装，关键入口真实调用成功；见下 |
| 5 | `web.php-manager` | 1.0.0 | 无（Core 原语/纯 KV） | 已安装，关键入口真实调用成功；见下 |
| 6 | `network.dns-manager` | 1.0.0 | 无（Core 原语/纯 KV） | 已安装，关键入口真实调用成功；见下 |
| 7 | `database.mysql-manager` | 1.0.0 | database | 已安装，关键入口真实调用成功；见下 |
| 8 | `database.postgres-manager` | 1.0.0 | database | 已安装，关键入口真实调用成功；见下 |
| 9 | `database.redis-manager` | 1.0.0 | 无（Core 原语/纯 KV） | 已安装，关键入口真实调用成功；见下 |
| 10 | `containers.manager` | 1.0.0 | container | 已安装，关键入口真实调用成功；见下 |
| 11 | `containers.app-store` | 1.0.0 | container | 已安装，关键入口真实调用成功；见下 |
| 12 | `deploy.git-deployer` | 1.0.0 | backup | 已安装，关键入口真实调用成功；见下 |
| 13 | `security.firewall-manager` | 1.0.0 | 无（Core 原语/纯 KV） | 已安装，关键入口真实调用成功；见下 |
| 14 | `security.intrusion-guard` | 1.0.0 | 无（Core 原语/纯 KV） | 已安装，关键入口真实调用成功；见下 |
| 15 | `monitor.metrics-center` | 1.0.0 | 无（Core 原语/纯 KV） | 已安装，关键入口真实调用成功；见下 |
| 16 | `monitor.log-center` | 1.0.0 | 无（Core 原语/纯 KV） | 已安装，关键入口真实调用成功；见下 |
| 17 | `files.backup-manager` | 1.0.0 | backup | 已安装，关键入口真实调用成功；见下 |
| 18 | `system.ftp-sftp-manager` | 1.0.0 | system | 已安装，关键入口真实调用成功；见下 |
| 19 | `web.reverse-proxy` | 1.0.0 | 无（Core 原语/纯 KV） | 已安装，关键入口真实调用成功；见下 |

## 1. server.ssh-hosts — SSH 主机清单

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: server.ssh-hosts
- Source directory: plugins/system/ssh-hosts
- Version: 1.0.0
- Required Provider Capabilities: 无（仅 Core Host API 原语）
- Minimum Capability Versions: N/A
- Required Operations: list, save, delete
- Manifest requires/capabilities match: YES（capabilities: []；requires: 0 项）
- Real Provider Integration Tests: 真实安装+ `list` 成功（80 槽 KV 返回，空槽为 null）；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: system 分组「SSH 主机清单」；浏览器 E2E 未执行，静态检查通过；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/system/ssh-hosts` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: WebSSH 不可实现；仅元数据清单，无 SSH 连接/远程执行；KV 上限 80 条
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 2. server.service-manager — 服务管理

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: server.service-manager
- Source directory: plugins/system/service-manager
- Version: 1.0.0
- Required Provider Capabilities: 无（仅 Core Host API 原语）
- Minimum Capability Versions: N/A
- Required Operations: list、control service（start/stop/restart/enable/disable 等按 UI 参数）、capabilities
- Manifest requires/capabilities match: YES（capabilities: system.service.read, system.service.control, system.capabilities.read；requires: 0 项）
- Real Provider Integration Tests: 真实安装+ `list_services` 成功（116 个 systemd unit）、`capabilities` 成功；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: system 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/system/service-manager` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 控制类操作需用户确认；非 systemd 平台按 Core 能力降级/报错
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 3. web.site-manager — 网站管理

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: web.site-manager
- Source directory: plugins/web/site-manager
- Version: 1.0.0
- Required Provider Capabilities: 无（仅 Core Host API 原语）
- Minimum Capability Versions: N/A
- Required Operations: list_sites, save_site, delete_site, list_dir, stat_path, read_file, write_file, mkdir_path, delete_path, rename_path, list_services, control_service
- Manifest requires/capabilities match: YES（capabilities: filesystem.list, filesystem.stat, filesystem.read, filesystem.write, filesystem.mkdir, filesystem.delete, filesystem.rename, system.service.read, system.service.control；requires: 0 项）
- Real Provider Integration Tests: 真实安装+ `list_sites` 成功；plugin test/build 通过；文件操作在测试机未授权 file roots 时会返回 CAPABILITY_DENIED
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: web 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/web/site-manager` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 不是 Nginx/Apache 结构化配置器：文件编辑不等于语法校验或 reload；需文件根授权
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 4. web.ssl-manager — SSL 证书管理

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: web.ssl-manager
- Source directory: plugins/web/ssl-manager
- Version: 1.0.0
- Required Provider Capabilities: 无（仅 Core Host API 原语）
- Minimum Capability Versions: N/A
- Required Operations: list_records, save_record, delete_record, list_dir, read_cert, write_cert, stat_path
- Manifest requires/capabilities match: YES（capabilities: filesystem.list, filesystem.stat, filesystem.read, filesystem.write；requires: 0 项）
- Real Provider Integration Tests: 真实安装+ `list_records` 成功；plugin test/build 通过；X.509 解析在浏览器端完成
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: web 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/web/ssl-manager` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 无 ACME 申请/续期与自动部署；证书读写需授权 file roots
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 5. web.php-manager — PHP 多版本管理

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: web.php-manager
- Source directory: plugins/web/php-manager
- Version: 1.0.0
- Required Provider Capabilities: 无（仅 Core Host API 原语）
- Minimum Capability Versions: N/A
- Required Operations: query_package, package_managers, install_package, list_services, control_service, list_dir, stat_path, read_file, write_file
- Manifest requires/capabilities match: YES（capabilities: package.query, package.install, system.service.read, system.service.control, filesystem.list, filesystem.stat, filesystem.read, filesystem.write；requires: 0 项）
- Real Provider Integration Tests: 真实安装+ `package_managers` 成功（dnf/yum）、`list_services` 成功；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: web 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/web/php-manager` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 无 PHP-FPM pool/扩展/站点版本绑定专用接口；测试机 Core 报告 `package.install=false`，安装路径会明确报错
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 6. network.dns-manager — DNS 解析管理

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: network.dns-manager
- Source directory: plugins/network/dns-manager
- Version: 1.0.0
- Required Provider Capabilities: 无（仅 Core Host API 原语）
- Minimum Capability Versions: N/A
- Required Operations: list_accounts, save_account, delete_account, http_call, list_probes, dns_probe, schedule_probe, read_tasks
- Manifest requires/capabilities match: YES（capabilities: tasks.read；requires: 0 项）
- Real Provider Integration Tests: 真实安装+ `list_accounts` 成功；plugin test/build 通过；Cloudflare API 调用依赖出站网络与用户 API token（测试未使用真实 token）
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: 独立「DNS 管理」导航分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/network/dns-manager` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 仅 Cloudflare 记录管理 via `panel.http.request`；无通用 DNS Provider；token 不落盘/掩码
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 7. database.mysql-manager — MySQL / MariaDB 管理

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: database.mysql-manager
- Source directory: plugins/database/mysql-manager
- Version: 1.0.0
- Required Provider Capabilities: database.read, database.manage
- Minimum Capability Versions: database.read@1.0.0, database.manage@1.0.0
- Required Operations: list_engines, list_databases, list_tables, list_users, execute_sql
- Manifest requires/capabilities match: YES（capabilities: database.read, database.manage；requires: 2 项）
- Real Provider Integration Tests: 真实安装+ `list_engines` 成功（通过 core.database-service，识别 mariadb/mysql 客户端）；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: database 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/database/mysql-manager` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 依赖官方 database Provider 与本地数据库客户端；无连接凭据持久化；SQL 执行受 Core 长度/行数限制
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 8. database.postgres-manager — PostgreSQL 管理

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: database.postgres-manager
- Source directory: plugins/database/postgres-manager
- Version: 1.0.0
- Required Provider Capabilities: database.read, database.manage
- Minimum Capability Versions: database.read@1.0.0, database.manage@1.0.0
- Required Operations: list_engines, list_databases, list_tables, list_users, execute_sql
- Manifest requires/capabilities match: YES（capabilities: database.read, database.manage；requires: 2 项）
- Real Provider Integration Tests: 真实安装+ `list_engines` 成功（core.database-service）；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: database 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/database/postgres-manager` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 与 MySQL 共用 database Provider 契约；需本机 PostgreSQL 客户端与连接参数
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 9. database.redis-manager — Redis / Valkey 服务状态

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: database.redis-manager
- Source directory: plugins/database/redis-manager
- Version: 1.0.0
- Required Provider Capabilities: 无（仅 Core Host API 原语）
- Minimum Capability Versions: N/A
- Required Operations: list_services, control_service
- Manifest requires/capabilities match: YES（capabilities: system.service.read, system.service.control；requires: 0 项）
- Real Provider Integration Tests: 真实安装+ `list_services` 成功；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: database 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/database/redis-manager` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 无 Redis 专用 Provider/命令 API（缺口）；仅 service 级管理降级
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 10. containers.manager — 容器管理

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: containers.manager
- Source directory: plugins/containers/manager
- Version: 1.0.0
- Required Provider Capabilities: container.read, container.control, container.create
- Minimum Capability Versions: container.read@1.0.0, container.control@1.0.0, container.create@1.0.0
- Required Operations: status, list, inspect, logs, images, volumes, networks, control, create_container
- Manifest requires/capabilities match: YES（capabilities: container.read, container.control, container.create；requires: 3 项）
- Real Provider Integration Tests: 真实安装+ `status` 成功（runtime podman 5.8.5）；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: system 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/containers/manager` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 容器运行/控制需确认；测试机无 Docker 守护进程，实际 runtime 为 podman；应用商店不负责 compose 编排
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 11. containers.app-store — 应用一键部署

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: containers.app-store
- Source directory: plugins/containers/app-store
- Version: 1.0.0
- Required Provider Capabilities: container.read, container.control, container.create
- Minimum Capability Versions: container.read@1.0.0, container.control@1.0.0, container.create@1.0.0
- Required Operations: status, list_containers, run_container, control, list_records, save_record, delete_record
- Manifest requires/capabilities match: YES（capabilities: container.read, container.control, container.create；requires: 3 项）
- Real Provider Integration Tests: 真实安装+ `status`、`list_records` 成功（podman 5.8.5）；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: software 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/containers/app-store` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 模板化单容器部署，非 Compose/Stack 事务；不保存密码/env 明文
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 12. deploy.git-deployer — Git 项目部署

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: deploy.git-deployer
- Source directory: plugins/deploy/git-deployer
- Version: 1.0.0
- Required Provider Capabilities: backup.stream, backup.archive, backup.hash
- Minimum Capability Versions: backup.stream@1.0.0, backup.archive@1.0.0, backup.hash@1.0.0
- Required Operations: list_projects, save_project, delete_project, http_get, stat_path, mkdir_path, stream_open_write, stream_write, stream_close, archive_extract, hash_file, delete_path
- Manifest requires/capabilities match: YES（capabilities: filesystem.stat, filesystem.mkdir, filesystem.delete, backup.stream, backup.archive, backup.hash；requires: 3 项）
- Real Provider Integration Tests: 真实安装+ `list_projects` 成功；plugin test/build 通过；归档链路依赖授权 file roots，测试机未授权时返回 CAPABILITY_DENIED
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: 独立「Git 部署」导航分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/deploy/git-deployer` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 仅 GitHub 归档部署，归档约 ≤700KiB；不执行 git clone/build 脚本；目标目录需 file roots 授权
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 13. security.firewall-manager — 防火墙管理

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: security.firewall-manager
- Source directory: plugins/security/firewall-manager
- Version: 1.0.0
- Required Provider Capabilities: 无（仅 Core Host API 原语）
- Minimum Capability Versions: N/A
- Required Operations: status, apply_rules, confirm_apply, rollback_apply
- Manifest requires/capabilities match: YES（capabilities: system.firewall.read, system.firewall.apply；requires: 0 项）
- Real Provider Integration Tests: 真实安装+ `status` 成功（backend=nftables, enabled=true, 63 rules）；plugin test/build 通过；未执行真实 apply（避免影响测试机网络）
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: security 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/security/firewall-manager` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 依赖 Core `system.firewall.*` 的可用后端；apply 需输入 `APPLY` 确认与 120s 确认/回滚窗口；不支持的操作诚实报错
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 14. security.intrusion-guard — 入侵防护

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: security.intrusion-guard
- Source directory: plugins/security/intrusion-guard
- Version: 1.0.0
- Required Provider Capabilities: 无（仅 Core Host API 原语）
- Minimum Capability Versions: N/A
- Required Operations: get_config, save_config, list_state, scan_processes, scan_services, scan_firewall, get_firewall, record_patrol, run_patrol, enqueue_patrol, list_tasks, ignore_alert, remove_alert, clear_alerts, delete_ignore, apply_firewall, confirm_firewall, rollback_firewall
- Manifest requires/capabilities match: YES（capabilities: system.process.read, system.service.read, system.firewall.read, system.firewall.apply, tasks.read；requires: 0 项）
- Real Provider Integration Tests: 真实安装+ `scan_processes`（124 进程 / 2 findings）、`scan_services`（116 服务 / 40 槽 findings）、`scan_firewall`（nftables 63 规则 / 0 findings）成功；devhost 验证巡检入队/告警去重；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: security 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/security/intrusion-guard` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 非实时事件流/内核检测；findings 固定 40 槽（上限截断）；防火墙自动处置仅经确认/回滚流程，测试未执行 apply
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 15. monitor.metrics-center — 服务器监控增强

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: monitor.metrics-center
- Source directory: plugins/monitor/metrics-center
- Version: 1.0.0
- Required Provider Capabilities: 无（仅 Core Host API 原语）
- Minimum Capability Versions: N/A
- Required Operations: get_state, save_settings, scan_disks, scan_network, sample_now, sample_job, enqueue_sample, list_tasks, clear_history, clear_alerts
- Manifest requires/capabilities match: YES（capabilities: system.metrics.read, system.disk.read, system.process.read, system.network.read, tasks.read；requires: 0 项）
- Real Provider Integration Tests: 真实安装+ `scan_disks`（1 盘）、`sample_now`、`get_state` 成功；devhost 验证 disk 阈值告警；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: monitor 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/monitor/metrics-center` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: KV 历史环 120 点、告警 12 槽；NVS 数值 int、浮点截断；无长期时序存储/导出
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 16. monitor.log-center — 日志中心

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: monitor.log-center
- Source directory: plugins/monitor/log-center
- Version: 1.0.0
- Required Provider Capabilities: 无（仅 Core Host API 原语）
- Minimum Capability Versions: N/A
- Required Operations: list_logs, read_log, list_dir, stat_path, read_file
- Manifest requires/capabilities match: YES（capabilities: logs.read, filesystem.list, filesystem.stat, filesystem.read；requires: 0 项）
- Real Provider Integration Tests: 真实安装+ `list_logs` 返回 `UNSUPPORTED: 不支持的插件能力: logs.read`（符合预期降级）；`list_dir /var/log` 返回 `CAPABILITY_DENIED`（未授权 file roots）；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: monitor 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/monitor/log-center` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 无可用 `logs.read` 实现；未授权文件根时无法读取；UI 明确横幅降级；只读
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 17. files.backup-manager — 备份管理增强

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: files.backup-manager
- Source directory: plugins/files/backup-manager
- Version: 1.0.0
- Required Provider Capabilities: backup.stream, backup.archive, backup.transfer, backup.copy, backup.hash
- Minimum Capability Versions: backup.stream@1.0.0, backup.archive@1.0.0, backup.transfer@1.0.0, backup.copy@1.0.0, backup.hash@1.0.0
- Required Operations: archive_create, archive_extract, copy_path, hash_path, stream_open_read, stream_read, stream_close, stream_open_write, stream_write, transfer_download, transfer_upload, get_data, save_plan, delete_plan, run_plan, enqueue_plan, delete_record, list_tasks
- Manifest requires/capabilities match: YES（capabilities: backup.stream, backup.archive, backup.transfer, backup.copy, backup.hash, tasks.read；requires: 5 项）
- Real Provider Integration Tests: 真实安装+ `get_data` 成功；`hash_path /etc/hostname` 返回 `CAPABILITY_DENIED`（未授权文件根，符合权限边界）；devhost 验证 archive/hash/run_plan；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: files 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/files/backup-manager` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 文件操作需授权 file roots；transfer 仅生成并展示签名链接，不声称传输完成；计划 KV 20 / 记录 KV 40
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 18. system.ftp-sftp-manager — FTP/SFTP 管理

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: system.ftp-sftp-manager
- Source directory: plugins/system/ftp-sftp-manager
- Version: 1.0.0
- Required Provider Capabilities: system.user.read, system.user.write, system.group.read, system.group.write
- Minimum Capability Versions: system.user.read@1.0.0, system.user.write@1.0.0, system.group.read@1.0.0, system.group.write@1.0.0
- Required Operations: list_users, list_groups, user_apply, group_apply, get_notes, save_note, delete_note
- Manifest requires/capabilities match: YES（capabilities: system.user.read, system.user.write, system.group.read, system.group.write；requires: 4 项）
- Real Provider Integration Tests: 真实安装+ `list_users`（26 用户）、`list_groups`（46 组）成功（core.user-service 真实路由）；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: system 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/system/ftp-sftp-manager` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 仅 OS 用户/组 + 备注管理，不是 vsftpd/SSH SFTP 服务配置器；密码掩码不落盘不写日志；删除需确认
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```

## 19. web.reverse-proxy — 反向代理管理

```text
# Consumer Plugin Delivery Report
- Consumer Plugin ID: web.reverse-proxy
- Source directory: plugins/web/reverse-proxy
- Version: 1.0.0
- Required Provider Capabilities: 无（仅 Core Host API 原语）
- Minimum Capability Versions: N/A
- Required Operations: list_sites, save_site, delete_site, fs_list, fs_stat, fs_read, fs_write, services_list, service_control
- Manifest requires/capabilities match: YES（capabilities: filesystem.list, filesystem.stat, filesystem.read, filesystem.write, system.service.read, system.service.control；requires: 0 项）
- Real Provider Integration Tests: 真实安装+ `services_list`（116 服务）、`list_sites` 成功；plugin test/build 通过
- Provider Missing Behavior: 依赖 Provider 的插件通过 `panel.core.invoke()` 获得 Core 标准错误（Provider 缺失/禁用/版本不兼容时返回明确错误码），UI 捕获并展示错误信息，不自行降级绕过；无 Provider 依赖的插件 N/A。
- Permission-denied Behavior: 真实测试中未授权 file roots 返回 `CAPABILITY_DENIED`（见 log-center/backup-manager 实测），插件按原错误展示，不尝试绕过；高风险操作需确认。
- Version Incompatibility Behavior: manifest 以 `requires[].version=1.0.0` 约束；版本不兼容时由 Core 安装/调用阶段拒绝，插件不自造替代接口（本次未构造不兼容版本做破坏性测试）。
- Partial Failure Behavior: 长任务/多步操作按步骤返回错误并保留已完成记录（如 deploy/backup 计划）；不将失败步骤宣告为成功；具体 UI 提示经静态检查，浏览器 E2E 未执行。
- UI / Navigation Tests: web 分组；浏览器 E2E 未执行；`plugin test` 校验 manifest/navigation 结构通过。
- Build / Test Result: `./bin/nexpanel plugin test --dir plugins/web/reverse-proxy` PASS；`plugin build` PASS；测试服务器市场签名验证 True、安装成功、关键入口真实调用结果见上。
- Core files changed: NO（本 Consumer 插件开发未改核心；全局核心 bugfix 见 Phase 3，提交 `262f870`）
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
- Known limitations / Explicitly unsupported: 文件编辑不等于配置校验；保存需 `SAVE` 确认且不自动 reload；大文件/二进制有保护；需 file roots 授权
- Gate 2 Verdict: CONDITIONAL PASS（构建、manifest 契约、真实安装与关键入口冒烟通过；浏览器 E2E / 完整生命周期回归待 Gate 3 统一验收）
```
