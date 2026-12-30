# 测试说明

- `nexpanel plugin test --dir plugins/security/intrusion-guard`

## 验收场景

1. 巡检设置：保存敏感关键词/阈值/检查开关；超限（30/40 条）拒绝；
2. 前台巡检：Mock Host 下生成 service_down（cron）、firewall_empty / firewall 状态线索，记录告警并按 `type+subject` 去重合并计数；
3. 部分失败：关闭/模拟某项 scan 失败时，其他检查项仍记录，摘要显示失败项；
4. 白名单：添加 `nginx` 后不再产生其进程线索；删除后恢复；
5. 忽略：忽略告警会添加忽略规则，后续巡检 skipped/ignored 计数增加；删除忽略规则后恢复；
6. 处置：弹窗必须填写来源，展示“当前规则数 + 1”，必须输入 BLOCK；提交生成待确认面板（operation_id + 倒计时）；确认/回滚均刷新状态；倒计时结束禁用确认；
7. 后台任务：提交一次性与 @every 定时任务可返回 job_id，任务列表按 plugin_id/handler 过滤展示。
