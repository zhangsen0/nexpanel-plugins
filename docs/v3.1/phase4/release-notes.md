# Phase 4：市场发布与版本管理（Gate 4 通过）

日期：2026-12-30。

## 本轮发布结果

- 核心仓库发布 **v0.1.1**：新增 `ssh.session`（真实 PTY + OpenSSH 交互式会话，凭据内存态、并发/空闲回收、审计脱敏）与 `logs.read`（结构化面板日志读取）；发布 6 个跨平台二进制与 `SHA256SUMS`。
- 19 个业务插件源码升级 `1.1.0`：修复全部业务插件 UI 缺少 `/static/plugin-bridge.js` 导致的 `BRIDGE_NOT_READY`；`server.ssh-hosts` 升级为 WebSSH 网页终端；`monitor.log-center` 接入真实 `logs.read`；`files.backup-manager` 修复首次渲染异常；工具链与 CLI 升级至 v0.1.1。
- 14 个插件升级 `1.1.1`：重写全部 UI「能力边界」横幅为功能/安全说明，清除旧的“核心没有 Provider/能力受限/降级实现”等表述；其余 5 个保持 `1.1.0`。
- GitHub Actions `Release plugin` 与 `Publish market metadata` 完成 1.1.0（19 个）与 1.1.1（14 个）构建、签名、发布；官方市场 `index.json` 更新为对应 `latest_stable`，`scripts/validate_market.py` 校验通过。
- 测试服务器完成全部 19 个插件 1.1.x 更新与能力审批（`approve_all` 用于测试环境），并完成关键入口调用、WebSSH 真实交互、日志读取与文件根访问实测。
- 浏览器 UI E2E：Playwright 打开全部 19 个插件 20 个路由，`window.NexPanel` 初始化成功，无 `BRIDGE_NOT_READY`、无 pageerror。

## 发布/升级/排障

- 安装/升级：面板刷新官方市场后执行安装或 `POST /api/v1/plugins/{id}/update`（生产建议逐项批准新增能力如 `ssh.session`）。
- 回滚：核心保留上一版本，`POST /api/v1/plugins/{id}/rollback`；卸载后 KV 数据保留。
- 排障：签名错误优先检查 `trust_key_id=nexpanel-2026` 与 `signatures/`；能力错误检查插件授权与管理员 `plugin_file_roots`；`ssh.session` 需 OpenSSH 客户端与 Linux 主机。

## 结论

**Gate 4: PASS**。19 个业务插件与核心 v0.1.1 已正式发布，WebSSH、logs.read、插件文件根与全部页面通信桥均已闭环并实测通过。
