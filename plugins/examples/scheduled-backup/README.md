# Scheduled Backup

`example.scheduled-backup` 插件，由 NexPanel SDK 的 `scheduled-job` 模板创建。任务通过 `panel.jobs.enqueue` 进入核心调度器，插件本身不创建进程。

## 权限

- `tasks.read` — 查看计划任务
- `tasks.cancel` — 取消计划任务

`panel.jobs.enqueue` 只会写入核心持久化队列，执行由核心调度器负责。

## 开发命令

```bash
nexpanel plugin test
nexpanel plugin dev
nexpanel plugin build
nexpanel plugin validate dist/example.scheduled-backup-1.0.0.nxp
```
