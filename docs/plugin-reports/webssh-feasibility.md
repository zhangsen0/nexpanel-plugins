# 插件 1 WebSSH 网页 SSH 终端：实现与验收报告

日期：2026-12-30（V3.1 能力闭环版）。

## 结论

WebSSH 已完整落地：核心新增真实 `ssh.session` 原语（Linux PTY + 系统 OpenSSH 客户端），业务插件 `server.ssh-hosts` 提供「WebSSH 网页终端」与「SSH 主机清单」双页面，支持密码/私钥认证、交互输入、粘贴、窗口尺寸调整、输出轮询、断开与会话回收。

## 核心能力（nexpanel v0.1.1）

- `ssh.session`：`open` / `write` / `read` / `resize` / `close`；凭据仅驻留核心内存、不落盘；每用户最多 4 个、全局 16 个会话，30 分钟空闲回收。
- 审计：记录会话打开/关闭与目标主机，凭据字段脱敏。
- 平台：linux/amd64、linux/arm64（Windows 交叉编译通过，WebSSH 会话在 Linux 主机运行）。
- 并发安全与资源边界：`go test -race`、`go vet`、`--self-test` 通过。

## 插件实现（server.ssh-hosts 1.1.x）

- 入口：`list`、`save`、`delete`、`ssh_open`、`ssh_write`、`ssh_read`、`ssh_resize`、`ssh_close`。
- UI：双标签「WebSSH 终端」与「SSH 主机清单」；终端使用等宽输出区，支持键盘输入、控制键、粘贴、尺寸同步、长轮询读取与断线提示。
- 凭据：密码或私钥仅用于当前会话，不写入插件 KV、页面持久化或日志。

## 实测验收

- 测试服务器 `62.234.222.223`（CentOS Stream 9，OpenSSH 服务端）连接 `127.0.0.1:22`：
  - `ssh_open` 返回 `session_id=ssh-1`；
  - `ssh_read` 收到真实登录 banner 与 `[root@VM ~]#` 提示符；
  - `ssh_write` 执行 `echo PANEL_WEBSSH_OK; uname -s; tty`，输出 `PANEL_WEBSSH_OK`、`Linux`、`/dev/pts/1`；
  - `ssh_resize` 返回调整后的 120x40，`ssh_close` 正常关闭。
- 浏览器 UI：WebSSH 页面通信桥 `window.NexPanel` 初始化正常，无 pageerror、无 `BRIDGE_NOT_READY`。
