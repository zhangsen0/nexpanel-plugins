# PHP 多版本管理（web.php-manager）

检测/安装系统包管理器中的 PHP 与 PHP-FPM 包，管理 PHP-FPM 服务，编辑授权目录内的 php.ini。

## 使用的能力

- `package.query`（query / managers）、`package.install`（install，高风险，逐次确认）；
- `system.service.read`、`system.service.control`；
- `filesystem.list / stat / read / write`（受 `plugin_file_roots` 约束）。

## 功能

- **版本检测**：查询任意包名；一键检测 `php`、`php-fpm`、`php7.4`–`php8.4` 的安装状态与版本，显示可用包管理器；
- **包安装**：校验包名格式，要求输入完整包名确认，展示原始返回结果/错误；
- **配置文件**：默认从 `/etc` 开始浏览授权目录（也可手动输入 `/etc/php` 或具体 `php.ini` 路径），编辑 UTF-8 文本文件（≤256 KiB，超过则禁用保存），写入需确认；
- **PHP-FPM 服务**：匹配 php/fpm 服务，确认后启动/停止/重启/重载。

## 能力边界（重要）

- 没有 PHP Runtime Provider：不能枚举已安装版本、不能切换默认 CLI/FPM 版本、不能安装第三方源；
- 不生成 FPM pool 配置，不校验配置语法，不自动重载；保存后请人工验证并重载服务；
- 仅支持 linux/amd64、linux/arm64（依赖系统包管理器与 systemd 服务）。

## 测试

见 `tests/README.md`。
