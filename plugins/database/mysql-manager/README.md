# MySQL / MariaDB 管理（database.mysql-manager）

通过官方 `core.database-service` Provider 的 `database.read` / `database.manage` 能力管理数据库。

## 依赖（requires）

- `database.read` 1.0.0（engines / databases / tables / users）
- `database.manage` 1.0.0（execute，高风险）

依赖官方 Provider `core.database-service` 与目标服务器已安装的 mysql / mariadb 命令行客户端（默认端口 3306）。

## 功能

- **连接设置**：引擎（从 engines 自动读取）、主机/端口/用户/口令/可选数据库/Unix Socket/SSL 模式；口令仅在页面内存，刷新即清空，不写入 KV 与日志；
- **数据库**：列出数据库，点击查看表；
- **表**：选择/切换数据库，列出表，点击「预览前 100 行」；
- **用户**：展示数据库账号列表（只读）；
- **SQL 执行**：只读语句（SELECT/SHOW/DESCRIBE/EXPLAIN/WITH）确认后执行；其他语句需输入 `EXECUTE` 确认；展示 columns/rows/row_count/truncated 与错误。

## 异常处理

- Provider 未安装 / 能力未批准 / 客户端缺失 / 连接认证失败：直接展示核心错误（例如 UNSUPPORTED / CAPABILITY_DENIED / OS_OPERATION_FAILED）；
- 输出被 Provider 截断时显示警告，提示使用 LIMIT。

## 边界

- 不提供可视化创建/删除数据库、表结构设计、用户权限编辑（Host API 仅暴露列表与 SQL 执行，可通过 SQL 执行完成但需人工确认）；
- 不保存连接配置或口令（只读能力不足以支撑安全的凭据托管，且避免敏感信息落盘）。

## 测试

见 `tests/README.md`。
