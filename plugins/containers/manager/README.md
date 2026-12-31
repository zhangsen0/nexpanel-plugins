# 容器管理（containers.manager）

通过官方 `core.container-service` Provider 管理本机 Docker / Podman 容器、镜像、卷与网络，并可在面板中一键安装 Docker（支持所有主流 Linux 发行版、静态二进制回退以及 Windows Docker Desktop）。

## 依赖（requires）

- `container.read` 1.0.0：status / list / inspect / logs / images / volumes / networks
- `container.control` 1.0.0：start / stop / restart / kill / remove / image_pull / image_remove / volume_create / volume_remove / network_create / network_remove / runtime_install / runtime_mirrors
- `container.create` 1.0.0：create / run

需核心已安装并启用官方 Provider `core.container-service`，服务器存在 Docker 或 Podman CLI。

## 功能

- **运行环境**：查看当前 Docker/Podman 版本与路径；一键安装 Docker（Linux 自动识别 apt-get/dnf/yum/zypper/pacman/apk/emerge/xbps-install/eopkg 并回退静态二进制，Windows 安装 Docker Desktop），展示安装步骤与服务状态；
- **容器**：运行状态徽标；显示全部/仅运行筛选、搜索；日志（行数/时间戳/截断提示）；Inspect 详情；启动/重启/停止/强杀/移除（确认，移除需输入容器名，运行中自动 `force:true`、`volumes:false`）；
- **镜像**：列表、拉取（确认）、删除（非强制）；
- **卷 / 网络**：列表、创建（名称校验）、删除（输入名称确认）；
- **创建容器**：run/create 两种操作；镜像、名称、命令（支持引号拆分）、端口映射、卷挂载、环境变量、标签、网络、重启策略、hostname/user/workdir、内存限制、CPU 整数核数、privileged；前端口/行格式校验；privileged 或主机路径挂载时需输入镜像名再次确认；成功后显示 runtime 返回的容器 ID，失败原样展示错误。

## 能力边界

- 不支持 Compose、Kubernetes、Swarm、镜像构建（当前 Provider 未提供）；
- 输出被截断时显示提示；错误不吞掉；不缓存伪造状态；
- 由于 NVM 数值模型仅支持整数，`cpus` 仅支持整数核数（小数会被拒绝而非截断）。

## 测试

见 `tests/README.md`。
