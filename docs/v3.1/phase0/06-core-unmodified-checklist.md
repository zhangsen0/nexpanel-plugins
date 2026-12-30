# Core 不修改检查清单（Phase 0 / Gate 0）

- [x] 未修改 `nexpanel` 核心仓库任何文件（`git -C ../nexpanel status --short` 为空；`HEAD` 仍为 `3953bf8 Link plugin development manual from core README`）。
- [x] 未修改 `sdk/host-api.schema.json`、Core Go 代码、内置插件目录与二进制。
- [x] 未绕过 `panel.core.invoke()` 正式路由；未使用 Shell/子进程/Socket/任意文件路径访问。
- [x] 未读取其他插件私有数据或私有存储。
- [x] 19 个新插件 manifest 的 `provides` 均为空；`requires` 仅引用 Core 已冻结的 14 个 `provider: true` capability。
- [x] 未将 `module.nvm`、`dist/`、签名、私钥提交到插件仓库（由 `.gitignore` 忽略）。
- [x] 未伪造正式市场签名/索引；正式市场元数据与签名保持原样（Gate 4 未完成，见 Release Notes）。
- [x] 测试服务器发现的核心缺陷（`internal/plugin/manager/manager.go` 安装时将 `m.modules[id]` 置 nil，安装插件超过 16 个后首次缓存淘汰 `ids[:len(ids)-maxCache]` 申请负切片，且 `evictLocked` 在持写锁时 panic 导致锁不释放）**仅记录并重启测试进程规避，未改 Core 源码/二进制**；详见 `docs/v3.1/phase3/integration-acceptance-report.md` 的已知问题。
