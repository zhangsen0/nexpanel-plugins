# NexPanel V3.1 交付文档索引

依据：`docs/NexPanel_Provider_Architecture_and_20_Plugins_Guide_V3.md`（V3.1 替换版）。交付日期：2026-12-30。

## 阅读顺序

1. [Phase 0 Provider 基线与依赖矩阵](phase0/README.md)（历史基线；当前状态以下方报告为准）
2. [Provider Foundation Delivery Report](phase1/provider-foundation-delivery-report.md)
3. [能力补齐与覆盖报告](phase1/capability-gap-report.md)
4. [WebSSH 实现与验收报告](plugin-reports/webssh-feasibility.md)
5. [19 份 Consumer Plugin Delivery Reports](phase2/consumer-plugin-delivery-reports.md)
6. [Integration Acceptance Report](phase3/integration-acceptance-report.md)
7. [Release Notes](phase4/release-notes.md)

## 一句话结论

指南 20 项全部落地为 **19 个业务插件 + 核心内置 `ssh.session` / `logs.read` 能力**（插件 1 WebSSH 集成于 `server.ssh-hosts`）。核心发布 **v0.1.1**，插件正式签名发布至官方市场 **1.1.0 / 1.1.1**；19 个插件通过 `plugin test` / `plugin build` / `check-all.sh`，测试服务器完成 1.1.x 升级、能力授权与关键入口实测，Playwright 覆盖全部 19 个插件页面（无 `BRIDGE_NOT_READY`、无 JS 错误）。
