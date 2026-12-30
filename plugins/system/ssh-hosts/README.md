# SSH 主机清单（server.ssh-hosts）

集中管理 SSH 主机的非敏感连接资料：别名、地址、端口、用户名备注、分组、环境、标签、备注。

## 能力边界（重要）

当前 NexPanel Core 的 Host API 不提供 PTY、SSH 会话、远程命令执行或 SFTP 能力，因此本插件 **不是 WebSSH**，也不声称提供终端。它对应 V3 指南第 1 项（WebSSH）的降级交付，并同时覆盖第 2 项 SSH 主机管理的全部可行范围：

- 只读写本插件的存储命名空间，不保存密码、私钥、Token 等敏感凭据；
- 页面展示的 `ssh` 命令仅为文本，插件不会执行；
- 不发起任何网络或系统调用（`capabilities` 为空）。

## 功能

- 主机清单：搜索、按分组/环境筛选、统计；
- 新增 / 编辑 / 删除（删除需输入别名确认）；
- 详情：完整资料与可复制的参考连接命令。

## 数据与容量

- 存储：命名空间 `hosts`，键 `items`，固定 80 个槽位；
- 每条记录字段：`id, alias, address, port, username, group, env, tags, notes, created_at, updated_at`。

## 异常与边界

- 未使用 `server.*` 或 `system.*` 能力，不涉及 Provider；
- 导入导出、凭据托管、资产 API 同步不在当前范围（缺少安全的凭据存储与第三方资产 API 能力）。

## 测试

见 `tests/README.md`。
