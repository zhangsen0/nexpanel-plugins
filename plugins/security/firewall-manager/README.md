# 防火墙管理（security.firewall-manager）

基于核心 `system.firewall.read` / `system.firewall.apply` 的防火墙规则管理与防失联确认流程。

## 使用的能力

- `system.firewall.read`（status）— 读取后端、启用状态与规则快照；
- `system.firewall.apply`（apply / confirm / rollback）— 高风险事务能力。

支持平台：linux/amd64、linux/arm64（核心仅在 Linux 提供 `system.firewall.apply`；Windows 仅只读，不在本插件平台范围）。

## 功能

- **状态总览**：后端（nftables/iptables/ufw/firewalld）、启用状态、当前规则数；
- **当前规则（只读）**：自动解析 nftables/iptables/ufw/firewalld 规则为统一摘要并去重，展示动作、协议、端口、来源、链与备注；
- **规则集编辑器**：增删规则行，动作/协议下拉，端口与来源 CIDR、备注输入；支持勾选多条规则批量放行、批量拒绝、批量删除，一键重置为服务器当前规则；
- **应用与事务确认**：
  - 应用前确认框展示完整规则 JSON，并检测 TCP/22 放行提示，必须输入 `APPLY`；
  - 应用成功返回 `operation_id` 后显示倒计时面板（默认 120 秒，实际以核心配置为准）；
  - 提供「确认生效」「立即回滚」「刷新状态核对」；倒计时结束禁用确认并提示核心应已自动回滚，请刷新核对；
  - 页面关闭不会产生误确认：未确认的变更由核心自动回滚。

## 异常处理

- 能力不支持 / 后端缺失 / 规则校验失败（INVALID_ARGUMENT）/ 事务冲突（CONFLICT）/ 事务过期：原样展示核心错误；
- 确认或回滚失败时保留待确认面板并显示错误，允许重试或刷新核对。

## 边界

- 不直接调用 iptables/nft 命令，不提供 NAT/端口转发/富规则等 Provider 未暴露的操作；
- 规则语义（端口范围格式、ICMP 来源要求等）以核心校验为准，前端只做基本输入组织。

## 测试

见 `tests/README.md`。
