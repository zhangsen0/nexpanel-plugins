# Changelog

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
