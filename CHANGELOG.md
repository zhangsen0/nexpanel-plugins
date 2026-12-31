# Changelog

Versions are per plugin. This file records repository-level and significant
cross-plugin changes.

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
