# DNS 解析管理（network.dns-manager）

通过管理员预先配置的 HTTPS 出站 profile 访问白名单 DNS 服务商 API，管理解析记录。

## 依赖与使用的能力

- Host API：`panel.http.request(profile, request)`（核心出站 HTTP，需管理员在服务端配置 `http_profiles` 并允许本插件与目标主机）；
- `tasks.read`（list）— 查看定时探测任务；
- 核心任务队列 `panel.jobs.enqueue` — 创建周期探测 handler `dns_probe`。

> 当前核心没有 DNS Provider 能力。本插件 **不能** 在服务器本机执行 DNS 查询、修改 `/etc/resolv.conf` 或操作 53 端口；所有 DNS 变更都通过已授权的服务商 HTTPS API 完成。

## 功能

- **账户**：保存账户名称、服务商（当前适配器：Cloudflare API v4）、出站 profile 名称、API Base URL；**不保存 Token**；
- **API Token**：仅保存在页面内存（password 输入框），刷新/关闭即清空；请求时放入 `Authorization: Bearer` 头，由核心出站层发出；
- **Zone/解析记录**：加载 Zones 验证 Token → 选择 Zone → 列出解析记录 → 添加/编辑/删除（写操作二次确认，删除需输入记录名）；
- **定时连通检查**：通过任务队列创建 `@every 5m/15m/1h/6h` 的 GET 探测任务，记录最近 HTTP 状态与耗时，并展示相关任务状态。

## 异常处理

- 未配置 http profile / profile 拒绝 / 主机不在 allowed_hosts / 网络错误：直接展示核心返回的错误码与信息；
- 服务商返回非 2xx 或 `success=false`：解析 `errors[0].message` 并展示；
- 响应体非 JSON：提示截断的原始内容，不写入任何状态。

## 安全边界

- Token 不写入插件 KV、不写入日志、不出现在错误消息中；
- 写操作（创建/修改/删除解析）均需明确确认；DELETE 需输入完整记录名；
- URL 限制为 `https://`，最终主机白名单由核心出站 profile 决定。

## 已知限制

- 仅内置 Cloudflare API v4 适配器；DNSPod/阿里云/Route53 等需后续扩展适配器（仅 UI 协议解析层扩展，不改核心）；
- 不提供 DNS 记录历史/审计（核心未提供审计读取能力给插件）。

## 测试

见 `tests/README.md`。
