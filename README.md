# NexPanel Plugins（单仓库）

所有 NexPanel 插件源码集中维护在本仓库，包括：

- 官方插件（`core.*`）、示例插件（`example.*`）及后续官方市场插件源码；
- 官方市场的静态索引、插件记录、包签名和 schema（与源码同一仓库）。

核心仓库 [`nexpanel`](https://github.com/zhangsen0/nexpanel) 的生产二进制
**不嵌入任何插件实现**。面板安装/首次启动时会自动从官方市场安装缺失的
`core.*` 核心插件最新稳定版；之后所有插件都从官方市场升级、回滚和卸载，已安装
版本不随核心更新覆盖。核心仓库的 `builtin-plugins/` 仅是测试夹具快照，不随发布
二进制链接。插件源码的唯一事实来源是本仓库 `plugins/core/`。

官方市场元数据已合并进本仓库：根目录 `index.json`、`categories.json`、
`plugins/<plugin-id>.json`、`signatures/`、`schemas/` 和
`scripts/validate_market.py`。面板直接读取本仓库这些静态文件，不再需要独立的
`nexpanel-market` 仓库。

**插件开发者请先阅读：[插件开发手册](docs/PLUGIN_DEVELOPMENT_MANUAL.md)。** 该手册覆盖工具链、清单、NexScript、完整 Host API、UI、能力提供者、典型插件、测试和发布流程；不要求再阅读其他零散文档。

## 插件清单

| 插件 ID | 路径 | 类型 | 当前状态 |
|---|---|---|---|
| `core.dashboard` | `plugins/core/dashboard` | 官方 | 已发布 `1.0.0`（官方市场） |
| `core.file-manager` | `plugins/core/file-manager` | 官方 | 已发布 `1.0.0`（官方市场） |
| `core.process-manager` | `plugins/core/process-manager` | 官方 | 已发布 `1.0.0`（官方市场） |
| `core.task-center` | `plugins/core/task-center` | 官方 | 已发布 `1.0.0`（官方市场） |
| `core.plugin-center` | `plugins/core/plugin-center` | 官方 | 已发布 `1.0.0`（官方市场） |
| `core.container-service` | `plugins/core/container-service` | 官方服务提供者 | 已发布 `1.0.0`（官方市场） |
| `core.database-service` | `plugins/core/database-service` | 官方服务提供者 | 已发布 `1.0.0`（官方市场） |
| `core.user-service` | `plugins/core/user-service` | 官方服务提供者 | 已发布 `1.0.0`（官方市场） |
| `core.backup-service` | `plugins/core/backup-service` | 官方服务提供者 | 已发布 `1.0.0`（官方市场） |
| `example.hello` | `plugins/examples/hello` | 示例/市场 | 已发布 `1.0.0` |
| `example.nginx-manager` | `plugins/examples/nginx-manager` | 示例/市场 | 已发布 `1.0.0` |
| `example.scheduled-backup` | `plugins/examples/scheduled-backup` | 示例/市场 | 已发布 `1.0.0` |

### V3.1 业务插件（19 个，`1.0.0`，已发布官方市场，按能力边界诚实降级）

> 完整交付文档：[docs/v3.1/README.md](docs/v3.1/README.md)。19 个业务插件均以 `1.0.0` 正式签名发布到官方市场（key id `nexpanel-2026`）。指南中插件 1 WebSSH 因当前 Core 无 PTY/SSH session 原语不可实现（见 [可行性说明](docs/plugin-reports/webssh-feasibility.md)），降级为插件 2 `server.ssh-hosts`。

| 指南编号 | 插件 ID | 路径 | 说明（降级/受限能力以文档为准） |
|---|---|---|---|
| 2 | `server.ssh-hosts` | `plugins/system/ssh-hosts` | SSH 主机清单（纯元数据；WebSSH 降级） |
| 3 | `server.service-manager` | `plugins/system/service-manager` | 服务管理增强 |
| 4 | `web.site-manager` | `plugins/web/site-manager` | 网站管理（文件编辑≠配置校验/reload） |
| 5 | `web.ssl-manager` | `plugins/web/ssl-manager` | SSL 证书文件与解析（无 ACME） |
| 6 | `web.php-manager` | `plugins/web/php-manager` | PHP 包/服务/文件管理（无 FPM pool 专用 API） |
| 7 | `network.dns-manager` | `plugins/network/dns-manager` | DNS 管理（Cloudflare API，走 panel.http.request） |
| 8 | `database.mysql-manager` | `plugins/database/mysql-manager` | 通过 `database.read/manage` |
| 9 | `database.postgres-manager` | `plugins/database/postgres-manager` | 通过 `database.read/manage` |
| 10 | `database.redis-manager` | `plugins/database/redis-manager` | Redis 服务级降级（无 Redis Provider） |
| 11 | `containers.manager` | `plugins/containers/manager` | 通过 `container.read/control/create` |
| 12 | `containers.app-store` | `plugins/containers/app-store` | 模板化部署（非 Compose 事务） |
| 13 | `deploy.git-deployer` | `plugins/deploy/git-deployer` | GitHub 归档部署（无 git/build 执行） |
| 14 | `security.firewall-manager` | `plugins/security/firewall-manager` | 防火墙规则 + APPLY 确认/回滚 |
| 15 | `security.intrusion-guard` | `plugins/security/intrusion-guard` | 巡检/告警/受控防火墙处置 |
| 16 | `monitor.metrics-center` | `plugins/monitor/metrics-center` | 监控采样/阈值告警（KV 环） |
| 17 | `monitor.log-center` | `plugins/monitor/log-center` | `logs.read` UNSUPPORTED 时诚实横幅降级 |
| 18 | `files.backup-manager` | `plugins/files/backup-manager` | 备份 Provider 组合/计划/记录 |
| 19 | `system.ftp-sftp-manager` | `plugins/system/ftp-sftp-manager` | OS 用户/组 + 备注（无 FTP 虚拟用户/配额 API） |
| 20 | `web.reverse-proxy` | `plugins/web/reverse-proxy` | 站点元数据 + 授权文件/服务操作 |


## 仓库结构

```text
plugins/
  core/                   官方插件源码（core.*），发布到官方市场
  examples/               示例插件源码（example.*）
  <category>/             官方业务插件源码
  *.json                  官方市场插件记录（由发布/市场流程生成）
index.json                官方市场索引
categories.json           市场分类
signatures/               索引、记录和插件包的 Ed25519 签名
schemas/                  市场 JSON Schema
docs/MARKET.md            官方市场说明
scripts/validate_market.py 市场校验脚本
scripts/
  get-nexpanel.sh         下载固定版本 Development CLI（仅开发/CI）
  build-one.sh            测试、构建、校验单个插件
  build-all.sh            全量测试并生成 dist/packages/
  check-all.sh            CI 质量门禁
  sync-builtins.sh        仅同步核心测试夹具（不用于生产二进制）
  validate_market.py      官方市场、记录、签名和包校验
  find-plugin.sh          按插件 ID 定位目录
docs/
  PLUGIN_REPO_PLAN.md     仓库规划（本仓库的维护规则）
  ADDING_A_PLUGIN.md      新增插件流程
  RELEASING.md            版本、签名、Release 和市场发布流程
  BUILTIN_SYNC.md         测试夹具同步（非运行时嵌入）
.github/workflows/
  ci.yml                  所有插件质量门禁
  release.yml             标签触发的单插件发布
  sync-builtins.yml       手动同步测试夹具到核心（非生产发布）
keys/
  nexpanel-2026.pub.pem   发布公钥（私钥永不入库）
```

官方服务提供者（`container-service`、`database-service`、`user-service`、
`backup-service`）没有导航 UI。它们仅声明底层核心原语能力，并通过 `provides`
向其他插件提供 `container.*`、`database.*`、`system.user.*` /
`system.group.*`、`backup.*` 服务；详见核心仓库 `docs/service-providers.md`。

## 本地开发

构建期需要 Go 工具链构建的 `nexpanel` CLI；目标 VPS 不需要。

```bash
# 第一次：下载固定版本的 Linux amd64 CLI 到 ./bin/nexpanel
./scripts/get-nexpanel.sh

# 单插件
./scripts/build-one.sh plugins/examples/hello

# 全量
./scripts/check-all.sh

# 仅同步核心仓库的测试夹具（生产二进制不嵌入插件）
./scripts/sync-builtins.sh ../nexpanel
```

也可以使用本地已构建的 CLI：

```bash
export NEXPANEL_CLI=/path/to/nexpanel
./scripts/build-one.sh plugins/examples/hello
```

## 开发约束

- 插件不提交 `module.nvm`、`dist/` 或签名文件；构建期生成。
- 不提交私钥。发布密钥只通过受保护的 CI Secret 或离线发布环境提供。
- 插件包不包含原生二进制、脚本、动态库或任意远端下载器。
- 每个插件独立 SemVer；本仓库不要求所有插件锁步升级。
- 发布标签格式：`<plugin-id>-v<semver>`，例如
  `example.hello-v1.0.0`。
- 安装启用后菜单由签名 manifest 自动贡献，首版最多两级。

## 相关文档

- [插件开发手册（唯一开发入口）](docs/PLUGIN_DEVELOPMENT_MANUAL.md)
- [V3.1 Provider/20 插件交付文档与门禁报告](docs/v3.1/README.md)
- [V3.1 架构与插件指南](docs/NexPanel_Provider_Architecture_and_20_Plugins_Guide_V3.md)
- [仓库规划](docs/PLUGIN_REPO_PLAN.md)
- [新增插件](docs/ADDING_A_PLUGIN.md)
- [发布与市场](docs/RELEASING.md)
- [官方市场说明](docs/MARKET.md)
- [测试夹具同步](docs/BUILTIN_SYNC.md)
- [核心架构](https://github.com/zhangsen0/nexpanel/blob/main/docs/architecture.md)

## License

MIT。见 [LICENSE](LICENSE)。
