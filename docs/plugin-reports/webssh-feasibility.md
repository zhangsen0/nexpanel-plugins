# 插件 1 WebSSH 网页 SSH 终端：能力可行性审查与不可实现说明

日期：2026-12-30；依据：V3.1 指南 §21.4（“WebSSH 必须先做能力可行性审查。若当前 Core 没有 PTY/SSH session 等必要原语，不得伪造终端或使用被禁止的执行通道；应提交不可实现说明和诚实的降级方案”）。

## 结论

**本版本不实现 WebSSH 交互式终端。** 提供降级插件 `server.ssh-hosts`（SSH 主机清单，纯元数据 KV 存储，0 个 Host API capability），仅帮助用户整理和复制 SSH 主机连接信息；**不提供伪终端、不建立 SSH 连接、不执行远程命令、不转发 Socket/HTTP**。

## 依据

1. Core `sdk/host-api.schema.json` 共 61 个 capability，逐项检查后不存在 PTY、SSH session、双向字节流或终端 WebSocket 能力。
2. 插件运行在沙箱 NVS VM 中，仅能通过受限 Host API 调用外部能力；不允许 Shell、子进程、Socket、原生二进制或任意网络请求。
3. 浏览器 UI 不能直接发起 SSH/TCP 连接，插件后端也无法提供中转；任何“前端 xterm.js + 后端伪造”方案都只能依赖被禁止的执行通道或假数据。
4. 修改 Core 增加 `ssh.session.*` / `terminal.pty.*` 超出本任务“Core 不修改”的约束，且需要单独的威胁建模（凭据、主机密钥、审计、会话录制、超时与并发限制）。

## 需要的 Core 原语（后续独立评估，本轮不实现）

- 新的 `provider: true` capability，例如 `ssh.session`（open/write/read/resize/close）与受控凭据引用（凭据不返回插件、不落盘）；
- 双向流式通道、会话超时/空闲断开、并发限制、审计记录（谁在何时连接了哪台主机）；
- 主机密钥校验与 known_hosts 管理；可选会话录制策略；
- 平台支持 Linux/amd64、linux/arm64，且需考虑极小内存 VPS 的资源上限。

## 降级方案（已实现）

- 插件 ID：`server.ssh-hosts`
- 功能：SSH 主机别名、地址、端口、用户、分组、环境、备注的增删改查；KV 上限 80 条；不保存密码或私钥，仅允许粘贴公钥文本（非敏感）。
- UI：在 `system` 分组“SSH 主机清单”页面，明确提示“当前核心不支持 WebSSH 会话或远程命令执行”，仅提供连接信息复制。
- 验收：`plugin test` 通过；`plugin build` 通过；测试服务器真实安装并调用 `list` 成功。

## 明确不支持

- 交互式终端、命令执行、文件传输（SFTP）、端口转发、跳板机、会话录制、自动登录。
