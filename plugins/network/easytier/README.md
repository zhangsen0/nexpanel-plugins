# EasyTier 组网（network.easytier）

管理服务器上的 EasyTier 去中心组网节点，复用官方一键安装脚本创建的程序目录与 systemd 模板服务：

- 程序：`/opt/easytier/easytier-core`、`/opt/easytier/easytier-cli`
- 实例配置：`/opt/easytier/config/<instance>.conf`
- 服务模板：`/etc/systemd/system/easytier@.service`
- 实例服务：`easytier@<instance>`（例如 `easytier@zhangsen-dn`）

## 功能

- 环境检测：二进制、配置目录、systemd 单元、`easytier@*` 服务状态、`easytier-core` 进程与 tun/wintun 网卡。
- 实例配置：网络名称/密钥、IPv4 或 DHCP（留空 IPv4 且关闭 DHCP 可作为纯转发节点，不创建 TUN）、监听器、对端节点、RPC 门户。
- 子网与出口：`[[proxy_network]]` 子网代理、`exit_nodes`（使用出口节点）与 `enable_exit_node`（作为出口节点）。
- 中继能力：
  - 私有模式：`private_mode = true`，仅相同网络名称与密钥的节点可握手/中转；
  - 白名单共享中继：`private_mode = false` + `relay_network_whitelist = "netA netB"`，按通配符为指定其他网络转发；
  - 公共共享中继：`private_mode = false` + `relay_network_whitelist = "*"`，允许任意网络经本节点中转；
  - 可选 `relay_all_peer_rpc`、转发其他网络 KCP/QUIC、`foreign_relay_bps_limit` 外部中继限速。
- 原始 TOML 读取与写入，便于保留高级配置项。
- 服务控制：启动、停止、重启 `easytier@<instance>`，并在重启后复查服务是否稳定运行。
- 删除配置：输入实例 ID 二次确认后停止对应服务并删除 `/opt/easytier/config/<instance>.conf`（不会删除 systemd 模板）。
- 端口管理：新增实例自动选择空闲监听/RPC 端口，保存前校验与已有实例的端口冲突。

## 前置安装

插件不内置二进制，也不执行任意 shell。请先在目标服务器以 root 运行 EasyTier 官方一键安装脚本：

```bash
curl -fsSL "https://github.com/EasyTier/EasyTier/blob/main/script/install.sh?raw=true" | sudo bash -s install
```

脚本会安装 `/opt/easytier` 并创建 `/etc/systemd/system/easytier@.service`。若面板管理员启用了 `plugin_file_roots`，需允许本插件访问 `/opt/easytier/config`（或 `/opt/easytier`）及必要的系统目录。

## Host API 入口

- `environment`：组合 `filesystem.list`、`system.service.read`、`system.process.read`、`system.network.read` 的只读探测。
- `read_config`：`filesystem.read` 读取实例配置。
- `write_config`：校验实例 ID 后通过 `filesystem.write` 写入 `/opt/easytier/config/<id>.conf`（0600）；必要时创建配置目录。
- `control_service`：通过 `system.service.control` 对 `easytier@<id>` 执行 `start`、`stop` 或 `restart`，启动/重启前检查配置存在。
- `delete_config`：停止 `easytier@<id>` 后通过 `filesystem.delete` 删除对应配置文件。

能力声明：`filesystem.list`、`filesystem.read`、`filesystem.write`、`filesystem.mkdir`、`filesystem.delete`、`system.service.read`、`system.service.control`、`system.process.read`、`system.network.read`。

## 构建

```bash
./scripts/build-one.sh plugins/network/easytier
```
