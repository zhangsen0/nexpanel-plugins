# Provider Contract Registry（Phase 0 冻结）

> 权威来源：Core `sdk/host-api.schema.json`（61 个 capability，其中 14 个标记 `provider: true`）与官方 Provider 插件 manifest。生成日期：2026-12-30。

## 汇总

- 已冻结且可直接复用的 Provider capability：**14 个**（5 个 capability 族，全部 version `1.0.0`）。
- 由 Core 官方 Provider 插件提供：`core.container-service`、`core.database-service`、`core.user-service`、`core.backup-service`（均 `1.0.0`）。
- 本轮未新增 Provider：在 Core 不修改且 Host API Schema 未新增 `provider: true` 能力的前提下，不存在可合法新建并导出的 Provider capability；所有新能力需求登记为缺口（见 `docs/v3.1/phase1/capability-gap-report.md`）。

## 逐 capability 契约

### `container.read`

```text
Provider Plugin ID: core.container-service
Provider Capability: container.read
Capability Version: 1.0.0
Manifest provides entry: provide
Allowed Operations: status, list, inspect, logs, images, volumes, networks
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: container.runtime
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=low, requires_confirmation=no；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 只读容器/镜像/卷/网络信息；受宿主 container.runtime 与平台限制
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `container.control`

```text
Provider Plugin ID: core.container-service
Provider Capability: container.control
Capability Version: 1.0.0
Manifest provides entry: provide
Allowed Operations: start, stop, restart, kill, remove, image_pull, image_remove, volume_create, volume_remove, network_create, network_remove
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: container.runtime
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=high, requires_confirmation=yes；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 改变容器/镜像/卷/网络状态，高风险需确认；不能扩大调用方权限
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `container.create`

```text
Provider Plugin ID: core.container-service
Provider Capability: container.create
Capability Version: 1.0.0
Manifest provides entry: provide
Allowed Operations: create, run
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: container.runtime
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=high, requires_confirmation=yes；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 创建/运行容器，受镜像、端口、卷与环境限制；明文密码不落盘
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `database.read`

```text
Provider Plugin ID: core.database-service
Provider Capability: database.read
Capability Version: 1.0.0
Manifest provides entry: provide
Allowed Operations: engines, databases, tables, users
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: database.client
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=low, requires_confirmation=no；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 只读数据库元数据；连接凭据不返回给插件
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `database.manage`

```text
Provider Plugin ID: core.database-service
Provider Capability: database.manage
Capability Version: 1.0.0
Manifest provides entry: provide
Allowed Operations: execute
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: database.client
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=high, requires_confirmation=yes；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 执行受限单条 SQL；结果有界且不含凭据
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `system.user.read`

```text
Provider Plugin ID: core.user-service
Provider Capability: system.user.read
Capability Version: 1.0.0
Manifest provides entry: provide_user_read
Allowed Operations: list
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: system.account.read
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=low, requires_confirmation=no；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 列出本地 OS 用户（uid/gid/home/shell/组）
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `system.user.write`

```text
Provider Plugin ID: core.user-service
Provider Capability: system.user.write
Capability Version: 1.0.0
Manifest provides entry: provide_user_write
Allowed Operations: apply
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: system.account.write
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=high, requires_confirmation=yes；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 结构化用户变更；密码只透传不落盘
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `system.group.read`

```text
Provider Plugin ID: core.user-service
Provider Capability: system.group.read
Capability Version: 1.0.0
Manifest provides entry: provide_group_read
Allowed Operations: list
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: system.account.read
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=low, requires_confirmation=no；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 列出本地 OS 组
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `system.group.write`

```text
Provider Plugin ID: core.user-service
Provider Capability: system.group.write
Capability Version: 1.0.0
Manifest provides entry: provide_group_write
Allowed Operations: apply
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: system.account.write
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=high, requires_confirmation=yes；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 结构化组变更
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `backup.stream`

```text
Provider Plugin ID: core.backup-service
Provider Capability: backup.stream
Capability Version: 1.0.0
Manifest provides entry: provide_stream
Allowed Operations: open_read, read, close, open_write, write
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: filesystem.stream
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=high, requires_confirmation=yes；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 分块读写文件；owner 绑定，路径根授权由 Core 校验
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `backup.archive`

```text
Provider Plugin ID: core.backup-service
Provider Capability: backup.archive
Capability Version: 1.0.0
Manifest provides entry: provide_archive
Allowed Operations: create, extract
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: filesystem.archive
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=high, requires_confirmation=yes；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 归档创建/解压；拒绝路径穿越与符号链接逃逸
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `backup.copy`

```text
Provider Plugin ID: core.backup-service
Provider Capability: backup.copy
Capability Version: 1.0.0
Manifest provides entry: provide_copy
Allowed Operations: copy
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: filesystem.copy
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=high, requires_confirmation=yes；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 复制文件/目录树；拒绝路径穿越
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `backup.hash`

```text
Provider Plugin ID: core.backup-service
Provider Capability: backup.hash
Capability Version: 1.0.0
Manifest provides entry: provide_hash
Allowed Operations: hash
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: filesystem.hash
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=low, requires_confirmation=no；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 流式计算 sha256/sha512
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

### `backup.transfer`

```text
Provider Plugin ID: core.backup-service
Provider Capability: backup.transfer
Capability Version: 1.0.0
Manifest provides entry: provide_transfer
Allowed Operations: create_download, create_upload
Input Schema: 见 Core sdk/host-api.schema.json 对应 capability/operation（冻结，不在插件仓库复制修改）
Output Schema: 见 Core sdk/host-api.schema.json（统一 {ok,data} / 结构化错误码）
Error Codes: 由 Core capability Broker 映射（权限拒绝/参数无效/不支持/Provider 不可用等标准错误）
Required Host API Capabilities: filesystem.transfer
Provider Dependencies: 无
File-root / identity propagation: 由 Core 按原调用用户/插件身份与文件根授权传递；Provider 不扩大授权
Permission Requirements: risk=high, requires_confirmation=yes；调用方需在 manifest capabilities/requires 声明
Platform Constraints: 短时 HMAC 下载链接 / 一次性上传链接
Compatibility Policy: SemVer 1.x；能力不兼容变更需提升 capability 主版本并更新 Registry
Owner: NexPanel Core / Provider Foundation（仓库维护者 zhangsen0）
Status: frozen
```

## 冻结说明

- 上述 14 个 capability 的提供方、版本、entrypoint、operations 与官方 manifest 完全一致（`plugin build`/`plugin test` 校验通过）。
- 本轮业务插件不得自行 `provides` 任何 capability；所有 19 个业务插件 manifest 的 `provides` 均为空，`requires` 仅引用上表 capability 且版本为 `1.0.0`。
- Gate 0：上述范围由本次交付冻结；缺口见 Capability Gap 报告，不宣称已实现。
