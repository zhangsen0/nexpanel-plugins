# 备份管理增强（files.backup-manager）

消费官方 `backup.*` provider 能力的备份增强插件：归档、解压、复制、哈希、分块流读写、传输链接与计划任务。

## 前置配置

- 管理员需在核心侧为本插件配置 `plugin_file_roots`，授权可操作的备份/源目录；未授权的路径由核心返回权限错误，本插件不会绕过。
- 依赖官方 Provider 能力（`requires`，版本 1.0.0）：`backup.stream`、`backup.archive`、`backup.transfer`、`backup.copy`、`backup.hash`。

## 使用的能力

- `backup.archive`（create / extract）：`paths[] + destination + format(tar|tar.gz|tgz|zip)`；解压 `archive + destination + format?`；
- `backup.copy`（copy）：`source/destination/recursive/overwrite`，默认 `overwrite=false`；
- `backup.hash`（hash）：`sha256`（默认）/`sha512`；
- `backup.stream`（open_read/read/close、open_write/write/close）：分块读取（每块 ≤512KiB，前端内存最多保留最近 10 块）；分块写入（48KiB 原始字节/块）；
- `backup.transfer`（create_download / create_upload）：`expires_in_seconds` 限制 60–86400；
- `tasks.read`（list）：查看本插件 `run_plan` 任务状态。

## 功能

- **归档与校验**：创建归档并展示核心返回的 entries/files/dirs/skipped/bytes/size；解压需输入 `EXTRACT` 确认；复制默认拒绝覆盖，勾选覆盖需输入 `OVERWRITE`；SHA-256/SHA-512 哈希及一键复制；
- **流式传输**：读流打开/逐块读取/EOF/关闭/文本或十六进制预览；写流支持文本或本地文件，需输入 `WRITE` 确认，并保证异常时尝试关闭流；
- **传输链接**：展示 URL、token、method、有效期，可复制 URL；醒目标注「插件 iframe 不能直接下载/上传，需手工复制使用，显示链接不代表成功」；上传允许覆盖需输入 `OVERWRITE`；
- **备份计划**：新增/编辑/删除计划（最多 20 条），保存源路径、目标、格式、`@every` 周期、保留数量；可立即运行或提交周期任务；任务通过 `panel.jobs.enqueue("run_plan", args, schedule)` 执行归档 + SHA-256 校验并写入成功记录；
- **执行记录**：最多 40 条，按 `run_id` 去重并累计次数；记录仅保存成功摘要（目的地、大小、哈希），失败由核心任务系统记录/重试；不保存凭据；
- **保留数量**：仅作为策略字段保存并在 UI 提示，当前无删除 API，**不会自动删除旧备份**，需手工清理。

## 边界

- 不托管任何凭据或私钥；任务参数不含凭据；
- 不申请 `filesystem.*` 替代官方备份 Provider；
- 解压不提供覆盖开关、不删除目标已有内容；覆盖行为由核心决定；
- 大文件不完整加载到前端；传输链接不可能在 iframe 内直接使用，因此不显示“下载/上传成功”。

## 测试

见 `tests/README.md`。
