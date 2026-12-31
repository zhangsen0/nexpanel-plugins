# core.container-service 变更记录

## 1.0.4

- `container.control` 新增 `image_upgrade` 操作（拉取最新镜像并保留配置重建容器）；需要核心 0.1.23+。

## 1.0.3

- 调用超时由 5 分钟提升到 30 分钟（`timeout_ms: 1800000`），配合核心 0.1.22 的 30 分钟容器命令超时，支持首次拉取较大镜像；需要核心 0.1.22+ 放宽插件超时上限。

## 1.0.2

- 新增 `runtime_install`（Linux 全发行版包管理器 + Docker 静态二进制回退、Windows Docker Desktop）与 `runtime_mirrors`（Docker daemon 镜像源配置）操作。
