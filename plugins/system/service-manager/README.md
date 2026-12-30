# 服务管理（system.service-manager）

在面板中查看系统服务列表并执行受控变更。

## 使用的能力

- `system.service.read`（list）— 读取服务列表；
- `system.service.control`（control: start / stop / restart / reload）— 高风险，每次操作均要求确认；
- `system.capabilities.read`（list）— 展示 `system.service.*` 能力的当前状态。

## 功能

- 服务列表：搜索、按运行状态筛选、状态与开机启动标识；
- 操作：启动 / 停止 / 重启 / 重载（逐次确认，不自动批量执行）；
- 详情：服务对象全部字段；
- 能力状态：如实展示读取到的能力可用性，不伪造成功。

## 异常处理

- 能力缺失 / Provider 未安装 / 系统不支持时，直接展示核心返回的错误（例如 UNSUPPORTED）并提供重试；
- 操作失败不修改本地状态，刷新后以核心返回的服务列表为准。

## 边界

- 不提供 enable / disable / 定时启动 / 服务文件编辑（Host API 无对应操作，或需新增能力）；
- 不做进程级操作（见 `monitor.metrics-center` 与 `security.intrusion-guard`）。

## 测试

见 `tests/README.md`。
