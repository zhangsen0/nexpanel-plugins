# 应用一键部署（containers.app-store）

内置应用模板与逐步部署（run/create 容器、创建网络与卷），以及部署记录管理。

## 依赖（requires）

- `container.read` 1.0.0
- `container.control` 1.0.0（清理容器、创建网络/卷）
- `container.create` 1.0.0（run）

依赖官方 `core.container-service` Provider 与本机 Docker/Podman CLI。

## 内置模板

Nginx、MySQL 8.4、MariaDB 11、PostgreSQL 16、Redis 7（AOF）、Memcached、Adminer、WordPress（MySQL + WordPress + 网络 + 数据卷）、MoonTVPlus（MoonTVPlus + Kvrocks + 网络 + 数据卷，Kvrocks 持久化播放记录与收藏）。

> 模板是插件内置清单，不访问远程应用市场；当前核心没有应用商店 Provider。

## 功能

- **模板商店**：模板卡片 → 参数表单（密码字段默认随机生成，仅页面内存，明确标注不落库）→ 生成部署计划（敏感环境变量在预览中打码）→ 确认并逐步执行；
- **逐步执行与非原子提示**：每步独立展示执行中/成功/失败/已跳过；失败时停止后续步骤并显示已创建资源需手动清理；不声称事务回滚；
- **部署记录**：保存应用、名称、容器列表、资源列表、状态（deployed / partial / failed / removed / partial）、错误；不保存任何密码或环境变量；支持查看、清理容器（逐个确认并强制移除，更新记录）、删除记录；
- **镜像加速源**：默认配置多个 Docker Hub 与 GHCR 镜像加速源，可在页面分别新增、删除、调整顺序、恢复默认并保存；保存后由核心容器 Provider 写入 `/etc/containers/registries.conf.d/999-nexpanel-mirrors.conf`，并在检测到 Docker 时同步写入 `/etc/docker/daemon.json`、重启 Docker 服务，下次拉取镜像生效；插件本身不需要文件系统根目录授权；
- **运行时状态**：顶部显示 runtime 与版本或不可用提示。

## 边界与限制

- 非原子部署，失败不会自动回滚；
- 清理容器不会自动删除命名卷/网络（需在「容器管理」中处理）；
- 不提供端口冲突预检、镜像可用性预检、健康检查（受 Provider 能力限制）；
- 模板参数解析与校验在浏览器端完成，最终由 Provider 严格校验。

## 测试

见 `tests/README.md`。
