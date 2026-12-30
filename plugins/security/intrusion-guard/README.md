# 入侵防护（security.intrusion-guard）

基于 `system.process.read`、`system.service.read`、`system.firewall.read` 的巡检与告警记录，以及对已支持防火墙规则的显式确认处置。

> 边界：本插件**不是完整 IDS/IPS**，没有内核模块、实时文件监控、网络包捕获、实时 Socket、进程行为钩子或自动封禁 API；告警来自周期性快照与名称/命令行启发式规则，不能替代专业安全产品。

## 使用的能力

- `system.process.read`（list）— 进程列表与命令行；
- `system.service.read`（list）— 服务状态；
- `system.firewall.read`（status）— 防火墙状态与规则；
- `system.firewall.apply`（apply / confirm / rollback）— 仅用于人工确认的处置；
- `tasks.read`（list）— 查看本插件后台巡检任务。

## 功能

- **巡检**：
  - 前台「立即巡检」：逐项调用进程 / 服务 / 防火墙扫描，任一项失败不影响其他检查项，并把结果交给 `record_patrol` 记录；
  - 后台任务：`panel.jobs.enqueue`（入口 `run_patrol`）提交一次性或 `@every` 定时任务，核心负责执行与重试；
  - 检查内容：敏感进程关键词命中（默认 `xmrig, minerd, nc, ncat, socat`，可在设置中维护）、进程总数超阈值、服务处于 stopped/failed/inactive/dead/error、防火墙未启用或已启用但规则为空。
- **告警记录**：按 `type + subject` 去重合并（计数、最近时间），最多 80 条（满时覆盖最旧）；支持忽略、删除、清空。
- **白名单与忽略规则**：白名单按进程名/命令行子串跳过进程线索；忽略规则按 `type + match`（`*` 匹配全部）跳过告警生成；均可维护、删除，存在插件 KV。
- **防火墙处置**：针对告警打开处置弹窗，读取当前完整规则集并追加一条 `drop` 规则，展示完整规则 JSON 并输入 `BLOCK` 确认后提交；提交返回 `operation_id` 后进入倒计时面板（默认 120 秒，以核心配置为准），需再次「确认生效」或「立即回滚」。**不自动确认、不自动封禁**。
- **插件日志**：设置保存与巡检结果写入 `panel.logs.write`；本插件不读取核心或其它插件日志。

## 降级与限制

- 当前 Host API Schema 没有 `logs.read` 只读日志接口，因此巡检不使用日志；
- 后台定时任务由任务队列执行，NVS 运行环境无时钟，巡检时间戳记录为 0（页面显示“后台任务记录”），不伪造时间；
- 后台 `run_patrol` 需要三个能力均可用，任一失败由核心任务系统标记失败并重试；前台巡检则逐项降级；
- 防火墙处置为整规则集替换（当前规则 + 1 条 drop），可能影响现有规则语义与远程连接，请先用新窗口验证连接再确认。

## 测试

见 `tests/README.md`。
