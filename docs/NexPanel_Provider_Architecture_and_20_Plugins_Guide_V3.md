# NexPanel 官方 Provider 与业务插件开发指南（V3）

> 文档用途：供多个 AI Agent 并行开发 NexPanel 官方业务插件。\
> 基准仓库：`zhangsen0/nexpanel` + `zhangsen0/nexpanel-plugins`\
> 编写原则：**不修改 NexPanel Core；优先通过官方 Provider
> 插件组合扩充能力，再由业务插件消费。**\
> 基准接口：NexPanel 0.1.0 / Host API v1 / `plugin.json` schema v1。\
> 文档版本：3.0\
> 核对日期：2026-12-30\
> 本版本新增：Provider 间正式依赖、组合调用、Provider
> 分层路线图、依赖矩阵与安全契约。

------------------------------------------------------------------------

## 0. 最重要的开发边界

本指南覆盖已确认的 20 个插件需求。所有 Agent 必须遵守以下规则：

1.  只允许提交 `nexpanel-plugins` 仓库中的插件源码、插件 UI、插件
    README、插件测试和市场元数据。
2.  不得修改 `nexpanel` 核心仓库中的 Go 源码、SDK、Host API
    Schema、NVM、OS Adapter、Shell Bridge、核心
    UI、数据库结构或核心测试。
3.  不得自行增加 Host API
    名称、Capability、Operation、参数或返回字段；必须以核心仓库
    `sdk/host-api.schema.json` 和插件开发手册为准。
4.  插件只能通过 NVM 中的
    `panel.core.invoke()`、`panel.storage.*`、`panel.jobs.enqueue()`、`panel.events.publish()`、`panel.logs.write()`、`panel.http.request()`
    使用平台能力。
5.  插件不得执行
    Shell、PowerShell、批处理、任意进程、原生二进制、动态库、FFI；不得自行打开
    Socket；不得通过 UI 的 `fetch`、XHR、WebSocket、EventSource
    访问网络。
6.  插件 UI 只能通过 `NexPanel.invoke()` 调用本插件入口，再由 NVM
    入口调用 Host API。iframe 的 CSP 禁止直接网络连接。
7.  文件操作必须使用明确声明的 `filesystem.*` 或官方 Provider
    能力，并由管理员为**消费方插件
    ID**配置授权根目录。不能通过路径拼接、符号链接或 Provider
    代调用扩大授权范围。
8.  任何现有能力无法支持的需求，标记为"核心能力缺口 /
    当前不可实现"，停止该部分开发。不得以私有接口、命令执行、外部守护进程或远程脚本绕过。
9.  本任务不修改 NexPanel Core。可以新增官方 Provider 插件，但只能导出
    Host API Schema 已标记 `provider: true`
    的能力；如果缺少底层原语或目标 capability 未开放 Provider
    标记，必须记录为当前不可实现，不得假设仅靠插件可以突破。
10. "宝塔式交互"只指信息架构与交互范式，不复制宝塔商标、专有图标、源码或受保护素材。

### 0.1 仓库职责

-   核心仓库：<https://github.com/zhangsen0/nexpanel>
    -   只读参考：架构、接口、SDK Schema、CLI、测试基线。
-   插件仓库：<https://github.com/zhangsen0/nexpanel-plugins>
    -   唯一插件源码仓库。
    -   官方市场元数据也在同一仓库：`index.json`、`categories.json`、`plugins/<plugin-id>.json`、`schemas/`、`signatures/`。
    -   不创建独立的 `nexpanel-market` 仓库。

生产核心不内嵌插件实现；核心插件和业务插件通过官方市场独立安装、升级、回滚和卸载。`builtin-plugins/`
在核心仓库只是测试夹具快照，不是生产插件源码。

### 0.2 当前已存在的官方插件 / Provider

  插件                         职责
  ---------------------------- -----------------------------------------
  `core.dashboard`             仪表盘
  `core.file-manager`          文件管理 UI
  `core.process-manager`       进程管理 UI
  `core.task-center`           任务中心 UI
  `core.plugin-center`         插件中心 UI
  `core.container-service`     提供 `container.*`
  `core.database-service`      提供 `database.*`
  `core.user-service`          提供 `system.user.*` / `system.group.*`
  `core.backup-service`        提供 `backup.*`
  `example.hello`              示例
  `example.nginx-manager`      示例 Nginx 管理插件
  `example.scheduled-backup`   示例计划备份

官方服务 Provider 没有导航
UI。面向用户的管理界面应作为独立消费方插件开发。

------------------------------------------------------------------------

## 1. 真实插件运行模型

### 1.1 NVM 与 Host API

插件业务入口由 NexScript 编译为 `module.nvm`，在核心进程内的受限 NVM
中运行。插件不能直接访问 OS。核心对每次 Host API
调用重新校验用户能力、插件已批准能力、参数、路径根目录，并执行审计。

主要 Host 调用：

``` text
panel.core.invoke(capability, operation, args)
panel.storage.get(namespace, key)
panel.storage.put(namespace, key, value)
panel.storage.delete(namespace, key)
panel.jobs.enqueue(handler, args, schedule)
panel.events.publish(topic, payload)
panel.logs.write(level, message, fields)
panel.http.request(profile, request)
```

普通插件调用 `panel.core.invoke()` 时，Capability 和 Operation
必须是字面量，供 SDK 静态检查。不要动态拼接能力名或操作名。

### 1.2 已核实的核心原语能力

以下是接口级能力，不代表每个普通插件都应直接申请。官方 Provider
已封装的高层能力优先使用 Provider。

  ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
  能力                                                    已知操作                                                                                                                                                                       说明
  ------------------------------------------------------- ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ ---------------------------------
  `system.info.read`                                      `identity`                                                                                                                                                                     面板、OS、主机身份

  `system.capabilities.read`                              `list`                                                                                                                                                                         OS Adapter 支持能力报告

  `system.metrics.read`                                   `metrics`                                                                                                                                                                      CPU、内存、负载、磁盘、网络摘要

  `system.disk.read`                                      `list`                                                                                                                                                                         挂载磁盘容量与使用量

  `system.process.read`                                   `list`                                                                                                                                                                         进程表

  `system.process.signal`                                 `signal`                                                                                                                                                                       受控进程信号，高风险

  `system.service.read`                                   `list`                                                                                                                                                                         服务状态

  `system.service.control`                                `control`                                                                                                                                                                      启停/重启/重载服务，高风险

  `system.network.read`                                   `interfaces`, `routes`                                                                                                                                                         网卡和路由

  `system.network.apply`                                  `apply`, `confirm`, `rollback`                                                                                                                                                 网络变更事务，Linux 首批支持

  `system.firewall.read`                                  `status`                                                                                                                                                                       防火墙状态/规则摘要

  `system.firewall.apply`                                 `apply`, `confirm`, `rollback`                                                                                                                                                 防火墙规则事务，Linux 首批支持

  `system.scheduler.read`                                 `list`                                                                                                                                                                         OS 计划任务列表

  `system.scheduler.apply`                                `apply`                                                                                                                                                                        创建/更新 OS 计划任务

  `package.query`                                         `query`, `managers`                                                                                                                                                            查询包管理器/软件包

  `package.install`                                       `install`                                                                                                                                                                      包安装；需核心配置
                                                                                                                                                                                                                                         `allow_package_install=true`

  `filesystem.list/stat/read/write/mkdir/delete/rename`   对应文件操作                                                                                                                                                                   受管理员授权根目录限制

  `filesystem.permissions.read/write`                     `read`, `write`                                                                                                                                                                权限/所有者；写入高风险

  `filesystem.acl.read/write`                             `read`, `write`                                                                                                                                                                ACL；写入高风险

  `filesystem.stream`                                     `open_read`, `read`, `open_write`, `write`, `close`                                                                                                                            有界分块文件流，不是终端流

  `filesystem.archive`                                    `create`, `extract`                                                                                                                                                            tar / tar.gz / zip 等受限归档操作

  `filesystem.copy/hash/transfer`                         `copy`, `hash`, `create_download`, `create_upload`                                                                                                                             传输接口当前存在 Shell Bridge
                                                                                                                                                                                                                                         暴露限制

  `container.runtime`                                     status/list/inspect/logs/images/volumes/networks/start/stop/restart/kill/remove/image_pull/image_remove/volume_create/volume_remove/network_create/network_remove/create/run   底层原语，普通插件应使用 Provider

  `database.client`                                       engines/databases/tables/users/execute                                                                                                                                         底层原语，普通插件应使用 Provider

  `system.account.read/write`                             users/groups/user_apply/group_apply                                                                                                                                            底层原语，普通插件应使用 Provider

  `tasks.read` / `tasks.cancel`                           list/get/logs/cancel                                                                                                                                                           面板任务队列

  `market.read/manage/refresh`                            sources/plugins/status/add_source/remove_source/refresh                                                                                                                        插件市场管理

  `plugin.read/install/update`                            list/get/install/update/rollback                                                                                                                                               插件管理
  ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

### 1.3 官方 Provider 高层能力

  ------------------------------------------------------------------------------
  Provider                   高层 Capability             操作
  -------------------------- --------------------------- -----------------------
  `core.container-service`   `container.read`            `status`, `list`,
                                                         `inspect`, `logs`,
                                                         `images`, `volumes`,
                                                         `networks`

  `core.container-service`   `container.control`         `start`, `stop`,
                                                         `restart`, `kill`,
                                                         `remove`, `image_pull`,
                                                         `image_remove`,
                                                         `volume_create`,
                                                         `volume_remove`,
                                                         `network_create`,
                                                         `network_remove`

  `core.container-service`   `container.create`          `create`, `run`

  `core.database-service`    `database.read`             `engines`, `databases`,
                                                         `tables`, `users`

  `core.database-service`    `database.manage`           `execute`

  `core.user-service`        `system.user.read/write`    `list`, `apply`

  `core.user-service`        `system.group.read/write`   `list`, `apply`

  `core.backup-service`      `backup.stream`             `open_read`, `read`,
                                                         `close`, `open_write`,
                                                         `write`

  `core.backup-service`      `backup.archive`            `create`, `extract`

  `core.backup-service`      `backup.transfer`           `create_download`,
                                                         `create_upload`

  `core.backup-service`      `backup.copy`               `copy`

  `core.backup-service`      `backup.hash`               `hash`
  ------------------------------------------------------------------------------

消费方插件必须同时在 `capabilities` 与 `requires` 声明 Provider
capability；`requires.version` 是 capability 版本。当前官方 Provider
capability 版本为 `1.0.0`。普通管理插件优先申请高层 Provider
capability；低层原语仅供官方 Provider 实现服务时使用。Provider
组合调用必须遵守第 10 节。

### 1.4 重要 UI / 传输限制

-   插件 iframe 使用 sandbox 与严格 CSP，`connect-src 'none'`。
-   UI 不能 `fetch`、XHR、WebSocket、EventSource 或直接连接任何主机。
-   长任务应使用 `panel.jobs.enqueue()`，然后通过 `tasks.read`
    或插件自己的状态查询轮询。
-   不得使用 SSE / WebSocket。
-   `filesystem.transfer` / `backup.transfer` 可生成签名 URL，但 Shell
    Bridge 当前没有向插件 iframe 暴露打开、下载、上传接口。不能在 UI
    中假装已完成大文件下载/上传。
-   `filesystem.stream` 是文件句柄分块读写，不是 PTY、SSH、WebSocket
    或实时终端通道。

------------------------------------------------------------------------

## 2. 插件开发标准流程

### 2.1 目录与命名

业务插件放在：

``` text
plugins/<category>/<plugin-name>/
```

插件 ID 使用稳定、反向域名风格，例如：

-   `server.ssh-hosts`
-   `server.service-manager`
-   `web.site-manager`
-   `web.ssl-manager`
-   `database.mysql-manager`
-   `security.firewall-manager`

普通业务插件不得使用 `core.*`；该命名空间仅供官方核心插件使用。官方新增
Provider 插件使用 `core.*`，并通过官方市场签名发布。

### 2.2 工具链

在 `nexpanel-plugins` 仓库中：

``` bash
./scripts/get-nexpanel.sh
./scripts/build-one.sh plugins/<category>/<name>
./scripts/check-all.sh
```

可通过 `NEXPANEL_CLI=/path/to/nexpanel` 指定本地 CLI。

不要提交
`module.nvm`、`dist/`、签名文件或私钥；这些由构建/发布流程生成。插件包不得包含原生二进制、脚本、动态库或任意远端下载器。

### 2.3 Manifest / 菜单

`plugin.json` 需声明插件元数据、平台、入口、权限和 UI 导航。导航支持
`group_id` 与 `items`，每个 item 可有
`id/title/icon/route/order/required_capabilities`。因此可以实现一级菜单分组和二级菜单项，启用插件后菜单自动出现。

示意：

``` json
{
  "schema_version": 1,
  "id": "server.service-manager",
  "name": "服务管理",
  "version": "1.0.0",
  "description": "查看和控制主机服务",
  "api_version": "1",
  "min_core_version": "0.1.0",
  "platforms": ["linux/amd64", "linux/arm64"],
  "entrypoints": {
    "api": "handle_api"
  },
  "ui": {
    "entry": "ui/index.html",
    "navigation": {
      "group_id": "server",
      "items": [
        {
          "id": "service-list",
          "title": "服务列表",
          "icon": "settings",
          "route": "services",
          "order": 10,
          "required_capabilities": ["system.service.read"]
        }
      ]
    },
    "routes": ["services"]
  },
  "capabilities": ["system.service.read"],
  "limits": {
    "memory_bytes": 4194304,
    "fuel_per_call": 1000000,
    "timeout_ms": 5000,
    "max_output_bytes": 1048576
  }
}
```

上例仅为结构示意。实际 Capability、Operation、参数、平台支持必须以当前
Schema 和 `nexpanel plugin api explain` 为准。

### 2.4 UI 交互规范

每个页面必须具备：

-   loading、empty、error、retry 状态。
-   表格搜索、筛选、分页（数据量较大时）。
-   危险操作二次确认。
-   暗色/亮色主题兼容。
-   390px / 420px 窄屏可用。
-   API 返回值防御式处理。
-   使用 `textContent` / `createElement` 渲染服务器数据，避免 XSS。
-   不输出密码、Token、私钥或敏感连接参数到页面、日志或浏览器控制台。
-   多菜单路由由 `NexPanel.ready()` 返回的路由信息分发。
-   UI 只调用本插件导出入口，不得直连外部服务。

### 2.5 数据、任务和凭据

-   `panel.storage` 只存插件自有 JSON-like KV；单值最大 1 MiB；不具备跨
    key 事务和加密能力。
-   不在 KV、任务参数、日志中保存密码、私钥、Token。
-   长任务由 `panel.jobs.enqueue()` 调度；handler 必须是本插件导出函数。
-   HTTP API 只能使用管理员配置的 `http_profiles`，并由管理员为插件 ID
    配置 `allowed_plugins`、域名白名单、字节上限和超时。
-   `panel.http.request` 只支持受限 HTTPS 请求；不是任意
    Socket，也不允许默认访问私网/localhost。

### 2.6 危险操作

删除文件、服务启停、容器控制/创建、SQL
执行、用户/组写入、权限修改、网络/防火墙变更等必须在 UI
明确确认。网络和防火墙采用 apply → confirm / rollback 两阶段事务，UI
不得省略确认。

------------------------------------------------------------------------

## 3. 20 个插件的真实可行性与开发范围

标记说明：

-   **可实现**：现有接口足以完成主要目标。
-   **部分实现**：可以做一部分，但必须在 UI / README 明示边界。
-   **受限 / 不可实现**：核心现有接口没有相应能力，不得绕过。

  ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
                     \# 插件             现有接口映射                                                                                            结论
  --------------------- ---------------- ------------------------------------------------------------------------------------------------------- ----------------------------------------------------------------------------------
                      1 WebSSH 网页 SSH  无 PTY / SSH session / terminal input-output API；`filesystem.stream` 仅文件流                          受限 / 不可实现完整 WebSSH
                        终端                                                                                                                     

                      2 SSH 主机管理     `panel.storage` 可存非敏感主机标签；`panel.http.request` 仅可访问管理员白名单 HTTPS API                 部分实现：主机清单/标签，不可发起 SSH 连接或执行命令

                      3 服务管理增强     `system.service.read.list`、`system.service.control.control`、`system.capabilities.read.list`           可实现服务列表、状态、启停/重启；不可编辑任意服务单元文件并执行命令

                      4 网站管理         `filesystem.*`（管理员授权 roots）、`system.service.*`、`package.*`                                     部分实现：站点目录/配置文件辅助管理；没有专用 Nginx/Apache 虚拟主机 API、配置校验
                                                                                                                                                 API

                      5 SSL 证书管理     `filesystem.*`、`panel.jobs`、管理员白名单 `panel.http.request`                                         部分实现：证书文件/到期信息/受限 ACME API 流程；无专用 ACME/监听器/自动 reload
                                                                                                                                                 能力

                      6 PHP 多版本管理   `package.query`、`package.install`、`system.service.*`、`filesystem.*`                                  部分实现：包查询/安装、服务状态；无 PHP-FPM 池/版本切换/扩展配置专用 API

                      7 DNS 管理         `panel.http.request`（管理员配置 HTTPS profile）+ `panel.storage` + `panel.jobs`                        部分实现：可对已白名单 DNS 服务商 API 做记录管理；不能直接访问任意 DNS
                                                                                                                                                 服务器或任意网络

                      8 MySQL / MariaDB  `database.read`、`database.manage`                                                                      可实现引擎探测、库/表/用户列表、受限 SQL 执行；依赖宿主机 mysql/mariadb 客户端
                        管理                                                                                                                     

                      9 PostgreSQL 管理  `database.read`、`database.manage`                                                                      可实现引擎探测、库/表/用户列表、受限 SQL 执行；依赖宿主机 psql 客户端

                     10 Redis 管理       无 Redis database Provider / Redis command API；`database.read.engines` 当前列出的引擎为                受限 / 不可实现完整 Redis 管理
                                         MySQL/MariaDB、Postgres                                                                                 

                     11 Docker 管理      `container.read/control/create`                                                                         可实现容器、镜像、卷、网络、日志、生命周期和单容器创建；前提是宿主机有
                                                                                                                                                 Docker/Podman

                     12 应用商店 /       `container.read/control/create` + 插件自身静态应用目录/市场数据                                         部分实现：模板化单/多容器创建；没有 Docker Compose
                        一键部署                                                                                                                 原生能力、编排事务或任意安装脚本

                     13 Git 项目部署     `panel.http.request`、`filesystem.*`、`panel.jobs`                                                      部分实现：从白名单 HTTPS 源下载文件/归档并写入授权目录；无 git
                                                                                                                                                 clone、构建命令、npm/composer 执行能力

                     14 防火墙管理       `system.firewall.read.status`、`system.firewall.apply.apply/confirm/rollback`                           可实现 Linux 支持后端的规则状态与事务修改；必须两阶段确认；Windows apply
                                                                                                                                                 不在当前支持平台矩阵

                     15 入侵防护         `system.process.read`、`system.service.*`、`system.firewall.*`、可用日志读取能力需按 Schema 核实        部分实现：进程/服务/防火墙巡检和规则处置；无完整 IDS/IPS、文件实时监控、内核级拦截
                                                                                                                                                 API

                     16 服务器监控增强   `system.metrics.read`、`system.disk.read`、`system.process.read`、`system.network.read`、`panel.jobs`   可实现快照、历史采样、阈值与通知记录；历史数据由插件自有
                                                                                                                                                 KV/任务采集，不能宣称核心提供实时流

                     17 日志中心         `logs.read` 若在当前 Host API Schema 中可用；`filesystem.*` 仅在授权 roots 内                           部分实现：以已公开日志能力为准；无授权日志读取时只能浏览用户授权目录内的日志文件

                     18 备份管理增强     `backup.stream/archive/transfer/copy/hash`、`panel.jobs`                                                部分实现：备份/归档/校验/复制/任务；大文件 UI 下载上传受 Shell Bridge 限制

                     19 FTP / SFTP 管理  `system.user.*` / `system.group.*`                                                                      部分实现：本地系统用户/组管理；FTP 服务配置、虚拟账号、配额、SFTP
                                                                                                                                                 子系统配置均无专用 API

                     20 反向代理管理     `filesystem.*`、`system.service.*`、`package.*`                                                         部分实现：在授权目录编辑配置文件、查看服务状态、重启服务；无 Nginx/Apache
                                                                                                                                                 专用配置校验/虚拟主机 API
  ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------

### 3.1 插件 1：WebSSH 网页 SSH 终端

**目标体验** -
浏览器终端、连接会话列表、终端尺寸调整、复制粘贴、断开重连。

**当前可做** - 只能做 SSH 主机资料管理
UI（主机别名、地址、端口、标签等非敏感信息）。 -
可以为将来的外部连接器保存非敏感连接元数据。

**明确不能做** - 不能创建 SSH/TCP Socket。 - 不能创建 PTY、交互式 Shell
或双向终端流。 - `filesystem.stream` 不是终端流。 - UI 不允许 WebSocket
/ EventSource / fetch。 - 不能启动 `ssh` 命令或外部代理进程。

**验收** - 若实现为主机资料页，名称必须改为"SSH 主机清单/管理"，不得标注
WebSSH、终端或远程命令执行。 - 完整 WebSSH
作为当前不可实现项记录，不提交伪终端实现。

### 3.2 插件 2：SSH 主机管理

**可实现范围** - 主机别名、地址、端口、备注、标签、环境分组。 - 插件私有
KV 保存非敏感字段。 - 凭据只可在运行时输入；不得写入
KV、任务参数、日志。 - 可选：通过管理员配置的 HTTPS profile
调用受信任的第三方资产 API。

**不可实现** - SSH 连通性检测、远程命令、密钥文件读取、SSH
隧道、远程文件管理。 - 不得把普通 HTTPS 请求伪装为 SSH 能力。

### 3.3 插件 3：服务管理增强

**Capability** - `system.service.read` / `system.service.control` -
`system.capabilities.read`

**页面** - 服务列表、状态、服务名搜索、运行状态筛选。 -
服务详情展示接口返回字段。 - 启动/停止/重启/重载（仅当底层 Adapter
对该平台支持）。 - 操作前确认，操作后刷新状态并显示错误码。

**边界** - 不编辑任意 systemd unit / Windows Service 注册信息。 -
不执行服务命令，不保证所有 Linux 发行版服务字段一致。 - `UNSUPPORTED`
必须原样呈现为平台不支持。

### 3.4 插件 4：网站管理

**可实现范围** -
在管理员给插件授权的站点根目录中列出站点目录、读写站点配置文件、创建目录、重命名、删除（危险操作确认）。 -
站点信息、域名、目录、备注等元数据存插件 KV。 - 通过 `system.service.*`
查看/控制 Nginx 等服务（仅服务管理器已识别时）。

**边界** - 当前没有专用 Nginx / Apache vhost CRUD API。 -
没有配置语法校验、配置测试、自动 reload 前检查接口。 - 不得执行
`nginx -t`、`apachectl` 或任意命令。 -
网站创建向导只能提供文件/目录辅助流程，不得声称已完整配置并启用 Web
Server。

### 3.5 插件 5：SSL 证书管理

**可实现范围** -
管理员授权目录中的证书/私钥文件列表、元数据、到期时间展示（证书解析能力需由当前
NexScript 可用字符串处理能力实现；不能假设有 X.509 原生 API）。 -
通过管理员预先配置的 HTTPS profile 调用已白名单的 ACME/DNS 服务商
API。 - 使用任务队列做轮询、状态记录。

**边界** - 不存在专用 ACME capability。 - 不保证 HTTP-01 challenge
自动写入 Web Server，也不保证自动 reload。 - 私钥不能写入 KV、日志或任务
args。 - 如果当前语言/Host API
无法安全处理证书签发与安装全流程，则只做证书文件/到期信息管理，签发功能标记不可用。

### 3.6 插件 6：PHP 多版本管理

**可实现范围** - `package.query` 查询软件包与包管理器。 -
`package.install` 在管理员允许时安装指定包。 -
`system.service.read/control` 查看/控制已注册的 PHP-FPM 服务。 -
授权目录内配置文件读写（管理员确认）。

**边界** - 不保证所有发行版 PHP 包命名统一。 - 没有 PHP-FPM pool 专用
API、扩展管理 API、站点 PHP 版本绑定 API。 - 不得执行
apt/yum/dnf、php、php-fpm 等命令。

### 3.7 插件 7：DNS 管理

**可实现范围** - DNS 服务商账户/区域/记录的 UI 和插件 KV 元数据。 -
对管理员配置并白名单的服务商 HTTPS API 使用 `panel.http.request`。 -
定时同步任务使用 `panel.jobs.enqueue()`。

**边界** - 插件 UI 不得直接访问 DNS 服务商。 - 不能任意访问 UDP/TCP
53，不能直接查询任意 DNS 服务器。 - 每个服务商需要管理员配置允许的 HTTPS
Host；无 profile 时显示"未配置连接权限"。 - 凭据不能写入
KV、任务参数或日志。

### 3.8 插件 8：MySQL / MariaDB 管理

**Capability** - `database.read` - `database.manage`

**可实现** - 检测本地支持的数据库客户端引擎。 -
列出数据库、表、数据库账号。 - 执行有界 SQL；高风险操作确认。 -
连接对象支持
engine、host、port、user、password、database、socket、ssl_mode 等 Schema
字段。

**边界** - 宿主机需安装 MySQL/MariaDB 客户端；未安装时 `UNSUPPORTED`。 -
不得保存密码到 `panel.storage` 或任务 args。 -
不得宣称提供数据库服务端安装、配置文件管理、主从复制、备份恢复等不存在的专用
API。

### 3.9 插件 9：PostgreSQL 管理

与 MySQL 管理采用相同 Provider：`database.read` / `database.manage`。

**可实现** - 引擎检测、数据库/表/用户列表、SQL 执行。 - 通过连接对象指定
`engine: "postgres"`。

**边界** - 依赖宿主机 `psql` 客户端。 - 不得声称有 PostgreSQL
服务端配置、复制、扩展安装、pg_hba.conf 自动管理 API。

### 3.10 插件 10：Redis 管理

**当前结论：不可实现完整 Redis 管理。**

当前 `database.read.engines` 明确列出的引擎是
MySQL/MariaDB、Postgres；没有 Redis Provider，也没有 Redis command API。

可选降级： - 只做 Redis 服务状态页：若 `system.service.read` 能发现
Redis 服务，则显示服务状态；`system.service.control`
仅按已授权能力控制服务。 - 不显示 Key
浏览、命令行、内存分析、慢查询、用户权限等未支持功能。 - 不得通过网络
Socket、redis-cli、Shell 或 HTTP 假接口绕过。

### 3.11 插件 11：Docker 管理

**Capability** - `container.read` - `container.control` -
`container.create`

**可实现** - 容器状态/列表/详情/日志。 - 镜像、卷、网络列表。 -
容器启动、停止、重启、kill、删除。 - 镜像 pull/remove。 -
创建/运行单容器，支持
image、command、env、ports、volumes、labels、network、restart、memory_limit_mb、cpus
等 Schema 字段。

**边界** - 宿主机必须安装 Docker 或 Podman。 - 不得直接申请底层
`container.runtime`。 -
`privileged`、挂载卷、端口暴露等高风险选项必须明确二次确认。 -
不得把容器管理 UI 做成可执行任意主机命令的入口。

### 3.12 插件 12：应用商店 / 一键部署

**可实现范围** - 应用模板目录（插件内静态
JSON/资源或市场静态元数据）。 - 模板参数表单。 - 通过 `container.create`
的 `run/create` 操作部署单个容器。 - 多容器应用可按顺序调用多个
`run`，并记录每一步结果；失败时展示部分部署状态。

**边界** - 没有 Docker Compose API、Stack API、编排事务或回滚事务。 -
不得调用 compose 命令、下载并执行安装脚本。 -
应用模板只能使用结构化容器参数，不得内嵌任意主机脚本。 -
明确提示多容器部署不是原子事务。

### 3.13 插件 13：Git 项目部署

**可实现范围** - 通过管理员配置的 HTTPS profile 下载白名单 GitHub/Git
服务商提供的归档文件。 - 使用授权文件能力写入指定项目目录。 -
使用任务队列做下载、校验、解包和状态跟踪（仅在已有 Host API
支持的操作范围内）。 - 可展示版本号、归档来源、部署目录和历史任务记录。

**边界** - 无 Git clone / checkout / commit / branch 操作 API。 -
无任意构建命令、npm install、composer、make、脚本执行能力。 -
无通用部署进程、进程守护或发布切换 API。 - 不得声称是完整 CI/CD 或完整
Git 部署平台。

### 3.14 插件 14：防火墙管理

**Capability** - `system.firewall.read` - `system.firewall.apply`

**可实现** - 读取防火墙后端状态与规则摘要。 - 以完整规则集合提交
apply。 - apply 后必须展示待确认状态，并允许 confirm 或 rollback。 -
连接可能中断时提示用户保留回滚窗口。

**边界** - 当前 `system.firewall.apply` 平台矩阵是 Linux amd64/arm64。 -
Windows 仅有 read 能力时，不得显示可编辑按钮。 - 不得 apply 后自动
confirm；不得跳过确认。 - 不得自行调用 iptables/nft/ufw/PowerShell。

### 3.15 插件 15：入侵防护

**可实现范围** - 通过
`system.process.read`、`system.service.read`、`system.firewall.read`
做定期巡检。 - 基于巡检结果生成告警记录、白名单/忽略规则（插件自有
KV）。 - 对已支持的防火墙规则采用显式确认的事务处置。 - 任务由
`panel.jobs.enqueue()` 运行，结果轮询展示。

**边界** - 不得宣称是完整 IDS/IPS。 -
没有内核模块、实时文件监控、网络包捕获、实时
Socket、进程行为钩子或自动封禁 API。 - 日志采集只允许使用当前 Schema
明确提供的日志能力或授权文件目录；不允许猜测 `logs.read` 参数。 -
自动封禁默认关闭，任何防火墙改动必须显式确认。

### 3.16 插件 16：服务器监控增强

**Capability** - `system.metrics.read` - `system.disk.read` -
`system.process.read` - `system.network.read` - 可选 `tasks.read`

**可实现** - CPU、内存、负载、磁盘、网络接口快照。 -
插件定时采样，保存低频历史数据。 - 阈值告警、历史趋势、采集任务状态。 -
设置采样周期、保留窗口和最大数据点数，限制 KV 增长。

**边界** - Host API 返回快照，不是实时推送流。 - 不得使用
WebSocket/SSE。 - 不得以过高频率轮询造成 VPS 负载或存储膨胀。 -
不得声称具备进程级完整历史指标，除非接口真实返回该数据。

### 3.17 插件 17：日志中心

**开发前检查** - 必须从 `sdk/host-api.schema.json` 核对是否存在
`logs.read`，并用 `nexpanel plugin api explain` 核实参数。 -
如果没有可读日志 API，则只能申请管理员授权的文件根目录，并使用
`filesystem.list/stat/read/stream` 读取明确目录内的日志文件。

**可实现范围** - 插件自身日志：通过 `panel.logs.write`
写入，展示本插件产生的记录（如果有对应读取接口则再做读取）。 -
授权目录内的日志文件浏览、按 offset/length 分段读取。 -
过滤、搜索只针对已读到的内容；不要把局部结果描述为全量索引。

**边界** - 不得读取授权目录外日志。 - 大文件传输不等于日志实时流。 -
无读取 API 时不能声称能查看核心审计日志或所有插件日志。

### 3.18 插件 18：备份管理增强

**Capability** - `backup.stream` - `backup.archive` - `backup.copy` -
`backup.hash` - `backup.transfer`（仅在实际 UI 通路可用时启用）

**可实现** - 在管理员授权根目录内创建 tar/tar.gz/zip 归档。 -
归档解压、复制、哈希校验。 - 分块流读写。 - 计划备份使用
`panel.jobs.enqueue()`；任务参数不得包含凭据。 -
备份记录、策略、保留数量和执行结果存插件 KV。

**边界** - 消费方插件自身必须配置 `plugin_file_roots`。 - 大文件
transfer URL 当前不能由插件 iframe
直接打开/下载/上传；不得显示虚假的"下载成功"。 -
解压覆盖、删除、恢复等高风险操作必须确认，默认拒绝覆盖。 - 不得直接申请
`filesystem.*` 取代官方 Provider。

### 3.19 插件 19：FTP / SFTP 管理

**可实现范围** - `system.user.read/write`、`system.group.read/write`
管理本地系统用户和组。 -
可提供账号清单、锁定/解锁、组成员管理等结构化操作。 - 可以在 UI
中维护"FTP 账号业务备注"，但不能把备注当作 FTP 服务状态。

**边界** - 当前没有 FTP 服务配置 API、虚拟用户 API、配额 API、SFTP
子系统配置 API。 - 不得写 vsftpd/proftpd
配置后宣称已完成服务配置；不得执行服务配置命令。 - 不得通过 Shell
或直接编辑未授权系统文件绕过。

### 3.20 插件 20：反向代理管理

**可实现范围** - 在管理员授权目录中浏览、读取、编辑反向代理配置文件。 -
使用 `system.service.read/control` 查看服务状态和受控重启。 -
维护站点/上游/域名元数据。

**边界** - 没有 Nginx/Apache 专用配置解析、语法校验、虚拟主机
CRUD、证书绑定或 reload 前测试 API。 - 不得执行
`nginx -t`、`apachectl configtest` 或任意命令。 - UI
必须明确提示"文件编辑不等于配置验证成功"。 - 不能保证编辑后服务 reload
成功；操作结果必须以 Host API 返回为准。

------------------------------------------------------------------------

## 4. 推荐插件依赖关系

不要为了方便让所有插件依赖所有 Provider。仅声明真正使用的能力。

  -----------------------------------------------------------------------------------------------------------------------------
  插件                                推荐依赖
  ----------------------------------- -----------------------------------------------------------------------------------------
  WebSSH / SSH 主机管理               无；仅用 storage

  服务管理增强                        `system.service.read`；需要控制时增加 `system.service.control`

  网站管理                            `filesystem.*`（如使用文件管理）+ `system.service.*`

  SSL 证书管理                        `filesystem.*`、`panel.jobs`；HTTPS profile 由管理员配置

  PHP 多版本管理                      `package.query` / `package.install`、`system.service.*`

  DNS 管理                            `panel.http.request` profile、`panel.jobs`

  MySQL / MariaDB                     `database.read`、`database.manage`

  PostgreSQL                          `database.read`、`database.manage`

  Redis                               仅 `system.service.*`（若只做服务状态降级页）

  Docker 管理                         `container.read/control/create`

  应用商店                            `container.read/control/create`

  Git 项目部署                        `panel.http.request`、授权文件能力、`panel.jobs`

  防火墙管理                          `system.firewall.read/apply`

  入侵防护                            `system.process.read`、`system.service.read`、`system.firewall.read`；处置时申请 apply

  服务器监控                          `system.metrics.read`、`system.disk.read`、`system.process.read`、`system.network.read`

  日志中心                            当前 Schema 明确支持的日志读取能力，或授权 `filesystem.*`

  备份管理增强                        `backup.*`

  FTP / SFTP 管理                     `system.user.*`、`system.group.*`

  反向代理管理                        授权文件能力 + `system.service.*`
  -----------------------------------------------------------------------------------------------------------------------------

如果某项 Capability 不在当前 SDK Schema / CLI 解释结果中，不得自行添加到
manifest。

------------------------------------------------------------------------

## 5. 多 Agent 并行开发规则

### 5.1 分工

可按业务域分配 Agent，但所有 Agent 都在同一个 `nexpanel-plugins`
仓库工作：

-   Agent A：服务管理、网站、SSL、PHP。
-   Agent B：MySQL/MariaDB、PostgreSQL、Redis。
-   Agent C：Docker、应用商店。
-   Agent D：DNS、Git 项目部署。
-   Agent E：防火墙、入侵防护、监控、日志。
-   Agent F：备份、FTP/SFTP、反向代理。
-   WebSSH：只允许先做可行性报告或 SSH
    主机清单降级版，不允许实现伪终端。

### 5.2 每个 Agent 的交付物

每个插件必须提交：

``` text
plugins/<category>/<plugin-name>/
  plugin.json
  source/
    main.nxs
  ui/
    index.html
    main.js
    style.css
  README.md
  tests/
```

实际目录以当前模板生成结果为准，不要为了符合示例擅自更改工具链约定。

### 5.3 每个 Agent 开工前必须报告

1.  插件 ID 与目录。
2.  使用的每个 Capability / Operation。
3.  对应的 Schema 位置与参数结构。
4.  是否依赖官方 Provider；Provider 是否已存在。
5.  平台矩阵。
6.  高风险操作与确认流程。
7.  不支持的功能与 UI 降级文案。
8.  是否需要管理员配置 roots / HTTP profile / `allow_package_install`。

### 5.4 禁止事项

-   不改核心仓库。
-   不修改 SDK / Schema。
-   不新增 Host API。
-   不创建 `nexpanel-market`。
-   不新增常驻进程、守护进程或外部服务。
-   不调用 Shell / PowerShell / 子进程。
-   不使用浏览器直接网络 API。
-   不写死不存在的 Capability / Operation。
-   不伪造返回数据或成功状态。
-   不把凭据放入 KV、日志或任务参数。
-   不提交私钥、签名文件、构建产物。

------------------------------------------------------------------------

## 6. 测试与验收

### 6.1 基础质量门禁

每个插件至少通过：

``` bash
./scripts/build-one.sh plugins/<category>/<name>
```

全仓库合并前：

``` bash
./scripts/check-all.sh
```

此外必须通过：

-   manifest schema 校验。
-   NVM 编译与验证。
-   Host API 名称、Capability 和 Operation 静态校验。
-   最小权限校验。
-   平台声明校验。
-   UI CSP 兼容检查。
-   错误码和 `UNSUPPORTED` 处理测试。
-   危险操作确认流程测试。
-   插件禁用/卸载后无副作用测试。

### 6.2 功能验收标准

-   所有列表均有 loading / empty / error 状态。
-   所有危险操作均有确认。
-   权限不足时显示 `CAPABILITY_DENIED` /
    `PERMISSION_DENIED`，不能隐藏错误。
-   后端不支持时显示 `UNSUPPORTED`，不能显示虚构数据。
-   大结果必须分页、分段或限制数量。
-   长任务可查看任务状态、日志和取消状态（如果当前接口支持）。
-   任务失败时显示可诊断错误。
-   390px 宽度可操作。
-   暗色/亮色主题均可读。
-   README 清楚列出所需权限、roots、HTTP
    profile、软件依赖、平台限制和已知缺陷。

### 6.3 安全验收

-   密码、Token、私钥不进入插件 KV、任务参数、日志、URL 或浏览器
    console。
-   路径逃逸、符号链接越权测试失败关闭。
-   所有危险操作 UI 二次确认。
-   防火墙/网络事务必须支持 confirm / rollback。
-   Provider 的 `requires` 与 `capabilities` 一致。
-   未声明能力调用必须被 SDK / 核心拒绝。
-   插件不能通过任意远端脚本、外链 JS、CDN 或外部网络绕过 CSP。

------------------------------------------------------------------------

## 7. 发布与市场规则

-   插件各自独立 SemVer。
-   发布标签格式：`<plugin-id>-v<semver>`。
-   源码放
    `plugins/`；市场记录、索引、分类、Schema、签名遵循仓库现有结构。
-   不提交私钥；签名由受保护 CI Secret 或离线发布环境完成。
-   不提交 `module.nvm` / `dist/` / 签名生成产物。
-   发布前执行 `scripts/validate_market.py`（具体参数以脚本 `--help`
    为准）与 `scripts/check-all.sh`。
-   更新市场索引、插件记录和签名时遵循
    `docs/RELEASING.md`，不得手工伪造签名。
-   插件 README 必须披露平台限制、权限风险、外部依赖和不可实现功能。

------------------------------------------------------------------------

## 8. 核心能力缺口记录模板（仅记录，不在本任务中实现）

当插件目标超出现有接口时，按下面格式记录：

``` text
## Capability Gap: <缺口名称>

- 关联插件：
- 目标用户场景：
- 当前已检查的 Host API：
- 当前缺失的能力：
- 为什么现有 API 无法组合实现：
- 需要的输入参数（仅描述，不实现）：
- 期望返回结果（仅描述，不实现）：
- 风险等级：
- 需要的用户确认：
- 平台要求：
- 插件侧可接受的降级：
- 当前结论：本版本不实现
```

特别需要登记的已知缺口：

1.  WebSSH：PTY / SSH session / 双向终端流。
2.  SSH 主机管理：SSH 连接、认证和远程命令。
3.  网站管理：Nginx/Apache 虚拟主机 CRUD 与配置验证。
4.  SSL：完整 ACME challenge 自动化和 Web Server 自动 reload。
5.  PHP：PHP-FPM pool / 扩展 / 站点版本绑定专用接口。
6.  Redis：Redis 专用 Provider / 命令 API。
7.  应用商店：Docker Compose / Stack 编排事务。
8.  Git 部署：Git 操作与构建/发布执行能力。
9.  入侵防护：实时事件流、内核级检测与拦截。
10. 日志中心：若 Schema 没有可读日志 API，则缺少统一日志查询接口。
11. 备份：Shell Bridge 对签名传输 URL 的下载/上传暴露能力。
12. FTP/SFTP：服务配置、虚拟用户和配额 API。
13. 反向代理：配置语法验证、虚拟主机和安全 reload API。

这些缺口只作为产品边界和后续独立评估依据。若缺口可以通过现有、已开放的
Provider capability 与 Host API 组合解决，应先设计 Provider；若缺少 Host
原语或 capability 未被 Schema 标记为可提供，则在"不修改
Core"的约束下仍不可实现，不得绕过沙箱。

------------------------------------------------------------------------

## 9. Agent 最终提交报告模板

``` text
# Plugin Delivery Report

- Plugin ID:
- Version:
- Source directory:
- Agent:
- Implemented features:
- Explicitly unsupported features:
- Capabilities:
- Operations:
- Provider dependencies:
- Platform matrix:
- Admin setup required:
- High-risk operations and confirmation UX:
- Storage keys / data retention:
- Background jobs:
- Tests run:
- Build result:
- Known limitations:
- Core files changed: NO
- New Host APIs added: NO
- Shell / subprocess / native binaries used: NO
- Direct UI network requests used: NO
```

**最终合并标准：核心仓库无任何改动；插件全部通过现有 SDK / Host API /
Provider 合约；无法实现的功能如实降级，不允许绕过沙箱。**

------------------------------------------------------------------------

# V3 架构升级补充：Provider 能力组合规范

> 本章优先级高于本文早期章节中与 Provider 组合相关的旧描述。\
> 依据 NexPanel 当前 `docs/service-providers.md` 与插件仓库
> `docs/PLUGIN_DEVELOPMENT_MANUAL.md`。\
> 核心仓库只作为只读接口基线；本方案不要求修改 Core。

## 10. 总体架构：Core 原语、Provider 服务、业务插件

NexPanel 采用三层架构：

``` text
┌────────────────────────────────────────────────────────────┐
│                    业务插件 / 管理 UI                        │
│ 网站管理、SSL、PHP、DNS、Redis、Git、监控、日志、FTP 等       │
│ 只申请完成业务所需的高层 Provider capabilities               │
└──────────────────────────────┬─────────────────────────────┘
                               │ panel.core.invoke()
                               │ provides / requires
┌──────────────────────────────▼─────────────────────────────┐
│                    官方 Provider 插件层                     │
│ WebServer Provider / Certificate Provider / DNS Provider   │
│ PHP Runtime Provider / Redis Provider / Git Provider        │
│ Security Provider / Log Provider / FTP Provider / ...       │
│                                                            │
│ Provider 可以调用其他 Provider，但必须通过同一正式路由机制  │
└──────────────────────────────┬─────────────────────────────┘
                               │ panel.core.invoke()
                               │ Host API 原语
┌──────────────────────────────▼─────────────────────────────┐
│                       NexPanel Core                         │
│ NVM 沙箱、Host API、权限、审计、任务、存储、文件根目录限制    │
│ 不在本项目中修改                                               │
└────────────────────────────────────────────────────────────┘
```

### 10.1 三层职责边界

  ---------------------------------------------------------------------------------------------------------------------------------
  层                      可以做什么                                                 不可以做什么
  ----------------------- ---------------------------------------------------------- ----------------------------------------------
  Core                    提供现有 Host API                                          本任务不修改 Core
                          原语、插件路由、权限、审计、任务、存储和生命周期           

  Provider                将底层原语封装为稳定、可复用、可审计的领域服务；组合其他   不得绕过 Host API、执行
                          Provider                                                   Shell、访问其他插件私有存储或代码

  业务插件                提供用户界面、业务流程、配置、展示和编排                   不重复实现底层系统服务，不直接调用未授权原语
  ---------------------------------------------------------------------------------------------------------------------------------

Provider 是可独立安装、升级、回滚和卸载的插件，不是嵌入 Core
的模块。官方 Provider 源码放在
`nexpanel-plugins/plugins/core/`，市场发布仍使用现有官方插件市场。

### 10.2 已存在的正式插件间调用机制

NexPanel 已有 Provider 框架，不要自行发明
`plugin.call()`、`plugin.rpc()`、HTTP 内部接口或共享目录通信。

正式机制由以下字段和运行时共同构成：

-   Provider 的 `plugin.json` 使用 `provides` 声明导出的
    capability、版本、入口和操作白名单。
-   Provider 使用 `capabilities` 声明它自己调用 Core Host API
    所需的服务权限。
-   Consumer 使用 `capabilities` 申请要调用的 Provider capability。
-   Consumer 使用 `requires` 声明依赖的 Provider capability 和最低
    capability 版本。
-   Consumer 通过 `panel.core.invoke(capability, operation, args)`
    发起调用。
-   Provider 入口接收一个
    map：`{"capability":"...","operation":"...","args":{...}}`。

**注意：`requires` 不是普通的插件 ID 依赖。** 它表示对某个正式 Provider
capability 的依赖，且该 capability 必须同时出现在 Consumer 的
`capabilities` 中。Provider 依赖请使用 `requires`，不要用普通
`dependencies` 字段代替。

### 10.3 Provider manifest 示例

以下仅展示正式字段形态，capability 名称必须已在 Host API Schema 中标记
`provider: true`，不可照抄示例后自行创造未开放能力。

``` json
{
  "entrypoints": {
    "provide": "provide"
  },
  "capabilities": [
    "container.runtime"
  ],
  "provides": [
    {
      "capability": "container.read",
      "version": "1.0.0",
      "entrypoint": "provide",
      "operations": [
        "status",
        "list",
        "inspect",
        "logs",
        "images",
        "volumes",
        "networks"
      ]
    }
  ]
}
```

### 10.4 Consumer manifest 示例

``` json
{
  "capabilities": [
    "container.read"
  ],
  "requires": [
    {
      "capability": "container.read",
      "version": "1.0.0"
    }
  ]
}
```

调用示例：

``` text
export fn list(args: map) -> Result {
    return panel.core.invoke(
        "container.read",
        "list",
        {"all": true, "limit": 50}
    );
}
```

Provider 内部调用其他 Provider 时也使用同一个
`panel.core.invoke()`，不得直接导入另一个插件的源码、函数、文件或 KV。

## 11. Provider 间依赖与调用规范

### 11.1 允许依赖，但必须通过 capability

允许的依赖示例：

-   Certificate Provider 调用 DNS Provider 完成 DNS-01 验证。
-   Certificate Provider 调用 WebServer Provider
    写入验证配置或安装证书。
-   WebServer Provider 调用 PHP Runtime Provider 查询 PHP-FPM 运行时。
-   Site Provider 组合 WebServer、PHP Runtime、Certificate Provider
    完成站点配置。
-   Security Provider 调用 Firewall Provider 执行受控规则操作。
-   Backup Provider 的上层业务插件组合数据库 Provider 和文件备份能力。

以上是目标架构示例，不代表这些 Provider 当前已经存在或对应 capability
已经开放。必须逐项核对 Schema、manifest 和真实 Provider 源码。

### 11.2 依赖方向

建议依赖关系保持有向无环图（DAG）：

``` text
业务插件
  ├── Site Provider
  │     ├── WebServer Provider
  │     │     └── PHP Runtime Provider
  │     └── Certificate Provider
  │            └── DNS Provider
  ├── Security Center
  │     └── Firewall Provider
  └── Backup Manager
        ├── Database Provider
        └── Backup Provider
```

规则：

1.  底层 Provider 不依赖上层业务 UI 插件。
2.  Provider 只能依赖职责更基础、层级更低的 Provider。
3.  禁止循环依赖，例如 A Provider requires B，同时 B Provider requires
    A。
4.  如果两个 Provider 都需要对方的能力，应抽取第三个更基础的
    Provider，或重新划分职责。
5.  Consumer 只依赖它直接调用的
    capability；不要把所有间接依赖全部复制到业务插件 manifest。
6.  Provider 对外暴露稳定的领域能力，不向 Consumer 暴露内部实现细节。

### 11.3 核心路由与安全规则

NexPanel 当前 Provider 框架已经规定以下约束，所有 Provider 必须遵守：

-   每个 Provider capability 同一时间最多只能有一个活跃提供者。
-   Consumer 只有在存在满足版本要求的活跃 Provider 时才能启用。
-   仍有 Consumer 依赖时，Provider 不允许被禁用或卸载。
-   Core 每次调用校验 Consumer、原始用户、Provider、操作白名单、Provider
    状态和递归深度。
-   用户必须拥有被调用的 capability，Consumer 插件也必须获批该
    capability。
-   Provider 内部调用使用 Provider 自身获批的服务权限。
-   原始用户身份保留在审计上下文中。
-   外层 Consumer 调用和 Provider 内部 Host API 调用分别记录审计。
-   Provider 调用 Provider 时，文件根目录授权仍沿用最初 Consumer
    的授权范围；Provider 不得扩大 Consumer 的文件访问范围。

### 11.4 绝对禁止的跨插件行为

以下行为一律禁止：

-   直接读取其他插件的源码、NVM 字节码、运行时内存或私有文件。
-   直接访问其他插件的 `panel.storage` namespace。
-   直接 import、复制或调用另一个插件的内部函数。
-   通过共享目录、临时文件、环境变量、数据库私表传递内部数据。
-   通过插件 UI 的 fetch/XHR/WebSocket/EventSource 调用另一个插件。
-   自建 HTTP localhost 服务、Socket、守护进程或 IPC 来绕过 Provider
    Router。
-   通过 Provider 的高权限身份扩大原始 Consumer 的文件 roots
    或用户权限。
-   把 Provider 的内部实现参数、私有密钥或内部数据结构当作公开 API。

跨插件数据交换只能使用 Provider capability 的输入输出契约。Consumer
只接收该 operation 明确返回的数据。

## 12. Provider capability 契约设计

每个新 Provider 必须先写契约，再写代码。契约至少包括：

  --------------------------------------------------------------------------------
  项目                                要求
  ----------------------------------- --------------------------------------------
  Capability ID                       全局唯一、语义稳定；必须是 Schema 中
                                      `provider: true` 的 capability

  Capability Version                  独立 SemVer；不是 Provider 插件版本

  Operations                          非空、有限、明确的白名单

  Input                               每个 operation
                                      的参数、类型、必填项、范围和默认值

  Output                              固定 JSON-like 结构；不得泄露内部对象

  Errors                              统一错误码、可恢复性和用户可理解提示

  Risk                                只读、可变更、高风险、破坏性操作分类

  Confirmation                        是否需要用户二次确认

  Platform                            Linux amd64/arm64、Windows amd64
                                      等真实支持矩阵

  Permissions                         Provider 自身所需 Host API capabilities

  Dependencies                        依赖的其他 Provider capability 与最低版本

  Audit                               敏感字段、脱敏规则、审计事件

  Idempotency                         重试是否安全；写操作如何避免重复执行

  Timeout                             同步调用的执行时间限制；长任务改用任务队列

  Compatibility                       向后兼容规则和 capability 版本升级策略
  --------------------------------------------------------------------------------

### 12.1 Capability 版本规则

-   Provider 插件版本与 capability 版本分别管理。
-   不破坏输入/输出兼容的新增 operation，可以在兼容策略允许时保持
    capability 主版本。
-   删除
    operation、改变参数语义、改变返回结构、扩大权限范围等破坏性变更必须提升
    capability 主版本。
-   Consumer 的 `requires.version` 表示最低 Provider capability
    版本，不是 Provider 插件版本。
-   Provider 升级后必须执行所有直接 Consumer 的兼容测试。
-   不能只升级 Provider 插件版本却悄悄改变既有 capability 行为。

### 12.2 统一返回和错误约定

推荐每个 operation 返回明确的成功数据结构；失败使用 NexPanel Host API /
Provider Router 实际支持的错误机制，不要自行伪造 Core 错误码。

业务约定建议：

``` text
成功：
{
  "ok": true,
  "data": { ... }
}

失败：
{
  "ok": false,
  "error": {
    "code": "PROVIDER_SPECIFIC_ERROR",
    "message": "可供管理员理解的错误",
    "retryable": false
  }
}
```

此结构是 Provider 业务契约建议，不代表 Core
会自动把所有插件返回值转换成该结构。实现时必须和现有 SDK、NVM
返回类型及实际错误传播行为一致。

## 13. 新 Provider 的开发流程

所有新增 Provider 都在 `nexpanel-plugins` 仓库完成，不修改 `nexpanel`
Core。

### 阶段 A：能力审查

1.  阅读 `nexpanel/docs/service-providers.md`。
2.  阅读 `nexpanel-plugins/docs/PLUGIN_DEVELOPMENT_MANUAL.md` 第 8 节。
3.  通过 `nexpanel plugin api list` 查找现有能力。
4.  对候选 capability 执行 `nexpanel plugin api explain <capability>`。
5.  检查 `sdk/host-api.schema.json` 中该 capability 是否标记
    `provider: true`。
6.  检查当前官方 Provider 是否已提供相同能力。
7.  检查底层 Host API 原语是否足以安全实现目标 operation。
8.  如果 capability 未标记 Provider
    或底层原语不足，停止开发并输出缺口报告。

### 阶段 B：契约设计

1.  明确 Provider 的单一职责。
2.  定义 capability 与版本。
3.  列出 operation 白名单。
4.  定义每个 operation 的输入、输出、错误和风险。
5.  定义它需要的底层 Host API capabilities。
6.  定义它依赖的其他 Provider。
7.  检查依赖 DAG，无环。
8.  明确哪些操作必须用户确认。

### 阶段 C：实现 Provider

1.  在 `plugins/core/<provider-name>/` 建立官方 Provider 插件。
2.  在 `plugin.json` 中声明 `entrypoints.provide`、`capabilities` 和
    `provides`。
3.  Provider 入口只做参数验证、业务编排和 Host API 调用。
4.  调用其他 Provider 时使用 `panel.core.invoke()`。
5.  不访问其他插件内部存储、源码或文件。
6.  对每个 operation 实施最小权限、参数范围和结果大小限制。
7.  对高风险操作实施确认要求。
8.  对敏感数据进行脱敏，不写入日志或任务参数。
9.  Provider 只申请自己实际需要的 Host API 权限。

### 阶段 D：测试

必须覆盖：

-   正常调用、参数错误、未知 operation。
-   Consumer 未获批 capability。
-   用户权限不足。
-   Provider 未安装、未启用、版本过低。
-   Provider 被依赖时禁止禁用/卸载。
-   Provider operation 白名单拒绝未声明操作。
-   Provider 递归调用深度限制。
-   Provider A 调用 Provider B 的完整链路。
-   循环依赖被拒绝。
-   文件 roots 在多层 Provider 调用中仍属于最初 Consumer。
-   审计记录包含外层 Consumer 与各层 Provider 内部调用。
-   敏感参数不会进入日志。
-   超时、资源上限和错误传播。
-   Provider 更新后所有 Consumer 的兼容性。

### 阶段 E：发布

1.  Provider 源码提交至 `nexpanel-plugins/plugins/core/`。
2.  通过官方市场签名和发布流程。
3.  更新市场索引、插件记录和签名。
4.  提供独立 SemVer 和 capability 版本。
5.  更新 Provider 文档、Consumer 示例与依赖图。
6.  不修改 Core 预装列表；新 Provider
    是否自动预装取决于现有安装策略，未预装时由管理员通过市场安装。
7.  不得宣称 Provider 已预装，除非当前 Core 预装列表确实包含它。

## 14. 首批 Provider 建设路线图

以下是推荐建设顺序，不代表这些 Provider 已存在。只有在现有 Schema
中找到可提供的 capability 且底层原语足够时才能实施。

  --------------------------------------------------------------------------------------------------------
  优先级            Provider          主要职责                                   主要消费者
  ----------------- ----------------- ------------------------------------------ -------------------------
  P0                现有 Container    容器、镜像、卷、网络和生命周期             Docker 管理、应用商店
                    Provider                                                     

  P0                现有 Database     MySQL/MariaDB/PostgreSQL 连接与操作        数据库管理、备份
                    Provider                                                     

  P0                现有 User         系统用户、组管理                           FTP/SFTP 账号管理
                    Provider                                                     

  P0                现有 Backup       文件流、归档、复制、哈希、传输             备份管理
                    Provider                                                     

  P1                WebServer         Web                                        网站管理、反向代理、SSL
                    Provider          服务站点、配置片段、服务控制的结构化封装   

  P1                PHP Runtime       PHP 版本、FPM 服务、池配置的结构化封装     PHP 管理、网站管理
                    Provider                                                     

  P1                Certificate       证书元数据、申请、安装、续期状态           SSL 管理、网站管理
                    Provider                                                     

  P1                DNS Provider      DNS Zone、Record、挑战记录管理             DNS 管理、Certificate
                                                                                 Provider

  P2                Redis Provider    Redis 状态、Key/命令、配置与受限管理       Redis 管理、监控

  P2                Git Provider      仓库元数据、归档、版本和部署来源           Git 项目部署、应用商店

  P2                Log Provider      日志源、过滤、分页、查询                   日志中心、入侵防护

  P2                Monitoring        指标采集、历史窗口、告警规则               监控增强、仪表盘
                    Provider                                                     

  P2                Firewall Provider 防火墙规则结构化管理、事务确认             防火墙管理、安全中心

  P3                Security Provider 安全策略、巡检结果、处置编排               入侵防护、安全中心

  P3                FTP Provider      FTP/SFTP 服务配置、虚拟用户、配额          FTP/SFTP 管理

  P3                Application       多容器应用部署描述、部署状态、补偿操作     应用商店
                    Provider                                                     
  --------------------------------------------------------------------------------------------------------

### 14.1 重要限制

以下能力尤其需要谨慎：

-   WebServer Provider：现有 `filesystem.*` 和 `system.service.*`
    并不自动等于 Nginx/Apache 专用 API；不能执行 `nginx -t` 或任意命令。
-   PHP Runtime Provider：包管理和服务状态并不自动等于 PHP-FPM
    pool、扩展和站点版本绑定能力。
-   Certificate Provider：DNS API 可访问不等于 ACME
    完整流程已实现；证书签发、私钥处理、challenge、安装和 reload
    必须逐步验证。
-   DNS Provider：只能使用管理员批准的 HTTPS profile，不可任意
    Socket/UDP/TCP。
-   Redis Provider：若无 Redis Host 原语，不能仅凭插件代码直接访问 Redis
    Socket。
-   Git Provider：下载归档不等于 Git clone、checkout 或构建命令。
-   Log Provider：只能读取 Schema 明确提供的日志能力或 Consumer
    已授权的文件 roots。
-   Firewall Provider：必须保留 Core 已有 apply/confirm/rollback
    事务语义。
-   FTP Provider：用户管理能力不等于 FTP 服务配置能力。
-   Application Provider：多个容器顺序创建不等于原子 Compose 编排。

若缺少必要底层原语，按"当前不可实现"处理。不能把 Provider 当作绕过 Core
的后门。

## 15. 20 个业务插件依赖矩阵（Provider 组合目标）

下表描述目标依赖。凡是标注"待建"的 Provider，必须先通过第 13
节能力审查；不可直接假定已经可用。

  -----------------------------------------------------------------------------------------------------------------------------
                 \# 业务插件         直接依赖 Provider           Provider 内部可组合依赖           当前边界
  ----------------- ---------------- --------------------------- --------------------------------- ----------------------------
                  1 WebSSH 网页 SSH  待建 SSH Session Provider   需要 PTY/SSH Host 原语            当前不可实现完整 WebSSH
                    终端                                                                           

                  2 SSH 主机管理     可先用插件自有 KV           未来 SSH Provider                 先做主机清单；不可远程命令

                  3 服务管理增强     现有 Core                   可由 Service Provider 封装        现有服务状态/控制可做
                                     `system.service.*`                                            

                  4 网站管理         WebServer Provider（待建）  PHP Runtime、Certificate Provider 当前缺少专用
                                                                                                   vhost/配置验证接口

                  5 SSL 证书管理     Certificate                 DNS Provider、WebServer Provider  ACME 完整流程需验证
                                     Provider（待建）                                              

                  6 PHP 多版本管理   PHP Runtime                 WebServer Provider 可消费 PHP     当前缺少 FPM
                                     Provider（待建）            状态                              pool/站点绑定能力

                  7 DNS 管理         DNS Provider（待建）        管理员 HTTPS profile              只能访问白名单服务商 API

                  8 MySQL / MariaDB  现有                        无需其他 Provider                 现有 database.read/manage
                    管理             `core.database-service`                                       

                  9 PostgreSQL 管理  现有                        无需其他 Provider                 现有 database.read/manage
                                     `core.database-service`                                       

                 10 Redis 管理       Redis Provider（待建）      Monitoring Provider 可选          无 Redis 原生 Host API
                                                                                                   时不可实现完整管理

                 11 Docker 管理      现有                        无需其他 Provider                 现有容器能力可实现
                                     `core.container-service`                                      

                 12 应用商店 /       现有 Container              WebServer、Database、Redis、PHP   多容器非原子；Compose
                    一键部署         Provider；未来 Application  等                                能力待建
                                     Provider                                                      

                 13 Git 项目部署     Git Provider（待建）        WebServer、PHP                    无构建命令执行能力
                                                                 Runtime、Application Provider     

                 14 防火墙管理       现有 Core                   Security Provider                 Linux 两阶段事务
                                     `system.firewall.*`；可选                                     
                                     Firewall Provider                                             

                 15 入侵防护         Security Provider（待建）   Log、Monitoring、Firewall         不具备完整 IDS/IPS
                                                                 Provider                          

                 16 服务器监控增强   Monitoring Provider（待建） 可消费系统                        当前快照采样，不是实时流
                                                                 metrics/disk/process/network      

                 17 日志中心         Log Provider（待建）        可封装日志读取原语                日志源受 Schema/roots 限制

                 18 备份管理增强     现有 `core.backup-service`  Database Provider 可选            传输按现有 Shell Bridge/UI
                                                                                                   能力实现

                 19 FTP / SFTP 管理  现有                        User Provider                     当前只覆盖系统用户/组
                                     `core.user-service`；未来                                     
                                     FTP Provider                                                  

                 20 反向代理管理     WebServer Provider（待建）  Certificate Provider              当前缺少配置验证/专用 vhost
                                                                                                   API
  -----------------------------------------------------------------------------------------------------------------------------

### 15.1 建议实施批次

**第一批：先完善现有 Provider 的消费方业务插件**

-   Docker 管理
-   MySQL/MariaDB 管理
-   PostgreSQL 管理
-   备份管理增强
-   系统用户/组管理（FTP 账号的受限版本）

这些插件可以直接复用已经存在的 Provider，最适合先完成端到端开发与验收。

**第二批：开发 Web 基础 Provider**

-   WebServer Provider
-   PHP Runtime Provider
-   Certificate Provider
-   DNS Provider

这批是网站、SSL、PHP 多版本和反向代理管理的共同基础。但必须逐项确认现有
Core 原语是否足够，不能把"编辑配置文件"包装成完整 Web Server 管理能力。

**第三批：开发运维、安全和部署 Provider**

-   Redis Provider
-   Git Provider
-   Log Provider
-   Monitoring Provider
-   Firewall/Security Provider
-   Application Provider

对 Redis、Git 构建、实时日志、IDS/IPS、Compose
等缺失原语，先做能力审查和缺口记录。

## 16. Provider 组合调用示例：SSL + DNS + WebServer

目标流程：

``` text
SSL Manager（业务插件）
   │
   └── certificate.issue
          │
          ▼
Certificate Provider
   │
   ├── dns.challenge.create
   │       │
   │       ▼
   │    DNS Provider
   │
   ├── dns.challenge.verify
   │       │
   │       ▼
   │    DNS Provider
   │
   └── webserver.certificate.install
           │
           ▼
       WebServer Provider
```

调用边界：

1.  SSL Manager 只依赖 Certificate Provider 的公开 capability。
2.  Certificate Provider 在自己的 `requires` 中声明 DNS
    Provider、WebServer Provider 的 capability。
3.  Certificate Provider 通过 `panel.core.invoke()` 调用 DNS/WebServer
    Provider。
4.  DNS Provider 只处理它公开的 DNS operation，不把服务商 Token
    返回给上游。
5.  WebServer Provider 只处理它公开的证书安装
    operation，不暴露私有配置文件结构。
6.  Core 对每一跳进行授权、Provider 状态、递归深度和审计检查。
7.  任何一步失败，Certificate Provider 返回明确的阶段错误和可恢复状态。
8.  私钥不得写入插件 KV、任务参数或日志；如现有 NVM/Host API
    无法安全完成私钥处理，签发/安装流程必须降级或停止。

此流程是架构目标示例，只有相应 capability 已在 Schema 开放且 Provider
实现后才能开发。

## 17. Provider 长任务与跨 Provider 事务

Provider 调用是受限的插件调用，不应把长流程塞进单次同步入口。

### 17.1 长任务

-   单次 Provider operation 只做有界工作。
-   长流程由业务插件或负责该领域的 Provider 使用
    `panel.jobs.enqueue()`。
-   Job handler 必须属于创建任务的插件。
-   任务参数不得存放密码、Token、私钥等凭据。
-   任务状态、阶段和错误信息应使用结构化数据。
-   UI 通过现有任务读取能力轮询，不使用 WebSocket/SSE 绕过 UI CSP。
-   如果任务执行过程中要调用其他 Provider，仍走 `panel.core.invoke()`。

### 17.2 跨 Provider 事务

当前不能假设多个 Provider 调用天然具备分布式事务或原子回滚。

因此：

1.  多 Provider 流程必须采用明确的阶段状态机。
2.  每个可变更步骤记录 operation 标识、结果摘要和补偿动作（若该 Provider
    支持）。
3.  失败时只执行已明确定义、已测试的补偿动作。
4.  不支持补偿的步骤必须在 UI 说明可能产生部分变更。
5.  不能宣称整个 SSL/网站/应用部署流程是原子事务。
6.  防火墙、网络等 Core 明确提供两阶段事务的操作，必须保留原有
    confirm/rollback 机制。
7.  重试前必须判断上一次操作是否已经生效，避免重复创建资源。

## 18. 给多 Agent 的新增强制交付要求

每个 Provider Agent 除原有 Plugin Delivery Report 外，必须额外提交：

``` text
# Provider Delivery Report

- Provider Plugin ID:
- Provider Version:
- Exported Capabilities:
- Capability Versions:
- Allowed Operations:
- Provider Entrypoint:
- Required Core Host Capabilities:
- Required Provider Capabilities:
- Dependency DAG:
- Minimum Dependency Versions:
- Input / Output Contract:
- Error Contract:
- Risk / Confirmation:
- Platform Matrix:
- File-root propagation tests:
- Audit tests:
- Recursion-depth tests:
- Provider unavailable tests:
- Compatibility tests:
- Core files changed: NO
- Host API schema changed: NO
- Direct plugin storage access: NO
- Direct plugin source/code access: NO
- Shell / subprocess / socket used: NO
```

每个业务插件 Agent 必须额外提交：

``` text
# Consumer Plugin Dependency Report

- Consumer Plugin ID:
- Required Provider Capabilities:
- Minimum Capability Versions:
- Manifest capabilities/requires match: YES/NO
- Direct Provider calls:
- Indirect Provider dependencies (documentation only):
- Missing Provider:
- Provider unavailable behavior:
- Permission-denied behavior:
- Partial failure behavior:
- Credentials stored in KV/jobs/logs: NO
```

## 19. Core 不修改原则下的最终能力边界

本项目可以通过新增 Provider 插件扩充领域服务，但不能无限扩展 Core
原生能力。

**可通过 Provider 插件完成：**

-   将现有 Host API 原语封装成更高层服务。
-   组合已开放的 Provider capability。
-   实现业务校验、配置模型、工作流、状态机、审计辅助信息。
-   通过管理员批准的 HTTPS profile 对接外部服务商 API。
-   为多个业务插件提供统一的高层 capability。

**仅靠 Provider 插件仍然无法完成：**

-   Schema 中不存在或未标记 `provider: true` 的新 Provider capability。
-   Core 没有提供的 PTY、SSH
    session、Socket、子进程、原生二进制执行能力。
-   没有 Host 原语支持的 Redis 直连、Git 命令执行、任意构建脚本。
-   没有底层接口支持的 Nginx 配置校验、PHP-FPM 专用管理、FTP
    虚拟用户/配额。
-   没有实时事件接口支持的内核级 IDS/IPS、实时文件监控和网络包检测。

遇到以上情况，不允许通过插件间调用机制变相越权。必须标记为"当前 Core
接口边界下不可实现"，提供可行降级。

## 20. V3 总原则

1.  NexPanel Core 不修改。
2.  所有插件均独立发布，Provider 也不内嵌 Core。
3.  Provider 之间允许依赖，但只通过正式 `provides` / `requires` /
    `panel.core.invoke()` 机制。
4.  业务插件只依赖公开 Provider capability，不读取 Provider 内部实现。
5.  Provider 只申请必要的底层 Host API 权限。
6.  所有调用均经过 Core 的授权、路由、递归深度和审计检查。
7.  文件 roots 始终遵循原始 Consumer 的授权范围。
8.  Provider capability 必须在 Schema 中明确允许导出。
9.  多 Provider 流程不默认具备原子事务，必须设计状态机和部分失败处理。
10. 不具备底层原语的能力，不能靠 Provider 魔法实现。

**最终目标：通过一组可复用、可组合、可独立升级的官方 Provider 插件，为
20 个业务插件提供共同基础能力；在不修改 NexPanel
Core、不绕过沙箱的前提下，尽可能实现完整的服务器面板功能。**


---

# 21. 多 Agent 分阶段实施与验收门禁（V3.1 强制执行）

本节将 Provider 基础层与业务插件的开发顺序明确为项目执行规则。所有参与开发的 Agent、集成 Agent 和发布 Agent 均必须遵守。本节与前文存在表述差异时，以本节规定的分阶段门禁为准。

## 21.1 核心协作规则

**必须先由一个 Provider Foundation Agent 负责完成并冻结首批 Provider 基础层；通过 Gate 1 后，其他业务插件 Agent 才能并行开发依赖这些 Provider 的业务插件。**

不允许所有 Agent 从第一天起同时自行设计 Provider 接口并实现业务插件。这样会造成 capability 名称、operation、参数结构、错误码、权限和版本约束互相冲突，最终无法稳定集成。

执行顺序如下：

1. 先完成 Provider 清单、依赖关系和契约冻结。
2. Provider Foundation Agent 开发、测试并发布首批 Provider。
3. Gate 1 验收通过后，业务插件 Agent 根据已发布的真实契约并行开发。
4. Integration Agent 统一完成跨插件集成、兼容性和安全验收。
5. Release Agent 完成市场元数据、签名和正式发布。

业务插件 Agent 可以在 Provider 阶段提前开展不依赖具体 Provider 接口的工作，例如需求拆分、页面草图、交互原型、数据模型草案、测试场景和文档。但在 Provider 契约正式冻结前，不得把自行假设的接口、临时 stub 或 mock 当成最终集成依据。

## 21.2 Phase 0：架构盘点与契约冻结

**负责人：** Project Architect / Technical Lead（可由项目总 Agent 担任）。

**目标：** 在编写 Provider 和业务插件代码之前，形成唯一可信的 Provider Contract Registry（Provider 契约注册表）。

必须完成：

- 盘点 Core 当前 Host API Schema、`provider: true` capability、已有官方 Provider 及其实际版本。
- 将能力分为三类：
  1. 已存在且可直接复用的 Provider。
  2. 可以仅使用当前 Core 已开放原语及 `provider: true` capability 实现的新 Provider。
  3. 缺少底层 Host 原语或 Schema 未允许导出的能力；在 Core 不修改的前提下不可实现，必须登记缺口并设计降级。
- 为每个拟建设 Provider 定义唯一 ID、capability 名称、capability 版本、operation、输入输出 Schema、错误契约和权限边界。
- 定义 Provider 之间的依赖 DAG，禁止循环依赖。
- 确定首批 Provider 的实现优先级，并映射到 20 个业务插件。
- 冻结插件 ID、仓库目录、维护责任人和测试要求。

**必须交付：**

- `Provider Contract Registry`：每个 capability 的权威契约记录。
- Provider inventory：已有、待开发、不可实现/待降级清单。
- Provider dependency DAG。
- 20 个业务插件到 Provider capability 的依赖矩阵。
- 首批 Provider 的版本和兼容性策略。
- Core 不修改检查清单。

Contract Registry 至少包含：

```text
Provider Plugin ID:
Provider Capability:
Capability Version:
Manifest provides entry:
Allowed Operations:
Input Schema:
Output Schema:
Error Codes:
Required Host API Capabilities:
Provider Dependencies:
File-root / identity propagation:
Permission Requirements:
Platform Constraints:
Compatibility Policy:
Owner:
Status: proposed | frozen | implemented | tested | released | deprecated
```

**Gate 0：** Provider 清单、契约、依赖 DAG 和缺口报告经项目负责人审查并冻结后，才能进入 Provider 实现阶段。若后续必须调整契约，必须更新注册表、版本策略和受影响 Agent 的任务说明，不得只在代码中私自变更。

## 21.3 Phase 1：Provider 基础层先行开发

**负责人：Provider Foundation Agent（Agent A）。**

Agent A 对首批 Provider 基础层负单一责任，负责协调 Provider 的接口一致性。可以由 Agent A 自行实现，也可以在其管理下拆分子任务，但不得出现多个 Agent 各自定义同一 capability 契约的情况。

Agent A 的职责：

1. 审查 Core 已提供的 Host API 和 Provider 路由能力，不假设未公开的接口存在。
2. 按冻结的 Contract Registry 实现首批 Provider。
3. Provider 之间如有依赖，只能通过正式的 `provides` / `requires` / `panel.core.invoke()` 机制调用。
4. 在 `plugin.json` 中准确声明 `provides`、`requires`、权限和 operation allowlist。
5. 实现输入校验、输出稳定性、错误映射、权限失败处理、Provider 不可用处理和部分失败处理。
6. 编写 Provider 单元测试、契约测试、路由集成测试和安全测试。
7. 更新市场元数据、版本信息、依赖约束和安装说明。
8. 发布可供业务插件 Agent 安装和测试的明确版本。

Agent A 必须按以下顺序处理能力：

- 优先完善多个业务插件共同依赖的基础 Provider。
- 再实现被多个业务插件依赖的领域 Provider。
- 最后实现特定业务域需要的 Provider。
- 对不可实现的能力及时提交缺口报告，不得通过 Shell、子进程、Socket、任意网络请求、读取其他插件私有数据或修改 Core 来填补缺口。

**Agent A 必须交付：**

- 所有首批 Provider 的完整源码和 `plugin.json`。
- Provider Contract Registry 的实现状态更新。
- 自动化测试及测试结果。
- Provider 依赖 DAG 和兼容性矩阵。
- 可安装、可调用的版本或 release tag。
- 安装、升级、卸载和依赖说明。
- 不可实现能力及降级方案报告。
- Core 未修改的验证报告。

### Gate 1：Provider 基础层验收

业务插件的依赖实现不得早于 Gate 1 通过。Gate 1 至少检查：

- Provider 插件能够构建，manifest 和市场元数据校验通过。
- `provides` 与 Contract Registry 完全一致。
- `requires` 声明完整，依赖 DAG 无环。
- Provider 可以通过 Core 正式路由安装、发现和调用。
- 每个 operation 的输入、输出和错误契约均有测试。
- 权限拒绝、Provider 缺失、Provider 禁用、版本不兼容等场景行为正确。
- 调用身份、审计信息和文件 roots 按 Core 规则传递，Provider 不得扩大原始 Consumer 授权范围。
- 递归深度限制和 Provider 链调用测试通过。
- Provider 不直接访问其他插件的私有存储、源码、目录或内部实现。
- Provider 不使用禁止的 Shell、子进程、Socket、守护进程或绕过沙箱方式。
- Provider 发布版本可以被业务插件 Agent 实际安装并调用，而不只是本地 mock 测试通过。
- Core 仓库无修改。

**Gate 1 未通过：** 不得启动依赖该 Provider 的业务插件正式实现。可以继续做 UI 原型、文档、测试设计等不依赖接口的准备工作，但必须等待 Provider 修复并重新验收。

## 21.4 Phase 2：业务插件 Agent 并行开发

**启动条件：Gate 1 通过，Provider Contract Registry 已冻结，所需 Provider 已发布可安装版本。**

此阶段由多个业务插件 Agent 并行开发。每个 Agent 只负责其分配的业务插件，不得擅自修改 Provider 契约或 Core。

建议分工如下（可按实际 Agent 数量调整，但依赖和责任必须明确）：

| Agent | 负责业务插件 |
|---|---|
| Agent B：Web 与运行环境 | 服务管理增强、网站管理、SSL 证书管理、PHP 多版本管理、反向代理管理 |
| Agent C：数据库与缓存 | MySQL / MariaDB 管理、PostgreSQL 管理、Redis 管理 |
| Agent D：容器与应用交付 | Docker 管理、应用商店 / 一键部署 |
| Agent E：域名与代码部署 | DNS 管理、Git 项目部署 |
| Agent F：安全与可观测性 | 防火墙管理、入侵防护、服务器监控增强、日志中心 |
| Agent G：运维与访问管理 | 备份管理增强、FTP / SFTP 管理、SSH 主机管理、WebSSH 网页 SSH 终端 |

WebSSH 必须先做能力可行性审查。若当前 Core 没有 PTY/SSH session 等必要原语，不得伪造终端或使用被禁止的执行通道；应提交不可实现说明和诚实的降级方案。

### 每个业务插件 Agent 的强制工作流程

1. 阅读 Provider Contract Registry，不得仅凭口头说明或其他 Agent 的猜测开发。
2. 只使用已发布、已验收的 Provider capability。
3. 在任务开始时声明直接依赖的 Provider、最低 capability 版本、operation 和所需权限。
4. 在 `plugin.json` 中准确填写 `requires` 和所需 `capabilities`。
5. 通过 `panel.core.invoke()` 调用 Provider，不得读取 Provider 内部数据或绕过正式路由。
6. 实现 Provider 缺失、Provider 不可用、权限拒绝、版本不兼容和部分失败时的 UI 提示与恢复路径。
7. 编写独立测试，并使用真实已发布 Provider 做集成测试。
8. 提交 Consumer Plugin Dependency Report。

业务插件 Agent 不得：

- 自行发明 Provider capability、operation 或参数结构。
- 将 mock/stub 作为最终依赖实现。
- 直接依赖 Provider 私有代码、文件或存储。
- 通过 Shell、子进程、Socket、任意网络请求或其他方式绕过 Provider。
- 修改 NexPanel Core。
- 为了让测试通过而放宽 Provider 权限或绕过 Core 授权。

如果开发中发现契约缺失或 Provider 无法满足需求，Agent 必须提交 blocker，说明业务场景、缺少的 capability/operation、所需输入输出、权限影响和降级方案。由 Provider Foundation Agent 与架构负责人评估是否在现有 Core 能力边界内扩展 Provider。契约变更必须经过版本和兼容性评审，不能由 Consumer Agent 私自实现。

### Gate 2：单个业务插件验收

每个业务插件独立验收，至少满足：

- 构建和插件自身测试通过。
- `plugin.json` 的 `requires`、`capabilities` 与真实 Provider 契约匹配。
- 依赖 Provider 已发布，且最低版本约束正确。
- 使用真实 Provider 完成集成测试，不以 mock 代替。
- 最小权限原则通过检查。
- Provider 缺失、禁用、版本不兼容和权限拒绝时，用户界面能给出明确反馈。
- 菜单、一级分组、二级导航和页面权限符合插件导航规范。
- 关键成功路径、失败路径、重复操作和部分失败路径均有测试。
- 无 Core 修改、无私有数据访问、无绕过沙箱行为。

Gate 2 通过的插件才可进入最终集成分支或候选发布集合。

## 21.5 Phase 3：统一集成与系统验收

**负责人：Integration Agent / QA Agent。**

Integration Agent 不应重新发明各插件接口，而应以 Contract Registry 和已发布 Provider 版本为准，统一验证所有插件组合。

必须覆盖：

- 全部 20 个业务插件的安装、启用、禁用、升级和卸载。
- Provider 依赖安装顺序、依赖阻止卸载和升级兼容性。
- Provider 缺失、禁用、崩溃或版本不兼容时的恢复行为。
- Provider 间多级调用和完整调用链审计。
- 权限拒绝、身份传递、文件 roots 传递和递归深度限制。
- 多 Provider 工作流中的超时、重试、重复提交、部分成功和补偿处理。
- 长任务的进度、取消、失败和重试行为。
- 插件菜单冲突、导航分组、路由冲突和权限隔离。
- 不同受支持 Linux 发行版和架构的兼容性。
- 极小内存 VPS 下的启动、空闲内存、任务并发和资源释放表现。
- 全仓库构建、测试、manifest 校验和市场元数据校验。

**Gate 3：** 20 个插件的依赖链可安装、可调用、可升级；依赖 DAG 无环；关键业务流程和安全测试通过；所有暂不支持能力均有明确降级说明；Core 仓库无改动。未通过的插件不得标记为正式可用。

## 21.6 Phase 4：市场发布与版本管理

**负责人：Release Agent。**

Release Agent 负责把通过 Gate 3 的插件整理为可发布版本，不得以“代码已合并”替代发布验收。

必须完成：

- `nexpanel-plugins` 中插件源码、市场索引、分类、插件元数据和 Schema 一致。
- 每个插件的 ID、版本、依赖、兼容性和权限声明准确。
- 按项目现有机制生成和验证签名。
- 创建明确的 release tag 和变更记录。
- 提供安装、升级、卸载、回滚和故障排查说明。
- 更新 Provider Contract Registry 的正式发布版本。
- 明确标注实验性、受限或不可用能力，不得将降级功能宣传为完整功能。

**Gate 4：** 市场校验、构建、签名验证、依赖解析和发布检查全部通过后，才允许标记为正式发布。具体命令及参数必须以仓库当前脚本的 `--help` 和实际实现为准，不得臆造参数。

## 21.7 Agent 之间的交付协议

所有 Agent 必须通过文件化交付物协作，不以聊天记录作为唯一接口依据。

### Provider Foundation Agent 交付报告

```text
# Provider Foundation Delivery Report

- Provider Plugin ID:
- Provider Capability:
- Capability Version:
- Contract Registry Entry:
- provides declaration:
- requires declarations:
- Operations Implemented:
- Host API Capabilities Used:
- Provider Dependencies:
- Permission Review:
- Identity / File-root Propagation Tests:
- Audit / Recursion Tests:
- Missing / Unsupported Operations:
- Build Result:
- Unit / Contract / Integration Test Result:
- Installable Release Tag:
- Core files changed: NO
- Bypass / Shell / Subprocess / Socket used: NO
```

### Consumer Agent 交付报告

```text
# Consumer Plugin Delivery Report

- Consumer Plugin ID:
- Required Provider Capabilities:
- Minimum Capability Versions:
- Required Operations:
- Manifest requires/capabilities match: YES/NO
- Real Provider Integration Tests:
- Provider Missing Behavior:
- Permission-denied Behavior:
- Version Incompatibility Behavior:
- Partial Failure Behavior:
- UI / Navigation Tests:
- Build / Test Result:
- Core files changed: NO
- Provider private data accessed: NO
- Bypass / Shell / Subprocess / Socket used: NO
```

### Integration Agent 交付报告

```text
# Integration Acceptance Report

- Plugin Count:
- Provider Count:
- Dependency DAG Valid: YES/NO
- Install / Upgrade / Uninstall Tests:
- Provider Chain Tests:
- Permission / Identity / File-root Tests:
- Long-running Job Tests:
- Partial Failure / Recovery Tests:
- Platform Matrix:
- Low-memory Resource Tests:
- Full Repository Check Result:
- Unsupported Features and Degradations:
- Core files changed: NO
- Gate 3: PASS/FAIL
```

## 21.8 并行开发规则总结

| 工作阶段 | 是否允许并行 | 规则 |
|---|---|---|
| Phase 0 契约设计 | 有限并行 | 由架构负责人统一冻结，不能多头定义同一契约 |
| Phase 1 Provider 基础层 | 可拆分任务，但单一负责人统筹 | Agent A 对接口一致性、集成和 Gate 1 负责 |
| Phase 1 与业务插件正式实现 | **不允许并行** | Gate 1 通过前，业务插件不得实现对未验收 Provider 的正式依赖 |
| Phase 2 业务插件开发 | **允许并行** | 各 Agent 依据冻结契约和已发布 Provider 独立开发 |
| Phase 3 统一集成 | 以集成为主 | 修复可并行分派，但由 Integration Agent 统一验收 |
| Phase 4 市场发布 | 由 Release Agent 统一负责 | 只能发布通过 Gate 3 的版本 |

**项目执行时必须坚持：Provider 基础层先行、契约先冻结、Gate 1 先验收；之后业务插件再并行开发；最后统一集成和发布。** 这不是建议性的排期，而是防止接口漂移、重复造轮子和跨 Agent 集成失败的强制协作约束。

---

# 22. V3.1 变更记录

相较 V3，本版本新增第 21 节，将多 Agent 协作从分散的开发建议升级为强制阶段流程：

- 明确 Phase 0–4 的责任人、输入、产出和验收门禁。
- 明确由 Provider Foundation Agent（Agent A）先行建设 Provider 基础层。
- 明确 Gate 1 通过后，业务插件 Agent B–G 才能并行开展依赖 Provider 的正式实现。
- 明确业务插件 Agent 必须依赖真实、已发布的 Provider 契约，不得自行假设接口或以 mock 代替集成。
- 明确 Integration Agent 和 Release Agent 的职责及 Gate 3、Gate 4。
- 增加 Provider、Consumer 和 Integration 三类标准交付报告。
- 再次强调 NexPanel Core 不修改、不绕过沙箱、不访问其他插件私有数据的边界。

V3.1 保留 V3 的架构和插件需求内容；本次变更重点是把 Agent 协作顺序、接口冻结和验收门禁写成可执行的项目规则。
