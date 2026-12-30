# 测试说明

- `nexpanel plugin test --dir plugins/containers/manager`

## 验收场景

1. 运行时缺失（无 docker/podman 或 Provider 未装）：顶部徽标显示不可用，容器页展示 UNSUPPORTED 错误与重试；
2. 容器列表：all 默认 true；取消勾选刷新仅运行；搜索与计数；
3. 操作：start/stop/restart/kill 二次确认；remove 需输入容器名，运行中传 force=true；失败展示错误；
4. 日志：tail 选择、时间戳开关、truncated 提示、空输出提示；
5. 详情：Inspect JSON 折叠展示（内容较长可滚动）；
6. 镜像/卷/网络：拉取/创建/删除确认流程与名称校验；
7. 创建容器：端口/卷/env/labels 行格式校验；错误行号提示；privileged/主机挂载需输入镜像名确认；成功后显示 ID。
