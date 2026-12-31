# containers.app-store 变更记录

## 1.2.0

- 默认配置多个 Docker Hub 镜像加速源，支持页面增删、排序、恢复默认并写入 `/etc/containers/registries.conf.d/999-nexpanel-mirrors.conf`。
- 新增 MoonTVPlus 部署模板（MoonTVPlus + Kvrocks 双容器、自定义网络与持久化数据卷）。
- 配合核心 0.1.7 将 `timeout_ms` 调大到 300000，避免首次拉取镜像触发 `TASK_TIMEOUT`。
