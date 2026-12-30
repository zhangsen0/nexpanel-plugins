# Git 项目部署（deploy.git-deployer）

面向 GitHub 公开仓库的归档部署：下载分支/标签 tar.gz → 通过官方 backup-service Provider 流式写入 → SHA-256 校验 → 解压到授权目录。

## 依赖（requires）

- `backup.stream` 1.0.0（open_write / write / close）
- `backup.archive` 1.0.0（extract tar.gz）
- `backup.hash` 1.0.0（sha256 校验）

以及核心能力：`filesystem.stat`、`filesystem.mkdir`、`filesystem.delete`（仅目录检查/创建/清理临时归档），与 Host API `panel.http.request`（需管理员配置可访问 github.com、api.github.com 的 HTTPS profile）。

## 功能

- **项目记录**：名称、`owner/repo`、引用类型（branch/tag）、引用名、目标目录（绝对路径）、出站 profile、备注；记录最近部署状态/错误/时间/引用；最多 60 条；
- **仓库信息**：调用 GitHub API 获取仓库信息、默认分支、最新 Release，可一键填入引用；
- **部署流水线**（全程步骤状态可见）：
  1. 检查并创建目标目录；
  2. 通过 profile 下载 `https://github.com/{repo}/archive/refs/{heads|tags}/{ref}.tar.gz`；
  3. 浏览器端分块（192 KiB base64/块，≤512 KiB 原始）调用 `backup.stream` 写入临时归档 `目标目录/.nexpanel-git-*.tar.gz`；
  4. 浏览器 `crypto.subtle` 计算 SHA-256 与 `backup.hash` 结果比对；
  5. `backup.archive extract` 解压到目标目录；
  6. 删除临时归档；
  7. 保存项目状态（deployed / failed + 错误摘要）；
- 失败时明确标记失败步骤并提示临时归档可能残留，不声称成功或自动回滚。

## 能力边界（重要）

- 没有 Git Provider：不执行 `git clone/pull/fetch`、不支持私有仓库/Token、不支持 Gitee/GitLab、不执行构建/重启命令、不保留 `.git` 目录；
- 受插件单次输出上限（max_output_bytes 1 MiB）限制，仅适合约 ≤ 700 KiB 的归档；更大仓库请使用服务器侧部署工具；
- 解压后包含 `<repo>-<ref>/` 顶层目录，文件权限/属主需人工核对；不保证覆盖后的服务可用性；
- 所有写入/解压路径受 `plugin_file_roots` 与 backup-service Provider 双重校验（插件与 Provider 均需配置根目录）。

## 测试

见 `tests/README.md`。
