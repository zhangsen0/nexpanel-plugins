# FTP/SFTP 管理（system.ftp-sftp-manager）

通过官方系统用户/组 Provider 管理本地系统账号与组（这些账号可供 SFTP 登录），并维护业务备注。

> 边界：当前 Host API **没有** FTP 服务配置、虚拟用户、配额或 SFTP 子系统配置能力。本插件不写 vsftpd/proftpd 配置、不执行服务命令，不把业务备注当作 FTP 服务状态；也不通过 Shell 或未授权文件绕过。

## 使用的能力（均在 requires 声明 1.0.0）

- `system.user.read`（list）— 列出本地系统用户；
- `system.user.write`（apply / change）— `create / update / delete / set_password / add_group / remove_group / lock / unlock`；
- `system.group.read`（list）— 列出本地组及成员；
- `system.group.write`（apply / change）— `create / delete / add_member / remove_member`。

## 功能

- **系统账号**：列表（用户名、系统/锁定徽标、UID/GID、家目录、Shell、组、业务备注），按关键字过滤；
  - 新建系统账号（用户名、可选初始密码、Shell/自定义 Shell、家目录、UID/GID、附加组、system）；
  - 锁定/解锁；修改 Shell；设置密码；管理附加组（按差异批量 `add_group` / `remove_group`）；
  - 删除账号（需输入用户名确认，可选 `remove_home`，默认保留家目录）；
  - 所有变更前展示确认框与变更 JSON（密码字段显示为 `********（不显示、不保存）`）。
- **用户组**：新建组（组名、可选 GID、system）、删除组（需输入组名）、添加成员、移除成员。
- **业务备注**：最多 80 条，按用户名 upsert，500 字符上限，仅保存于插件 KV（含更新时间），在「业务备注」页查看/删除。
- **日志**：账号/组变更通过 `panel.logs.write` 记录动作与用户名，**不记录密码**。

## 密码与安全

- 密码仅用于构造 `system.user.write:apply` 的 `set_password` / `create` 参数，不写入插件 KV、不写日志、不在确认 JSON 中明文显示；
- 所有写操作均二次确认；删除账号/组需输入名称。

## 测试

见 `tests/README.md`。
