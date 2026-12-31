# containers.manager 变更记录

## 1.2.1

- 新增“升级镜像”按钮：调用核心 `container.control.image_upgrade` 拉取最新镜像并保留配置重建容器；调用超时提升到 30 分钟；需要核心 0.1.23+。

## 1.2.0

- 新增「运行环境」标签页与一键安装 Docker 功能，支持所有主流 Linux 发行版（含静态二进制回退）和 Windows Docker Desktop；展示安装步骤与当前运行环境。
