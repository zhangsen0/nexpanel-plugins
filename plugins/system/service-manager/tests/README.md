# 测试说明

- `nexpanel plugin test --dir plugins/system/service-manager`
- Mock Host 返回 nginx/sshd/cron 三项服务。

## 验收场景

1. 列表加载：显示服务名、状态徽标、开机启动列；
2. 搜索与状态筛选：计数正确；
3. 启动/停止/重载/重启：点击后弹出确认框，取消不发请求；确认后按钮禁用、成功后提示并刷新；
4. 失败路径：核心返回 UNSUPPORTED 等错误时 toast 展示错误码与消息，界面不清空；
5. 详情：展示全部字段；
6. 能力状态：展示 system.service.read / control 的可用性。
