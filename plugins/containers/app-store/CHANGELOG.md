# containers.app-store 变更记录

## 1.3.2

- OpenClaw 首次启动自动写入最小 `openclaw.json`（`gateway.mode=local`、`gateway.resources.profile=lean`、80% 容器内存预算和 Control UI 远程来源允许），避免公网 IP/域名打开 Control UI 报 `origin not allowed`；已有配置不会被覆盖。

## 1.3.1

- 修复 OpenClaw 全新数据卷首次启动因缺少配置直接退出的问题：启动命令加入 `--allow-unconfigured`；默认 Node 堆调整为 768MB（更稳妥地落在 1536MB 容器内存上限内），默认 CPU 上限调整为 2 核，降低启动和首次打开 Control UI 时的卡顿。

## 1.3.0

- 新增 OpenClaw 一键部署模板：使用官方 `openclaw/openclaw:slim` 镜像，仅暴露 Control UI 端口 18789，持久化配置与鉴权目录；默认限制容器内存 1536MB、CPU 1 核、Node 堆 1024MB，设置 `MALLOC_ARENA_MAX=2` 并关闭自动更新与遥测，低于 8GB 时由 OpenClaw 自动启用 lean 模式，降低内存暴涨和卡顿风险。

## 1.2.7

- 修复部署重试复用逻辑：补齐 `inspect` 控制操作，已存在同名容器可通过检查后复用；网络/数据卷幂等复用依赖核心 0.1.24+。

## 1.2.6

- 修复部署失败后重试时因已存在网络/数据卷导致 `CONFLICT: container runtime network_create failed` 的问题：网络和数据卷创建改为幂等复用，同名容器在重试时自动复用；需要核心 0.1.24+。

## 1.2.5

- 部署记录新增“升级镜像”：依次升级记录中的容器，镜像已是最新自动跳过；调用超时提升到 30 分钟；需要核心 0.1.23+。

## 1.2.3

- 保存镜像加速源时同步写入 Docker daemon.json（保留其他 Docker 配置，镜像地址自动补全 https://，变更时重启 Docker 服务），兼容 Docker 与 Podman 运行环境。

## 1.2.2

- 镜像加速源拆分为 Docker Hub 与 GHCR 两组列表，均支持配置多个、增删、排序、恢复默认并写入配置；默认配置 GHCR 镜像源以加速 MoonTVPlus 镜像拉取。

## 1.2.1

- MoonTVPlus 模板的 Kvrocks 镜像改为完整地址 `docker.io/apache/kvrocks`，避免 Podman short-name 模式下无法拉取。

## 1.2.0

- 默认配置多个 Docker Hub 镜像加速源，支持页面增删、排序、恢复默认并写入 `/etc/containers/registries.conf.d/999-nexpanel-mirrors.conf`。
- 新增 MoonTVPlus 部署模板（MoonTVPlus + Kvrocks 双容器、自定义网络与持久化数据卷）。
- 配合核心 0.1.7 将 `timeout_ms` 调大到 300000，避免首次拉取镜像触发 `TASK_TIMEOUT`。
