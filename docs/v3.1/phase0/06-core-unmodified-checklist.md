# Core 变更边界与未修改检查清单（Phase 0 / Gate 0，复查更新）

- [ ] 原“Core 完全不修改”基线：复查阶段经用户明确授权“可少量修改面板核心”，已做最小核心缺陷修复（提交 `262f870`）：仅修改 `internal/plugin/manager/manager.go` 并新增 `internal/plugin/manager/manager_regression_test.go`，修复模块缓存 nil 占位/淘汰负切片死锁与卸载后同版本重装冲突。核心提交后工作区干净。
- [x] 未修改 `sdk/host-api.schema.json`、Host API capability 定义、Provider 契约、内置插件源码/目录；核心改动仅限上述 2 个文件。
- [x] 未绕过 `panel.core.invoke()` 正式路由；未使用 Shell/子进程/Socket/任意文件路径访问。
- [x] 未读取其他插件私有数据或私有存储。
- [x] 19 个新插件 manifest 的 `provides` 均为空；`requires` 仅引用 Core 已冻结的 14 个 `provider: true` capability。
- [x] 未将 `module.nvm`、`dist/`、签名、私钥提交到插件仓库（由 `.gitignore` 忽略）。
- [x] 未伪造正式市场签名/索引；正式市场元数据与签名保持原样（Gate 4 未完成，见 Release Notes）。
- [x] 原测试服务器发现的两个核心缺陷已修复、增加回归测试并推送到 `nexpanel` `262f870`；同时修复测试市场/流程中发现的两处插件 UI JS 语法错误。详见 `docs/v3.1/phase3/integration-acceptance-report.md`。
