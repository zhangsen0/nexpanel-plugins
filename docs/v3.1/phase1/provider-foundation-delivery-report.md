# Provider Foundation Delivery Report

- Provider Plugin ID: 本轮未新增 Provider 插件（复用官方 `core.container-service` / `core.database-service` / `core.user-service` / `core.backup-service`，均 `1.0.0`）
- Provider Capability: 14 个已冻结 capability（`container.read/control/create`、`database.read/manage`、`system.user.read/write`、`system.group.read/write`、`backup.stream/archive/transfer/copy/hash`）
- Capability Version: `1.0.0`
- Contract Registry Entry: `docs/v3.1/phase0/01-provider-contract-registry.md`
- provides declaration: 4 个官方 Provider manifest 原样声明 14 个 capability，与 Core `sdk/host-api.schema.json` 及 Registry 一致（未修改）
- requires declarations: 官方 Provider `requires` 均为空，Provider 间无依赖
- Operations Implemented: 官方 Provider 已实现全部 schema operations（见 Contract Registry 逐项列表）
- Host API Capabilities Used: `container.runtime`、`database.client`、`system.account.read/write`、`filesystem.stream/archive/copy/hash/transfer`
- Provider Dependencies: 无
- Permission Review: 由 Core capability Broker 按用户/插件授权与 `risk`/`requires_confirmation` 判定；Consumer 在 manifest 声明 `requires` + `capabilities`，本轮未放宽任何权限
- Identity / File-root Propagation Tests: 真实测试服务器上出现未授权 file roots 的 `CAPABILITY_DENIED`（log-center `list_dir`、backup-manager `hash_path`），证明 Core 未扩大授权、Provider 未绕过；身份/审计由 Core 处理
- Audit / Recursion Tests: 调用走 `POST /api/v1/plugins/{id}/invoke/{method}` 与 `panel.core.invoke()` 正式路由；未发现旁路；本次未新增 Provider 链，因此无新增递归风险
- Missing / Unsupported Operations: 见 `capability-gap-report.md`（13 项缺口）；Provider 层没有可新建并导出的 capability
- Build Result: 官方 4 个 Provider 在测试服务器已安装且被真实 Consumer 调用成功；本轮未改其源码。19 个新 Consumer 插件 `plugin build` 全部通过
- Unit / Contract / Integration Test Result: 测试服务器真实安装 19/19；调用 `core.database-service`（mysql/postgres `list_engines`）、`core.container-service`（containers/app-store `status` → podman 5.8.5）、`core.user-service`（ftp-sftp `list_users`/`list_groups` → 26 用户/46 组）、`core.backup-service`（backup-manager `get_data`）成功；其余操作按权限/能力降级返回明确错误
- Installable Release Tag: 无新 Provider tag（沿用 Core 自动安装的官方 `1.0.0`；本轮 19 个 Consumer 插件尚未打正式发布 tag，Gate 4 未完成）
- Core files changed: YES (user-authorized minimal bugfix in `internal/plugin/manager/manager.go` + regression test `manager_regression_test.go`; no Host API schema/provider contract/builtin plugin changes; core commit `262f870`)
- Bypass / Shell / Subprocess / Socket used: NO

## Gate 1 结论

**PASS（限定于既有官方 Provider 1.0.0；无新增 Provider 源码）**。Gate 1 的核心目的是防止业务插件在未冻结/未发布的 Provider 契约上开发；本轮 Registry 已冻结，14 个 capability 均由已发布官方 Provider 提供并在真实 Core 上验证路由与权限边界。未发现可合法新建的 Provider capability；缺口全部登记，未伪造。
