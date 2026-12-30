# Phase 4：市场发布与版本管理（Gate 4 通过）

日期：2026-12-30（复查更新）。

## 本轮发布结果

- 19 个业务插件均已发布 **官方市场 `1.0.0`**（官方签名 key id：`nexpanel-2026`）。
- 19 个 annotated release tag 已推送到 `zhangsen0/nexpanel-plugins`：`<plugin-id>-v1.0.0`（例如 `web.site-manager-v1.0.0`）。
- GitHub Actions `Release plugin` 工作流 19/19 成功：构建 `.nxp`、生成 `.nxp.sig`、发布 GitHub Release 与 `<plugin-id>-market-record.json` 草稿。
- GitHub Actions `Publish market metadata` 工作流 19/19 成功：使用受保护的 `NEXPANEL_SIGNING_KEY` secret（私钥不入库）合并记录、签名并提交官方市场元数据（`plugins/<id>.json`、`signatures/`、`index.json`）。
- 官方市场分类补充 `web`、`network`、`deploy`、`monitor`（`categories.json`），19 个插件按目录归入对应分类。
- 官方市场 `index.json` 现含 31 个插件（12 个既有 core/example + 19 个业务插件）；`python3 scripts/validate_market.py` 通过（`ok market index: 31 plugin(s)`）。
- 测试服务器刷新官方市场源：31 个插件可发现，19 个业务插件 `signature_verified=true` 且 `source_id=official`；从官方市场卸载并重装 19/19 成功，关键入口调用 19/19 成功（`monitor.log-center.list_logs` 按预期 `501 UNSUPPORTED`，属于已披露降级）。
- 之前用于真实安装/升级/回滚的临时自签名测试市场 `zhangsen0/nexpanel-test-market` 已从测试服务器源列表移除；保留在 GitHub 仅作测试记录，不是正式市场。

## Gate 4 检查结果

| 检查项 | 结果 | 说明 |
|---|---|---|
| 插件源码/元数据/Schema 一致性 | 通过 | 19/19 `plugin test`；`check-all.sh` 通过 |
| 插件构建/包签名 | 通过 | Release 工作流 19/19 成功，`.nxp` 与 `.sig` 生成并上传 GitHub Release |
| 官方市场元数据/签名 | 通过 | Publish 工作流 19/19 成功；`scripts/validate_market.py` 通过（31 plugins） |
| 依赖解析 | 通过 | requires 全部指向官方 Provider capability 1.0.0；DAG 无环；官方市场安装 19/19 |
| 测试市场签名验证（辅助） | 通过 | 测试市场 1.0.0/1.0.1 仅用于升级/回滚生命周期验证，已从测试机移除 |
| Release tag | 通过 | 19 个 `<plugin-id>-v1.0.0` annotated tag 与 GitHub Release |
| 正式发布版本登记 | 通过 | 19 个业务插件均登记为官方市场 `1.0.0`（stable） |

## 发布/回滚/排障说明

- 安装：面板官方市场刷新后安装；或测试服务器已验证的 `POST /api/v1/market/plugins/{id}/install`（`{"version":"1.0.0","approve_all":true}`，生产建议按最小权限逐项批准而非 `approve_all`）。
- 升级：发布新的 `<plugin-id>-v<semver>` tag → Release 工作流生成包 → Publish 工作流签名并更新市场；面板 `POST /api/v1/plugins/{id}/update`。
- 回滚：Core 保留上一版本，`POST /api/v1/plugins/{id}/rollback`；已在测试服务器对 19 个插件验证 1.0.0 ↔ 1.0.1 回滚。
- 卸载/重装：`POST /api/v1/plugins/{id}/uninstall` 后可直接重装同版本（核心修复 `262f870` 自动替换保留的旧代码目录）；KV 数据由 Core 保留。
- 排障：官方市场签名错误优先检查 `trust_key_id=nexpanel-2026` 与 `signatures/`；插件未启用检查插件 state；`logs.read UNSUPPORTED` / `CAPABILITY_DENIED` 为能力边界，不应绕过。

## 结论

**Gate 4: PASS**。19 个业务插件 `1.0.0` 已由官方市场正式签名发布，可通过官方市场刷新、安装、升级与回滚；所有构建、测试、签名验证、依赖解析与发布检查通过。WebSSH 按指南诚实降级为 `server.ssh-hosts`，未作为完整 WebSSH 功能宣传。
