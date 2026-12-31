# 节点与订阅 (`network.node-subscription`)

把当前 NexPanel 服务器配置为多协议代理节点（原生 **sing-box** + **systemd**，不使用 Docker），同时支持拉取远程 HTTPS 订阅节点，并通过本机 **Nginx** 发布聚合订阅链接。

## 功能

- **当前服务器作为节点**：在面板中新增 VLESS / VMess / Trojan / Shadowsocks / Hysteria2 / SOCKS5 / HTTP 入站，保存后生成 `sing-box` 配置与服务单元并重启 `nexpanel-node-sub.service`。
- **远程订阅拉取**：维护多个 HTTPS 订阅源，解析 `vmess://`、`vless://`、`trojan://`、`ss://`、`hysteria2://` / `hy2://`、`socks://`、`http://` 分享链接以及 Base64 编码的订阅内容。
- **订阅链接服务器**：把本地节点和已拉取的远程节点合并导出为：
  - `/sub/<token>/nodes.txt`：Base64 订阅（通用）
  - `/sub/<token>/links.txt`：明文分享链接
  - `/sub/<token>/clash.yaml`：Clash Meta 配置

## 前置条件

1. **面板核心 >= 0.1.21**（0.1.19 增加 `daemon-reload` 与 `http_profiles.allowed_hosts` 的 `"*"` 通配域名；0.1.21 增加 `system.service.control` 的 `enable` 动作用于开机自启。manifest 的 `min_core_version` 因仓库固定 CLI 工具链只能写 `0.1.0`，实际请使用 0.1.21+）。
2. **sing-box 本体**：安装到 `/usr/local/bin/sing-box`。插件不自动下载或执行任意命令，可先手动安装官方 release（下载官方 Linux release 时建议使用面板默认下载代理前缀 `https://v4.gh-proxy.org/${url}`，例如 `curl -fsSL -o sing-box.tar.gz "https://v4.gh-proxy.org/https://github.com/SagerNet/sing-box/releases/download/v1.14.12/sing-box-1.14.12-linux-amd64.tar.gz"`，解压后把 `sing-box` 放到 `/usr/local/bin/sing-box`）。
3. **Nginx**：用于提供订阅链接，需已安装并运行。
4. **TLS 证书**：TLS 类型的本地节点（VLESS/VMess/Trojan 开启 TLS、Hysteria2）需要服务器本机已有证书和私钥文件路径，例如 Let's Encrypt 证书。
5. **防火墙/安全组**：放行各个节点监听端口和订阅端口（默认 `18080`）。

## 面板配置

在 `/etc/nexpanel/paneld.json` 中授权本插件所需目录和订阅拉取 HTTP 配置档，然后重启 `nexpanel`：

```json
{
  "plugin_file_roots": {
    "network.node-subscription": [
      "/opt/nexpanel-node-sub",
      "/etc/systemd/system",
      "/etc/nginx/conf.d"
    ]
  },
  "http_profiles": {
    "node-subscription": {
      "allowed_plugins": ["network.node-subscription"],
      "allowed_hosts": ["*"],
      "max_bytes": 1048576
    }
  }
}
```

- `plugin_file_roots` 用于写入 sing-box 配置、systemd 单元和 Nginx 订阅站点配置。
- `http_profiles` 中的 `node-subscription` 供「拉取远程订阅」使用；`allowed_hosts: ["*"]` 表示允许任意 HTTPS 域名（仅管理员显式配置后生效，且仍禁止访问环回/内网地址，除非配置档另行允许）。
- 若只允许固定订阅站点，把 `"*"` 换成具体域名列表更安全。

## 使用步骤

1. 安装插件并完成上面的面板配置，重启面板。
2. **本地节点** → 新增节点，填写名称、协议、端口、监听地址、凭证；TLS 协议填写服务器证书/私钥绝对路径，保存后点击 **应用配置并重启**。
3. **远程订阅** → 新增 HTTPS 订阅链接 → 点击 **刷新** 拉取并解析节点。面板「系统设置 → 下载代理」统一配置 GitHub 加速前缀（默认 `https://v4.gh-proxy.org/${url}`，支持可选账号密码）与 HTTP 代理，保存后立即作用于面板更新、插件市场和插件安装。
4. **订阅发布** → 填写公网 IP/域名、订阅端口、Token → 点击 **生成并发布订阅**，复制生成的订阅链接给客户端使用。
5. 修改本地节点或远程订阅后，重新点击 **生成并发布订阅** 更新订阅文件。

## 协议说明

| 协议 | sing-box 入站 | 分享链接解析 | Clash YAML 导出 |
| --- | --- | --- | --- |
| VLESS（TCP/WS，可选 TLS） | 支持 | 支持 | 支持 |
| VMess（TCP/WS，可选 TLS） | 支持 | 支持 | 支持 |
| Trojan（TCP/WS，可选 TLS） | 支持 | 支持 | 支持 |
| Shadowsocks（legacy AEAD） | 支持 | 支持 | 支持 |
| Hysteria2（TLS） | 支持 | 支持 | 支持 |
| SOCKS5 | 支持 | 支持 | 仅作为分享链接保留 |
| HTTP | 支持 | 支持 | 仅作为分享链接保留 |

> 远程解析的 Reality 等高级参数节点会保留原始分享链接写入 `links.txt` / `nodes.txt`；Clash YAML 仅输出可完整映射的协议字段。

## 故障排查

- **插件提示路径未授权**：检查 `plugin_file_roots` 是否包含 `/opt/nexpanel-node-sub`、`/etc/systemd/system`、`/etc/nginx/conf.d`，修改后重启 `nexpanel`。
- **拉取订阅提示 HTTP 配置档不存在/域名不允许**：检查 `http_profiles.node-subscription` 配置，核心需 >= 0.1.19 才支持 `"*"`。
- **inactive (Result: exit-code)**：查看 `journalctl -u nexpanel-node-sub -n 100 --no-pager`，常见原因是证书路径不存在、端口被占用或 `sing-box` 不存在。
- **订阅链接打不开**：确认 Nginx 为 running、`nginx -t` 通过、安全组/防火墙放行订阅端口。

## 开发

```bash
./bin/nexpanel plugin test --dir plugins/network/node-subscription
./scripts/build-one.sh plugins/network/node-subscription
```
