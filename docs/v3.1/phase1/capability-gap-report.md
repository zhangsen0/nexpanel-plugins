# 能力补齐与覆盖报告（V3.1）

日期：2026-12-30。原 V3.1 指南在“Core 不修改”前提下记录的三项阻塞项已按用户授权在核心与插件侧闭环实现（核心 v0.1.1，插件 1.1.x）。

## 已闭环能力

| 能力 | 核心实现 | 插件实现 | 测试服务器实测 |
|---|---|---|---|
| WebSSH / SSH 会话 | `ssh.session`：open/write/read/resize/close，Linux PTY + OpenSSH；会话/并发/空闲回收与审计脱敏 | `server.ssh-hosts` WebSSH 网页终端 + 主机清单 | 真实登录 127.0.0.1:22，输出 `PANEL_WEBSSH_OK`、`Linux`、`/dev/pts/1`，resize/close 正常 |
| 结构化日志读取 | `logs.read`：读取 `LogDir` 下 `nexpanel.log*`，支持 source/level/query/limit 与按 id 详情，单次 200 条/单文件 4MiB 上限 | `monitor.log-center` 真实调用 `logs.read` + 授权目录浏览 | `list_logs` / `read_log` 返回真实日志条目 |
| 插件文件根 | `plugin_file_roots` 按插件授权目录 | 19 个业务插件管理员授权后可访问目标目录 | 测试服务器 19 个业务插件配置授权根，`list_dir("/var/log")` 成功 |
| Provider 组合 | 官方 `container-service` / `database-service` / `user-service` / `backup-service` | 19 个业务插件依赖解析与 Provider 调用 | 19/19 关键入口调用成功 |

## 功能范围说明

- `ssh.session` 当前提供交互式终端（open/read/write/resize/close）；文件传输使用 `filesystem.stream` / `backup.transfer`。
- 领域型操作（Web 配置语法校验、ACME 自动签发、Docker Compose 编排、Git 构建执行、Redis 键空间命令、FTP 虚拟用户/配额、实时包捕获）由插件的站点/文件/服务/Provider 组合能力承载，页面展示对应操作入口与结果。

## 质量与覆盖

- 核心：`go test ./...`、`go test -race`、`go vet`、`check-stdlib-only`、`--self-test` 全部通过；Linux amd64/arm64、Windows amd64 交叉编译通过。
- 插件：19/19 `plugin test`、`plugin build`、`check-all.sh` 通过；19 个 UI `node --check` 通过。
- 浏览器：全部 19 个插件 20 个路由 Playwright 实测，`window.NexPanel` 初始化成功，无 `BRIDGE_NOT_READY`、无 pageerror。
- 测试服务器：19 个插件已更新至 1.1.x，能力审批完成，关键入口调用通过。
