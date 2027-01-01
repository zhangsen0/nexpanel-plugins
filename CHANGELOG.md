# Changelog

## 2027-01-01 — OpenClaw 远程访问与内存预算

- `containers.app-store` 1.3.2：OpenClaw 首次启动自动生成最小配置，固定 `lean` 内存模式与 80% 容器内存预算，并允许远程 Control UI 来源，避免公网 IP/域名访问报 `origin not allowed`；已有配置不覆盖。

## 2027-01-01 — OpenClaw 应用模板修复

- `containers.app-store` 1.3.1：修复 OpenClaw 全新数据卷首次启动退出（加入 `--allow-unconfigured`），默认 Node 堆 768MB、CPU 2 核，降低启动卡顿；镜像升级会保留配置、数据卷、内存与 CPU 限制。

## 2027-01-01 — OpenClaw 应用模板

- `containers.app-store` 1.3.0：新增 OpenClaw 一键部署模板（官方 `openclaw/openclaw:slim` 镜像），默认限制容器内存 1536MB、CPU 1 核、Node 堆 1024MB，配置 `MALLOC_ARENA_MAX=2`，避免 OpenClaw Gateway 运行时占满内存或卡顿；持久化 `/home/node/.openclaw` 与 `/home/node/.config/openclaw`。

## 2026-12-31 — 镜像升级

- `containers.app-store` 1.2.7：补齐 `inspect` 操作，修复部署重试时同名容器复用检测；需要核心 0.1.24+。
- `containers.app-store` 1.2.6：修复部署失败重试时 `network_create`/`volume_create` 报 CONFLICT 的问题，已有网络、数据卷和同名容器会自动复用；需要核心 0.1.24+。
- `containers.manager` 1.2.1 / `containers.app-store` 1.2.5 / `core.container-service` 1.0.4：新增容器镜像升级能力（`container.control.image_upgrade`），按容器当前镜像拉取最新版并以相同配置重建容器，命名卷数据保留；镜像未变化时自动跳过，重建失败时尝试回滚旧镜像；需要核心 0.1.23+。

## 2026-12-31 — 容器服务 1.0.3 / 应用一键部署 1.2.4

- `core.container-service` 1.0.3：调用超时提升到 30 分钟，需要核心 0.1.22+ 放宽 `timeout_ms` 上限。
- 配套核心 0.1.22：容器命令默认超时提升到 30 分钟，`runtime_mirrors` 由核心统一写入容器镜像源配置。

## 2026-12-31 — 应用一键部署 1.2.4

- `containers.app-store` 1.2.4：修复「镜像加速源」页面报 `CAPABILITY_DENIED: 当前插件未获得文件系统根目录授权` 的问题；改为调用核心 `container.control.runtime_mirrors` 统一写入 `/etc/containers/registries.conf.d/999-nexpanel-mirrors.conf` 与 `/etc/docker/daemon.json`，插件不再申请文件系统 mkdir/write 能力。需要核心 0.1.22+。

Versions are per plugin. This file records repository-level and significant
cross-plugin changes.

## 2026-12-31 — 节点与订阅插件 1.0.1

- `network.node-subscription` 1.0.1：应用 sing-box 配置时自动 `systemctl enable nexpanel-node-sub`，服务器重启后节点服务仍会自动启动；需要面板核心 0.1.21+（`system.service.control` 的 `enable` 动作）；请先升级面板核心。

## 2026-12-31 — 节点与订阅插件

- 新增 `network.node-subscription` 1.0.0：把当前服务器作为 VLESS / VMess / Trojan / Shadowsocks / Hysteria2 / SOCKS5 / HTTP 节点（原生 sing-box + systemd，不使用 Docker），支持拉取远程 HTTPS 订阅链接并解析多种协议分享链接，再通过 Nginx 发布聚合订阅（Base64 / 明文链接 / Clash Meta YAML）。
- 配套核心 0.1.19：`system.service.control` 支持 `daemon-reload`，`http_profiles.allowed_hosts` 支持显式 `"*"` 通配符。

## 2026-12-31 — Timeout fixes

- `core.plugin-center` 1.0.2: raise the invoke timeout from 5s to 300s so market refresh and plugin install/update no longer hit `PLUGIN_TIMEOUT` (HTTP 504).
- `web.php-manager` 1.1.3: raise the invoke timeout from 5s to 300s so real package manager installs (dnf/apt) can finish.

## 2026-12-29 — Initial monorepo

- Consolidated all plugins into this repository:
  - `core.dashboard`, `core.file-manager`, `core.process-manager`,
    `core.task-center`, `core.plugin-center`;
  - `example.hello`, `example.nginx-manager`, `example.scheduled-backup`.
- Added pinned CLI toolchain, full build/validation scripts, CI, release
  workflow and builtin snapshot sync workflow.
- `example.hello` 1.0.0 migrated from the former standalone example repository.
- 内置插件快照改由 `scripts/sync-builtins.sh` 同步到核心仓库。
