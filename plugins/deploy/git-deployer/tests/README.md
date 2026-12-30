# 测试说明

- `nexpanel plugin test --dir plugins/deploy/git-deployer`

## 验收场景

1. 项目 CRUD：必填校验、repo 格式、绝对路径、.. 拦截、删除确认；
2. 未配置 http profile：获取仓库信息/部署第 2 步失败，展示核心错误（PLUGIN_HOST_DENIED 等），记录标记 failed；
3. 目标目录不存在时自动 mkdir；存在且为文件时报错；
4. 正常部署（需管理员配置允许 github.com 的 profile 与授权根目录，且仓库归档 < ~700 KiB）：步骤 1–6 依次成功，哈希一致，文件解压到目标目录，临时归档被删除，记录状态 deployed；
5. 超大归档：输出/写入失败时明确报告失败步骤并提示残留；
6. 私有仓库：仓库信息显示"私有（不支持）"；
7. 安全：不写入任何凭据；记录只存非敏感项目元数据。
