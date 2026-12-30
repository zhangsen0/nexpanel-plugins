# Integration Acceptance Report（复查/修复后）

> 状态说明（2026-12-30 更新）：本文件为 Phase 0/2/3 阶段历史基线；WebSSH 已由核心 `ssh.session` + `server.ssh-hosts` WebSSH 终端完整实现，`monitor.log-center` 已接入核心 `logs.read`，测试服务器已配置插件 `plugin_file_roots` 授权，19 个插件已发布至官方市场 1.1.x。当前状态见 [V3.1 交付索引](../README.md) 与 [能力补齐与覆盖报告](../phase1/capability-gap-report.md)。

- 复查日期：2026-12-30
- 测试环境：`62.234.222.223`，CentOS 9，linux/amd64，NexPanel 核心 `0.1.0`（部署修复后的 `paneld`，旧二进制备份为 `/usr/local/bin/paneld.bak.20261230`）
- 核心修复提交：`nexpanel` `262f870 Fix plugin module cache eviction deadlock and same-version reinstall`
- 插件仓库：本轮修复 UI JS 语法、补充市场分类，19 个插件已发布官方市场 `1.0.0`（官方 market HEAD `372d56f` 及后续文档提交）；测试市场 `https://github.com/zhangsen0/nexpanel-test-market` 提交 `035a2f3` 仅用于 1.0.1 升级测试，已从测试服务器源列表移除

## 验收模板字段

- Plugin Count: 19 个业务插件（指南插件 2–20）；指南插件 1 WebSSH 经能力审查确认不可实现，诚实降级为 `server.ssh-hosts`（不提供伪终端/远程执行）
- Provider Count: 4 个官方 Provider（`core.container-service`、`core.database-service`、`core.user-service`、`core.backup-service`，均 `1.0.0`）；本轮无新增 Provider，14 个 `provider:true` capability 契约未变
- Dependency DAG Valid: **YES**（19 个 Consumer 仅依赖官方 Provider capability 1.0.0 或 Core 原语；Provider 无相互依赖；无环）
- Install / Upgrade / Uninstall Tests: **全部 19/19 在真实测试服务器通过**
  - 安装：市场签名验证 `signature_verified=true`，`POST /api/v1/market/plugins/{id}/install` 19/19 成功（1.0.0）。
  - 禁用/启用：19/19 `disable` 成功 → 调用被禁用插件返回 `422 PLUGIN_INCOMPATIBLE: 插件当前未启用`；19/19 `enable` 成功，恢复 ACTIVE。
  - 升级：测试市场提供 1.0.1 包，19/19 `POST /api/v1/plugins/{id}/update {"version":"1.0.1","approve_all":true}` 成功，全部 ACTIVE@1.0.1；升级后 19/19 关键入口调用成功（其中 `logs.read` 按预期返回 `501 UNSUPPORTED`）。
  - 回滚：19/19 `POST /api/v1/plugins/{id}/rollback` 成功回到 1.0.0 ACTIVE；回滚后 19/19 关键入口调用成功。
  - 卸载/重装：19/19 `uninstall` 成功 → 调用返回 `404 NOT_FOUND: 插件不存在` → 19/19 同版本 1.0.0 `install` 成功（修复后无需手工清目录）→ 19/19 关键入口调用成功；最终 28 个插件全部 ACTIVE（9 官方 + 19 业务）。
- Provider Chain Tests:
  - `database.mysql-manager.list_engines` / `database.postgres-manager.list_engines` → 通过 `core.database-service` 返回 2 个客户端（mariadb/mysql），真实路由成功。
  - `containers.manager.status` / `containers.app-store.status` → 通过 `core.container-service` 返回 `{"runtime":"podman","version":"5.8.5","path":"/usr/bin/podman"}`（真实 runtime 为 podman，未谎称 Docker）。
  - `system.ftp-sftp-manager.list_users` / `list_groups` → 通过 `core.user-service` 返回 26 个 OS 用户、46 个 OS 组。
  - `files.backup-manager.get_data` 成功；`hash_path` 在未授权 file roots 时返回 `CAPABILITY_DENIED`（Core 权限边界生效，Provider 未扩大授权）。
  - `deploy.git-deployer` 安装、升级、回滚、卸载重装与 `list_projects` 调用成功；真实文件链路需 file roots 授权（测试机未授权，未宣称通过）。
- Permission / Identity / File-root Tests:
  - 未授权 file roots：`monitor.log-center.list_dir /var/log` 与 `files.backup-manager.hash_path /etc/hostname` 返回 `CAPABILITY_DENIED: 当前插件未获得文件系统根目录授权`。
  - 能力不支持：`monitor.log-center.list_logs` 返回 `501 UNSUPPORTED: 不支持的插件能力: logs.read`。
  - 禁用插件调用：`PLUGIN_INCOMPATIBLE`；未安装插件调用：`NOT_FOUND`。
  - 身份/审计：调用均通过带登录会话与 CSRF 的正式 `/api/v1/plugins/{id}/invoke/{method}` 路由；未使用 Shell/子进程/Socket/任意网络绕过。
  - 高风险操作：未在测试机执行 `firewall-manager.apply_rules`、`intrusion-guard.apply_firewall`、容器 run/control、用户写操作，避免影响测试服务器；这些路径通过 devhost/静态审查，未宣称真机执行。
- Long-running Job Tests: devhost 验证 `run_patrol`、`sample_job`/`enqueue_sample` 等 job handler；测试服务器未执行真实后台 job 等待/取消回归。
- Partial Failure / Recovery Tests: 通过未授权 file roots、`logs.read` UNSUPPORTED、禁用/卸载状态调用验证诚实失败路径；升级/回滚/卸载重装 19/19 通过。
- Platform Matrix: 真机验证 linux/amd64 / CentOS 9（systemd、firewalld/nftables、podman、dnf）；linux/arm64、其他发行版、windows/amd64 仅 manifest 声明，未执行真机矩阵。
- Low-memory Resource Tests: 未执行极小内存 VPS 压测与并发资源释放曲线。
- Full Repository Check Result:
  - 核心：`go test ./...` PASS、`go test -race ./internal/plugin/manager/...` PASS、`go vet ./...` PASS、`./bin/paneld --self-test` PASS（`{"ok":true,...}`）。
  - 插件：`./scripts/check-all.sh` PASS（全部插件 `plugin test` / `plugin build`、ID 校验、`node --check` 全部 UI JS 语法通过）；`python3 scripts/validate_market.py` PASS（官方市场 31 plugins）；19/19 GitHub Release 工作流与 Publish 市场签名工作流全部 success。
- Unsupported Features and Degradations:
  - 插件 1 WebSSH 不可实现（Core 仍无 PTY/SSH session 原语），降级为 `server.ssh-hosts`；详见 `docs/plugin-reports/webssh-feasibility.md`。
  - 日志中心 `logs.read` 返回 UNSUPPORTED，降级为授权文件根浏览；测试机未授权文件根。
  - Redis 仅 service 级降级；PHP 安装受本机 `package.install=false` 限制；网站/反向代理/SSL/Git/备份文件操作需 file roots 授权且不谎称配置校验或传输完成。
  - 全部缺口见 `../phase1/capability-gap-report.md`。
- Core files changed: **YES（仅经用户授权的最小核心缺陷修复，共 1 个源文件 + 1 个回归测试文件；未改 Host API Schema / Provider 契约 / 内置插件）**
  - `internal/plugin/manager/manager.go`：安装时不再写入 `m.modules[id]=nil`（改为删除缓存）；`evictLocked` 清理 nil 缓存、保护 `evict<=0`，修复 `ids[:len(ids)-maxCache]` 负切片 panic；`ensureModule` 在写锁内使用 `defer Unlock` 并二次检查缓存；卸载保留文件后同版本重装时替换陈旧代码目录。
  - `internal/plugin/manager/manager_regression_test.go`：新增 3 个回归测试（nil 缓存淘汰、18 插件安装后连续调用跨淘汰、卸载后同版本重装）。
- 本轮另修复的插件缺陷：
  - `plugins/web/site-manager/ui/main.js`：`card.appendChild(U.table(...))` 缺失闭合括号导致 JS 语法错误，已修复。
  - `plugins/security/intrusion-guard/ui/main.js`：按钮回调中 `enqueuePatrol(\"\", false)` 非法转义导致 JS 语法错误，已改为 `enqueuePatrol("", false)`。
  - 上述两插件重新构建 1.0.0 包并重新部署到测试服务器；`node --check` 与 `./scripts/check-all.sh` 全部通过。
- Gate 3: **PASS（受限范围，2026-12-30 复查）**；后续官方市场发布 Gate 4 通过，见 Phase 4。
  - 依赖链 19/19 真实安装、禁用/启用、升级到 1.0.1、回滚到 1.0.0、卸载、同版本重装、再次调用全部通过；DAG 无环；权限拒绝/能力降级/禁用/未安装错误路径验证通过；WebSSH 等不可实现能力均有诚实降级说明；核心仅做用户授权的最小 bug 修复（未改契约）。
  - 仍需注意的未覆盖项：WebSSH 未实现（规划降级）；未执行跨发行版/架构与极小内存矩阵；未执行浏览器 UI 自动化 E2E（仅做 JS 语法检查与静态/接口验证）。官方市场正式签名发布已完成（Phase 4 Gate 4 PASS）。
