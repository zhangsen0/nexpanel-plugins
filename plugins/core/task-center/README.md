# core.task-center

内置任务中心插件。

- `list` → `tasks.read` / `list`
- `get` → `tasks.read` / `get`
- `cancel` → `tasks.cancel` / `cancel`
- `logs` → `tasks.read` / `logs`

所有方法接收一个 `args` map 并原样转发。能力声明：`tasks.read`、`tasks.cancel`、
`logs.read`。日志读取有分页和大小上限，任务执行由核心调度器负责。

`module.nvm` 由 `source/main.nxs` 编译生成，请勿手改：

```bash
# 在插件单仓库根目录执行
./scripts/build-one.sh plugins/core/task-center
```
