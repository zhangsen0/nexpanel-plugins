# 服务器监控增强（monitor.metrics-center）

基于核心快照能力的低频采样与历史趋势插件：CPU/内存/负载/磁盘/网络、阈值告警、后台采样任务。

## 使用的能力

- `system.metrics.read`（metrics）— CPU/内存/负载/网络累计/运行时间等快照；
- `system.disk.read`（list）— 挂载点磁盘用量；
- `system.process.read`（list，limit=500）— 进程数量（当 metrics 未提供 process_count 时）与快照；
- `system.network.read`（interfaces）— 网络接口数量快照；
- `tasks.read`（list）— 查看后台采样任务状态。

## 功能

- **快照卡片**：CPU%、内存%、磁盘%、load1、进程数、接口数、网络累计与基于相邻两步采样计算的速率（仅在时间戳有效时）；
- **历史趋势**：SVG 迷你趋势图（CPU/内存/磁盘/load1），插件 KV 环形缓冲，默认 120 点（可调 10–120）；
- **阈值告警**：CPU、内存、磁盘、load1、进程数；超阈值置为「触发中」并累计次数，恢复后置为「已恢复」；每指标保留一条最新状态；
- **后台采样任务**：`panel.jobs.enqueue("sample_job", {ts}, "@every 1m")`，核心任务队列执行与重试；支持一次性后台采样；`tasks.read` 展示本插件任务；
- **设置**：阈值（1–100000 整数）、最大保存点数（10–120）；前后端双重校验。

## 降级与限制

- Host API 为快照返回，不是实时推送流；插件不使用 WebSocket/SSE；
- 插件 NVS 仅支持整数，CPU%、load 等浮点值会被截断取整；
- 后台任务运行环境无时钟，定期任务采样时间戳记录为 0（序号递增，可排序），页面明确显示「后台任务（无时钟）」；
- 历史仅为插件自有低频数据，不声称进程级完整历史指标。

## 测试

见 `tests/README.md`。
