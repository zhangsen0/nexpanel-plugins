# 测试说明

- `nexpanel plugin test --dir plugins/network/dns-manager`

## 验收场景

1. 账户 CRUD：必填校验、https 校验、删除确认；存储中不出现 Token 字段；
2. 未配置 profile：点击加载 Zones 时展示核心错误（如 PLUGIN_HOST_DENIED / INVALID_ARGUMENT）；
3. Mock Host：Dev Host 的 `panel.http.request` 返回 mock 响应 `{"mock":true...}`（非 Cloudflare 结构），界面应展示"未找到/加载 0 个 Zone"或明确错误而非崩溃；
4. 真实环境（需管理员配置指向 api.cloudflare.com 的 https profile + 有效 Token）：加载 Zones、解析记录列表、增删改确认流程、错误消息展示；
5. 定时探测：创建任务后 `tasks.read` 返回任务；handler 运行后 probes 列表更新状态与耗时；
6. 安全：刷新页面后 Token 输入框为空，存储仅含账户元数据。
