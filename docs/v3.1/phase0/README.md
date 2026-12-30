# Phase 0：架构盘点与契约冻结（Gate 0）

日期：2026-12-30。依据：`docs/NexPanel_Provider_Architecture_and_20_Plugins_Guide_V3.md`（V3.1）§21.2 与 §21.1。

## 交付物索引

- [01 Provider Contract Registry](01-provider-contract-registry.md)
- [02 Provider Inventory](02-provider-inventory.md)
- [03 Provider Dependency DAG](03-provider-dependency-dag.md)
- [04 20 个业务插件 → Provider capability 依赖矩阵](04-plugin-provider-matrix.md)
- [05 版本与兼容性策略](05-version-and-compatibility.md)
- [06 Core 不修改检查清单](06-core-unmodified-checklist.md)
- 缺口报告：[Capability Gap Report](../phase1/capability-gap-report.md)
- WebSSH 可行性：[webssh-feasibility.md](../../plugin-reports/webssh-feasibility.md)

## Gate 0 结论

**PASS（范围已冻结）**：Core Host API 仅有 14 个 `provider: true` capability，且已由 4 个官方 Provider 全部提供；无需也无可合法新建 Provider。19 个 Consumer 插件与 WebSSH 降级路径已按此冻结范围映射，无环，缺口已登记。后续任何契约调整须先更新 Registry 与版本策略。
