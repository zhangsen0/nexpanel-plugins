# NexPanel V3.1 交付文档索引

依据：`docs/NexPanel_Provider_Architecture_and_20_Plugins_Guide_V3.md`（已替换为 V3.1 同名文件）。交付日期：2026-12-30。

## 阅读顺序

1. [Phase 0 Gate 0 与索引](phase0/README.md)
   - [Provider Contract Registry](phase0/01-provider-contract-registry.md)
   - [Provider Inventory](phase0/02-provider-inventory.md)
   - [Provider Dependency DAG](phase0/03-provider-dependency-dag.md)
   - [20 插件依赖矩阵](phase0/04-plugin-provider-matrix.md)
   - [版本与兼容性策略](phase0/05-version-and-compatibility.md)
   - [Core 未修改检查清单](phase0/06-core-unmodified-checklist.md)
2. [Provider Foundation Delivery Report](phase1/provider-foundation-delivery-report.md)（Gate 1：PASS，限定既有官方 Provider）
3. [Capability Gap Report](phase1/capability-gap-report.md)（13 项缺口，仅记录不实现）
4. [WebSSH 可行性/不可实现说明](plugin-reports/webssh-feasibility.md)
5. [19 份 Consumer Plugin Delivery Reports](phase2/consumer-plugin-delivery-reports.md)（Gate 2：CONDITIONAL PASS）
6. [Integration Acceptance Report](phase3/integration-acceptance-report.md)（Gate 3：FAIL，含实测结果与 Core 缺陷记录）
7. [Release Notes](phase4/release-notes.md)（Gate 4：NOT PASSED，测试自签名市场 ≠ 正式发布）

## 一句话结论

在 **Core 不修改**、不伪造能力的前提下，指南 20 项中 **19 项交付业务插件**（插件 2–20），插件 1 WebSSH 经能力审查确认当前 Core 无 PTY/SSH session 原语而诚实降级为 `server.ssh-hosts`；19 个插件全部通过 `plugin test`/`plugin build`，并在测试服务器通过自签名测试市场完成真实安装与关键入口/真实 Provider 冒烟；**未完成正式市场签名发布（Gate 4）与严格意义的 Gate 3 全矩阵验收**，全部限制与实测证据见上述报告。
