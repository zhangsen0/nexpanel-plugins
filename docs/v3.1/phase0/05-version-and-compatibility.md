# 首批 Provider 版本与兼容性策略（Phase 0）

- Core 基线：`NexPanel 0.1.0 (linux/amd64)`；`sdk/host-api.schema.json` 中 14 个 provider capability 均为版本 `1.0.0`。
- Provider 插件版本：`core.backup-service@1.0.0`、`core.container-service@1.0.0`、`core.database-service@1.0.0`、`core.user-service@1.0.0`。
- Consumer 插件版本：本轮 19 个业务插件初始版本均为 `1.0.0`，`min_core_version: 0.1.0`。
- `requires` 最低版本：所有依赖 Provider 的插件声明 `version: "1.0.0"`；版本语义采用 SemVer，允许同主版本兼容提升，Provider 主版本升级需同步更新 Registry 与 Consumer 约束。
- 插件独立 SemVer（不锁步）；发布标签格式沿用仓库约定 `<plugin-id>-v<semver>`。
- 能力新增/变更策略：Core 不修改原则下，任何新增 Provider capability 必须先在 Core Host API Schema 标记 `provider: true` 并发布，再更新本 Registry；Consumer 不得私自发明 capability/operation。
- 平台兼容性：插件平台声明以 manifest `platforms` 为准（本轮 19 个插件覆盖 linux/amd64、linux/arm64；部分纯记录/文件型插件额外声明 windows/amd64）。真实测试矩阵仅执行 `linux/amd64`（CentOS 9 测试机）。
