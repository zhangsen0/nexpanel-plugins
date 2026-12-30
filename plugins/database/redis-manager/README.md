# Redis / Valkey 服务状态（database.redis-manager）— 降级实现

## 重要声明

当前 NexPanel Core **没有 Redis Provider**（没有 redis 客户端/协议能力），因此本插件不提供：Key 浏览、命令行 redis-cli、内存分析、慢日志、配置修改、持久化/RDB/AOF 检查、主从/哨兵/集群管理。

按 V3 指南要求，仅交付可用的降级形态：**Redis/Valkey 系统服务状态页**。

## 功能

- 从 `system.service.read` 列表中筛出名称含 `redis` 或 `valkey` 的服务；
- 展示运行状态、开机启动；
- 对单个服务执行启动 / 停止 / 重启 / 重载（每次二次确认）；
- 展示服务对象全部字段与核心返回错误。

## 使用的能力

- `system.service.read`
- `system.service.control`（高风险，确认后调用）

## 平台

linux/amd64、linux/arm64（依赖 systemd 风格服务管理）。

## 能力缺口（需核心新增）

- 受控的 Redis Provider：连接配置（host/port/acl、TLS）、只读命令白名单（INFO/DBSIZE/SCAN）、写命令需确认、禁止 CONFIG/FLUSHALL 等危险命令、每次调用输出上限。

## 测试

见 `tests/README.md`。
