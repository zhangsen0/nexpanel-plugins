# NexPanel V3.1 交付文档索引

依据：`docs/NexPanel_Provider_Architecture_and_20_Plugins_Guide_V3.md`（已替换为 V3.1 同名文件）。交付日期：2026-12-30；复查修复日期：2026-12-30。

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
6. [Integration Acceptance Report](phase3/integration-acceptance-report.md)（Gate 3：PASS（受限范围），含 19 插件全生命周期实测与核心缺陷修复记录）
7. [Release Notes](phase4/release-notes.md)（Gate 4：PASS，19 个插件已正式签名发布到官方市场 1.0.0）

## 一句话结论

在 **Core 不修改**、不伪造能力的前提下，指南 20 项中 **19 项交付业务插件**（插件 2–20），插件 1 WebSSH 经能力审查确认当前 Core 无 PTY/SSH session 原语而诚实降级为 `server.ssh-hosts`；19 个插件全部通过 `plugin test`/`plugin build` 与 `check-all.sh`，并在测试服务器通过自签名测试市场完成 19/19 的真实安装、禁用/启用、升级到 1.0.1、回滚、卸载、同版本重装及关键入口/真实 Provider 复测；核心修复提交 `nexpanel@262f870`，插件 UI JS 语法缺陷已修复。**Gate 3 复查通过（受限范围）**；**Gate 4 通过**：19 个插件 `1.0.0` 已由 GitHub Actions 受保护签名密钥正式发布到官方市场，官方源 `signature_verified=true` 并完成卸载/重装验证；全部限制与实测证据见上述报告。
