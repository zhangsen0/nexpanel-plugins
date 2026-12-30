# 反向代理管理（web.reverse-proxy）

维护站点/上游/域名元数据，浏览编辑管理员授权目录中的配置文件，并查看服务状态、执行受控重载/重启。

> 边界：没有 Nginx/Apache/Caddy 专用配置解析、语法校验、虚拟主机 CRUD、证书绑定或 reload 前测试 API；不执行 `nginx -t`、`apachectl configtest` 或任意命令；**文件编辑不等于配置验证成功**，保存不会自动重载服务，操作结果以 Host API 返回为准。

## 使用的能力

- `filesystem.list` / `filesystem.stat` / `filesystem.read` / `filesystem.write` — 仅限管理员为本插件授权的 file roots；
- `system.service.read`（list）— 服务状态列表；
- `system.service.control`（control，action=reload/restart/start/stop）— 受控重载/重启。

## 功能

- **站点与上游**：元数据记录（域名、上游地址、监听端口、HTTPS 标记、配置文件路径、关联服务、备注），最多 40 条；支持新增/编辑/删除；「打开配置」跳转到配置文件页；明确声明仅为元数据，不写配置、不创建 vhost、不绑定证书；
- **配置文件**：默认从 `/etc` 开始浏览（也可输入 `/etc/nginx`、`/etc/httpd` 等路径），支持目录进入/上级、文件 stat 与读取（单次最多 256KiB）、UTF-8 文本编辑与保存（需输入 `SAVE` 确认）；保存通过 base64 调用 `filesystem.write`，不自动 reload；
  - 非 UTF-8/base64 文件只展示字节数与十六进制摘要，禁止编辑；
  - 文件被截断（>256KiB）时只读展示片段并禁止保存，避免覆盖截断文件；
  - 保存后提示「请自行确认配置正确后手动重载服务」。
- **服务重载**：展示服务列表（默认过滤 nginx/caddy/apache/httpd/haproxy/traefik，可勾选显示全部），支持重载/重启需二次确认；支持手动输入自定义服务名执行 reload/restart；提示不会先测试配置。

## 安全

- 不执行任何 Shell 命令；不提供配置语法检查或 reload 前测试；
- 路径越界由核心 `filesystem.*` 拒绝并原样展示错误；
- 所有写文件与服务控制均有确认步骤；日志记录路径/服务/动作。

## 测试

见 `tests/README.md`。
