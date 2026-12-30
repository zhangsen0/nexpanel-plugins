# 测试说明

- `nexpanel plugin test --dir plugins/monitor/metrics-center`

## 验收场景

1. 首次采样：Mock Host 下 CPU/内存/磁盘/负载/进程/接口快照成功写入历史（max_points 内环形覆盖），序号递增；
2. 阈值：把阈值调低后采样 → 对应指标告警「触发中」并计数；调回高阈值采样 → 「已恢复」；
3. 历史环：手动/后台采样超过 max_points 后旧点被覆盖，`get_state.meta.cap` 一致；
4. 设置校验：阈值非整数/越界、max_points 超出 10–120 均被拒绝；
5. 后台任务：创建 `@every 1m` 任务与一次性任务返回 job_id；`list_tasks` 过滤展示本插件 `sample_job`；
6. 清空历史/告警后状态正确；
7. UI：趋势图至少 2 点才绘制；网络速率仅在相邻样本时间戳有效时计算，否则显示累计值并说明原因。
