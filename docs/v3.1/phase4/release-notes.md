# Phase 4：市场发布与版本管理说明（Gate 4 未通过）

日期：2026-12-30（复查更新）。

## 本轮实际交付

- 19 个业务插件源码、UI、测试说明与 README 已纳入 `plugins/<category>/<name>/`，版本均为 `1.0.0`，manifest：`api_version=1`、`min_core_version=0.1.0`。
- 所有插件已通过 `./bin/nexpanel plugin test --dir <dir>` 与 `plugin build --dir <dir>`；`dist/*.nxp`、`module.nvm` 按 `.gitignore` 不提交。
- 官方市场静态元数据（根 `index.json`、`categories.json`、`plugins/*.json`、`signatures/`）**未修改**：正式签名私钥不在本环境，不能伪造签名。
- 为完成 Phase 3 真实安装/升级验证，使用临时 Ed25519 测试密钥自签名并发布独立测试市场仓库：`https://github.com/zhangsen0/nexpanel-test-market`（公开，最新 commit `035a2f3`，136 文件，含修复后的 1.0.0 包与 1.0.1 升级测试包）。该仓库仅用于验收测试，**不是正式发布市场**，测试私钥仅保存在测试机 `/tmp/testmarket/private.key`，未提交到插件仓库。

## Gate 4 检查结果（按仓库实际脚本）

| 检查项 | 结果 | 说明 |
|---|---|---|
| 插件源码/元数据/Schema 一致性 | 通过（19/19 `plugin test`） | manifest 与目录、入口、能力声明经 CLI 校验 |
| 插件构建 | 通过（19/19 `plugin build`） | 生成 dist nxp，未入库 |
| 官方市场校验/签名验证 | **未通过/未执行正式发布** | 无私钥，未改官方 index/plugins/signatures；`scripts/validate_market.py` 不能代替正式签名发布（实际参数以 `--help` 为准，不臆造） |
| 依赖解析 | 通过（requires 全部指向官方 Provider 1.0.0；无环） | 真实市场安装 19/19 成功 |
| 测试市场签名验证 | 通过（19/19 `signature_verified=true`） | 仅测试自签名市场，不属于正式发布 |
| Release tag | 未创建 | Gate 3 复查已通过（受限范围，见 Phase 3）；Gate 4 仍因缺少官方私钥阻塞，不伪造发布 |
| 正式发布版本登记 | 未标记 | 不将降级/未完整验收插件标记为正式可用 |

## 结论

**Gate 4: NOT PASSED（阻塞于外部签名条件）**。原因：
1. 无官方市场签名私钥，不能生成合法官方签名，也不得伪造；本轮未修改官方市场索引/记录/签名。
2. 未创建正式 release tag。

说明：Gate 3 复查已通过（19 插件全生命周期、真实 Provider、权限与降级验证通过；核心仅做用户授权的最小缺陷修复）。仍未执行跨发行版/低内存/浏览器 UI 自动化 E2E，相关范围已在 Phase 3 披露。

## 后续发布步骤（待正式私钥环境与门禁补齐后）

1. 修复/规避 Phase 3 记录的 Core 问题并由 Core 侧发布新版本；在受支持发行版/架构与低内存环境补齐 Gate 3 矩阵。
2. 完成 19 个插件浏览器 UI E2E 与升级/回滚/卸载重装回归。
3. 用受保护 CI Secret / 离线发布环境中的官方私钥生成市场记录、包与签名，运行仓库发布脚本与 `scripts/validate_market.py --help` 所列真实校验。
4. 按 `<plugin-id>-v<semver>` 打 tag 并发布 Release，更新 Provider Contract Registry 状态为 released。
