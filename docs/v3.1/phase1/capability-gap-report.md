# Capability Gap Report（V3.1 模板，仅记录不实现）

> 依据指南 §8 与 §21.3。以下缺口均不通过 Shell、子进程、Socket、任意网络请求、读取其他插件私有数据或修改 Core 来填补。当前结论均为“本版本不实现”。

## Capability Gap: WebSSH PTY / SSH session / 双向终端流

- 关联插件：插件 1 WebSSH（降级到 `server.ssh-hosts`）
- 目标用户场景：浏览器内建立 SSH 会话、交互式终端、窗口缩放、断线重连
- 当前已检查的 Host API：`sdk/host-api.schema.json` 全部 61 个 capability；无 PTY、SSH session、终端 WebSocket/stream 能力；插件运行在沙箱 NVS，无 socket/子进程
- 当前缺失的能力：`ssh.session.*` / `terminal.pty.*`（双向字节流、认证、主机密钥校验）
- 为什么现有 API 无法组合实现：文件/服务/HTTP 原语无法提供交互式字符流与会话状态，且使用 Socket/子进程被明确禁止
- 需要的输入参数（仅描述，不实现）：host、port、username、auth_ref（凭据引用不落盘）、term size、session_id
- 期望返回结果（仅描述，不实现）：session_id、双向 stream（输入/输出/resize/close）、exit_status
- 风险等级：高
- 需要的用户确认：每次建立会话确认 + 凭据临时授权
- 平台要求：linux/amd64、linux/arm64（Core 提供）
- 插件侧可接受的降级：维护 SSH 主机清单、复制连接串/跳转提示；不显示伪终端、不执行远程命令
- 当前结论：本版本不实现

## Capability Gap: SSH 远程连接、认证与远程命令

- 关联插件：插件 2 `server.ssh-hosts`
- 目标用户场景：校验主机连通性、远程执行运维命令
- 当前已检查的 Host API：无 ssh client / remote.exec 能力
- 当前缺失的能力：SSH 连接与远程命令执行
- 为什么现有 API 无法组合实现：不允许 socket/子进程/任意网络请求；HTTP 客户端也不等于 SSH
- 需要的输入参数（仅描述，不实现）：host、port、user、auth_ref、command
- 期望返回结果（仅描述，不实现）：exit_status、stdout/stderr（有界）
- 风险等级：高；需要的用户确认：是；平台要求：Linux
- 插件侧可接受的降级：仅维护非敏感主机元数据（别名/地址/端口/用户/分组/环境/备注）
- 当前结论：本版本不实现

## Capability Gap: 网站 Nginx/Apache 虚拟主机 CRUD 与配置验证/reload

- 关联插件：插件 4 `web.site-manager`
- 目标用户场景：创建/编辑站点配置、执行 `nginx -t` 等语法验证并安全 reload
- 当前已检查的 Host API：`filesystem.*`、`system.service.read/control`；无 web server 配置领域 API 或配置校验/安全 reload
- 当前缺失的能力：`web.server.*`（site CRUD、config test、reload）
- 为什么现有 API 无法组合实现：文件写入无法验证语法，也无法原子生效/回滚；不能调用 shell 执行 `nginx -t`
- 需要的输入参数（仅描述，不实现）：server_type、site_name、listen、root、upstream 等结构化配置
- 期望返回结果（仅描述，不实现）：config_test 结果、reload 结果、备份/回滚标识
- 风险等级：高；需要的用户确认：写入/生效前确认；平台要求：Linux
- 插件侧可接受的降级：站点记录 + 授权文件根内编辑 + 服务状态查看/受控重启，并在 UI 明确“保存不等于配置校验/生效”
- 当前结论：本版本不实现

## Capability Gap: SSL ACME challenge 自动化与 Web Server 自动 reload

- 关联插件：插件 5 `web.ssl-manager`
- 目标用户场景：申请/续期 Let's Encrypt 证书、自动部署与 reload
- 当前已检查的 Host API：`filesystem.*`、`panel.http.request`；无 ACME 领域能力与服务 reload 编排
- 当前缺失的能力：`tls.acme.*`、web server reload 编排
- 为什么现有 API 无法组合实现：ACME 需要 DNS/HTTP-01 挑战写入与验证、私钥生成/存储，组合 HTTP 原语无法保证原子性和安全 reload
- 需要的输入参数（仅描述，不实现）：domains、challenge_type、account_ref、deploy_target
- 期望返回结果（仅描述，不实现）：证书链、到期时间、部署/reload 结果
- 风险等级：高；需要的用户确认：是；平台要求：Linux
- 插件侧可接受的降级：证书文件记录、授权文件根内读取与浏览器端 X.509 解析、到期提示
- 当前结论：本版本不实现

## Capability Gap: PHP-FPM pool / 扩展 / 站点版本绑定专用接口

- 关联插件：插件 6 `web.php-manager`
- 目标用户场景：安装多版本 PHP、管理 FPM pool、扩展和站点绑定
- 当前已检查的 Host API：`package.query/install`、`system.service.*`、`filesystem.*`；无 php/fpm 领域 API
- 当前缺失的能力：`php.*`（版本、扩展、pool、站点绑定）
- 为什么现有 API 无法组合实现：包管理与服务原语不足以结构化生成/校验 FPM pool 配置与站点绑定，且测试机 `package.install=false`
- 需要的输入参数（仅描述，不实现）：php_version、extensions、pool 配置、site 绑定
- 期望返回结果（仅描述，不实现）：安装结果、pool 校验结果、服务重载结果
- 风险等级：中高；需要的用户确认：安装/更改前确认；平台要求：Linux
- 插件侧可接受的降级：查询包管理器与已安装 PHP 相关服务/文件，安装接口遇不支持时明确报错
- 当前结论：本版本不实现

## Capability Gap: Redis 专用 Provider / 命令 API

- 关联插件：插件 10 `database.redis-manager`
- 目标用户场景：查看 Redis 配置、键空间、执行只读/受控管理命令
- 当前已检查的 Host API：`database.*` 仅 engines/databases/tables/users/execute（MySQL/Postgres 客户端）；无 Redis 客户端/命令 API
- 当前缺失的能力：`cache.redis.*`（ping/info/scan/command）
- 为什么现有 API 无法组合实现：database.client 不支持 Redis 协议；插件无法直接 socket
- 需要的输入参数（仅描述，不实现）：connection_ref、command/args（有界）
- 期望返回结果（仅描述，不实现）：有界响应、错误、延迟
- 风险等级：中；需要的用户确认：写命令需确认；平台要求：Linux
- 插件侧可接受的降级：仅查看/控制 Redis 系统服务状态
- 当前结论：本版本不实现

## Capability Gap: Docker Compose / Stack 编排事务

- 关联插件：插件 12 `containers.app-store`
- 目标用户场景：一键部署多容器应用栈，失败时整体回滚
- 当前已检查的 Host API：`container.read/control/create`（单容器/网络/卷/镜像原语）
- 当前缺失的能力：compose/stack 编排与事务补偿
- 为什么现有 API 无法组合实现：单容器原语可组合但缺少 compose 依赖图解析、健康检查编排与原子回滚保证；NVS 限制下也不适合长事务
- 需要的输入参数（仅描述，不实现）：compose 模板/参数、项目名、资源限制
- 期望返回结果（仅描述，不实现）：项目状态、服务列表、失败回滚结果
- 风险等级：高；需要的用户确认：部署/回滚前确认；平台要求：Linux
- 插件侧可接受的降级：模板化单容器/少量资源部署与部署记录，不保存密码/env 明文
- 当前结论：本版本不实现

## Capability Gap: Git 操作与构建/发布执行

- 关联插件：插件 13 `deploy.git-deployer`
- 目标用户场景：git clone/pull、分支切换、构建脚本执行、发布
- 当前已检查的 Host API：`panel.http.request`（可下载 GitHub 归档）、`backup.*`、`filesystem.*`、`system.service.*`
- 当前缺失的能力：Git 协议/仓库操作、构建执行（shell/容器任务）
- 为什么现有 API 无法组合实现：无 git 原语与受控构建执行器；不能使用 shell/子进程
- 需要的输入参数（仅描述，不实现）：repo_url、ref、deploy_path、build_steps
- 期望返回结果（仅描述，不实现）：commit、构建日志、发布结果
- 风险等级：高；需要的用户确认：部署前确认；平台要求：Linux
- 插件侧可接受的降级：下载 GitHub 归档 → `backup.stream` 分块写入 → `backup.hash` 校验 → `backup.archive` 解压 → 清理；不执行构建脚本、不执行 git 命令，归档大小受 NVS/请求限制（约 ≤700KiB 归档）
- 当前结论：本版本不实现

## Capability Gap: 实时事件流、内核级检测与拦截

- 关联插件：插件 15 `security.intrusion-guard`
- 目标用户场景：实时入侵检测、自动封禁、事件订阅
- 当前已检查的 Host API：`system.process.read`、`system.service.read`、`system.firewall.read/apply`、`tasks.read`
- 当前缺失的能力：事件流订阅、eBPF/内核级检测、自动拦截策略引擎
- 为什么现有 API 无法组合实现：快照轮询不是实时流，且自动拦截需高可靠策略与审计，现有 API 无事件流
- 需要的输入参数（仅描述，不实现）：事件过滤器、告警级别、自动处置策略
- 期望返回结果（仅描述，不实现）：实时事件、告警、处置结果
- 风险等级：高；需要的用户确认：自动拦截前确认；平台要求：Linux
- 插件侧可接受的降级：手动/定时巡检进程/服务/防火墙、固定 40 槽 findings、告警 KV 与忽略规则、受控防火墙 apply 确认/回滚
- 当前结论：本版本不实现

## Capability Gap: 统一日志查询接口（logs.read）

- 关联插件：插件 17 `monitor.log-center`
- 目标用户场景：按来源/级别/关键字查询系统与面板日志
- 当前已检查的 Host API：Schema 中存在 `logs.read`，但测试服务器真实调用返回 `UNSUPPORTED: 不支持的插件能力: logs.read`；另有 `filesystem.list/stat/read`（需文件根授权）
- 当前缺失的能力：可用的 `logs.read` 适配器/日志索引导出
- 为什么现有 API 无法组合实现：文件读取只能覆盖授权根内文本，无法统一多日志源/结构化过滤；未授权 file roots 时被 Core 拒绝
- 需要的输入参数（仅描述，不实现）：source、level、query、limit、offset
- 期望返回结果（仅描述，不实现）：有界日志条目（时间、级别、来源、消息）
- 风险等级：中；需要的用户确认：否（只读）；平台要求：Linux
- 插件侧可接受的降级：UI 横幅明确 `UNSUPPORTED`；授权文件根内浏览/分段读取/过滤/二进制 hex
- 当前结论：本版本不实现

## Capability Gap: 备份签名传输 URL 的下载/上传暴露能力

- 关联插件：插件 18 `files.backup-manager`
- 目标用户场景：通过签名 URL 直接在浏览器/外部工具上传下载备份
- 当前已检查的 Host API：`backup.transfer.create_download/create_upload`（已实现并返回签名 URL）；NVS 仅能展示链接，无法在插件内执行 URL 上传下载
- 当前缺失的能力：Shell Bridge / 流式 HTTP 传输桥（将 transfer URL 与 stream 连接）
- 为什么现有 API 无法组合实现：插件不能发起任意 socket/大文件流；`panel.http.request` 不适合大文件与二进制流
- 需要的输入参数（仅描述，不实现）：transfer_url、backup_path、max_bytes
- 期望返回结果（仅描述，不实现）：传输结果、校验和、大小
- 风险等级：中；需要的用户确认：上传/下载前确认；平台要求：Linux
- 插件侧可接受的降级：生成并展示短时签名链接（明确“仅展示链接，不声称传输已完成”），结合 stream/archive/copy/hash 完成服务器内操作
- 当前结论：本版本不实现

## Capability Gap: FTP/SFTP 服务配置、虚拟用户和配额 API

- 关联插件：插件 19 `system.ftp-sftp-manager`
- 目标用户场景：配置 vsftpd/openssh sftp、虚拟用户、chroot、配额
- 当前已检查的 Host API：`system.user.read/write`、`system.group.read/write`（通过 core.user-service）
- 当前缺失的能力：ftp/sftp 服务配置与虚拟用户/配额领域 API
- 为什么现有 API 无法组合实现：OS 账号原语不能配置 FTP 虚拟用户数据库、chroot 策略与配额
- 需要的输入参数（仅描述，不实现）：service_type、virtual_user、home、quota、chroot
- 期望返回结果（仅描述，不实现）：配置校验结果、生效结果
- 风险等级：高；需要的用户确认：是；平台要求：Linux
- 插件侧可接受的降级：通过 user-service 管理系统用户/组用于 SFTP 登录，维护 FTP/SFTP 备注；密码掩码不落盘不写日志
- 当前结论：本版本不实现

## Capability Gap: 反向代理配置语法验证、虚拟主机和安全 reload

- 关联插件：插件 20 `web.reverse-proxy`
- 目标用户场景：结构化编辑 Nginx/Caddy 反向代理配置、验证并安全 reload
- 当前已检查的 Host API：`filesystem.list/stat/read/write`、`system.service.read/control`
- 当前缺失的能力：代理配置校验、虚拟主机 CRUD 与原子 reload
- 为什么现有 API 无法组合实现：文件写入不校验语法，服务 reload 不等于配置有效，失败可能中断业务；不能执行 shell 校验
- 需要的输入参数（仅描述，不实现）：domain、upstream、tls、headers 等结构化配置
- 期望返回结果（仅描述，不实现）：语法检查结果、reload 结果、回滚标识
- 风险等级：高；需要的用户确认：保存/reload 前确认；平台要求：Linux
- 插件侧可接受的降级：站点元数据 KV + 授权文件根内查看/编辑（`SAVE` 确认、不自动 reload、不声称配置校验），配合服务状态/受控操作
- 当前结论：本版本不实现
