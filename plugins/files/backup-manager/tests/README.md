# 测试说明

- `nexpanel plugin test --dir plugins/files/backup-manager`

## 验收场景（配合真实 backup provider）

1. 归档创建：多路径 → tar.gz/zip，结果摘要展示；路径为空/超过 60 条报错；
2. 解压：必须输入 EXTRACT；取消不发请求；成功展示文件/目录计数与 skipped；
3. 复制：recursive 开关；overwrite 关闭时覆盖已有目标被核心拒绝（不静默成功）；勾选覆盖需 OVERWRITE 确认；
4. 哈希：sha256/sha512 正常返回并可复制；不支持的算法在前端/插件被拒绝；
5. 读流：open_read → 多次 read 直至 eof → close；大于单块的文件分多块；关闭后 stream_id 置空；
6. 写流：文本与文件两种来源；必须输入 WRITE；超过单块自动分块；写入异常时仍调用 close；
7. 传输链接：download/upload 生成 URL/token/method/expires_at，页面只展示并可复制；upload+overwrite 需 OVERWRITE；
8. 计划：保存/编辑/删除；立即运行写入成功记录（含 SHA-256）；周期任务按 `@every` 入队；任务列表过滤展示 run_plan；
9. 持久化：刷新后计划与记录仍在，最多 20 计划 / 40 记录；记录按 run_id 去重并累计次数；
10. 越权：未授权 file root 的操作返回核心权限错误并展示，不吞错也不伪造成功。
