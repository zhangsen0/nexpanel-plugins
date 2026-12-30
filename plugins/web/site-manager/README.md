# 网站管理（web.site-manager）

站点资料管理与授权目录文件管理，联动查看/控制 Web 服务。

## 使用的能力

- `filesystem.list / stat / read / write / mkdir / delete / rename`（核心文件原语）；
- `system.service.read / control`（查看与启停/重载 Web 服务）。

> 核心内置文件能力，不依赖 Provider。所有路径操作受管理员为 `web.site-manager` 配置的 `plugin_file_roots` 约束。

## 功能

- **站点列表**：登记站点名称、域名、根目录、运行方式、关联服务（备注）；新增时可尝试创建根目录；删除仅删记录不删文件；
- **文件管理**：路径输入/上级/刷新、目录浏览、新建目录/文件、文本编辑保存（UTF-8）、重命名、删除（目录递归，必须输入名称确认）；读取超过 256 KiB 时禁用保存以避免截断覆盖；
- **Web 服务**：筛选 nginx/apache/caddy/haproxy/php-fpm 等服务，确认后启动/停止/重启/重载。

## 能力边界（重要）

- 没有 WebServer Provider：不创建、不解析、不校验虚拟主机配置，不保证保存文件后服务配置正确；
- 不签发证书、不管理 DNS；
- 写文件、删除、服务控制均为高风险操作，界面逐次确认；写入类操作使用 `data_base64` 传输；
- 符号链接、root 外路径等由核心拒绝并原样展示错误。

## 数据

- 站点记录：命名空间 `sites` 键 `items`，最多 60 条；不保存密码/私钥。

## 测试

见 `tests/README.md`。
